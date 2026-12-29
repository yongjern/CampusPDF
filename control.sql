-- Run as the migration owner. Only a trusted backend role may use this schema.
create schema campus;
revoke all on schema campus from public;
create table campus.profiles (
  uid uuid primary key references auth.users(id) on delete cascade,
  locale text not null check (locale in ('en','zh-TW','zh-CN','ja','ko'))
);
create table campus.customers (
  uid uuid primary key references auth.users(id), stripe_id text unique not null
);
create table campus.subscriptions (
  id text primary key, customer text not null references campus.customers(stripe_id),
  price text not null, status text not null, valid_until timestamptz not null,
  checked_at timestamptz not null
);
create table campus.events (id text primary key, processed_at timestamptz not null default now());
create table campus.projects (
  uid uuid references auth.users(id), id uuid, revision bigint not null default 0,
  metadata jsonb not null default '{}', primary key(uid,id)
);
create table campus.usage_month (
  uid uuid references auth.users(id), period date, used integer not null check(used>=0), primary key(uid,period)
);
create table campus.jobs (
  id uuid primary key default gen_random_uuid(), uid uuid not null references auth.users(id),
  request_id uuid not null, object_id uuid not null, created_at timestamptz not null default now(),
  state text not null default 'queued' check(state in ('queued','running','done','failed','cancelled')),
  unique(uid,request_id)
);
create table campus.uploads (
  uid uuid references auth.users(id), id uuid, verified boolean not null default false,
  expires_at timestamptz not null, primary key(uid,id)
);

create function campus.pro(actor uuid, allowed_prices text[]) returns boolean
language sql stable as $$
  select exists (
    select 1 from campus.subscriptions s join campus.customers c on c.stripe_id=s.customer
    where c.uid=actor and s.price=any(allowed_prices) and s.status in ('active','trialing')
      and s.valid_until>now() and s.checked_at>now()-interval '24 hours'
  );
$$;

-- actor comes from verified auth; allowed_prices and monthly_cap from server config.
create function campus.reserve(actor uuid, request_key uuid, asset uuid, allowed_prices text[], monthly_cap integer)
returns uuid language plpgsql as $$
declare
  job campus.jobs%rowtype;
  month_start date := date_trunc('month',now() at time zone 'UTC')::date;
begin
  perform 1 from campus.customers where uid=actor for update;
  if not found or not campus.pro(actor,allowed_prices) then raise exception 'E_PLAN'; end if;
  select * into job from campus.jobs where uid=actor and request_id=request_key;
  if found then
    if job.object_id is distinct from asset then raise exception 'E_CONFLICT'; end if;
    return job.id;
  end if;
  perform 1 from campus.uploads where uid=actor and id=asset and verified and expires_at>now() for update;
  if not found then raise exception 'E_OBJECT'; end if;
  if monthly_cap is null or monthly_cap<1 then raise exception 'E_QUOTA'; end if;
  insert into campus.usage_month as m(uid,period,used) values(actor,month_start,1)
    on conflict(uid,period) do update set used=m.used+1 where m.used<monthly_cap;
  if not found then raise exception 'E_QUOTA'; end if;
  insert into campus.jobs(uid,request_id,object_id) values(actor,request_key,asset) returning * into job;
  return job.id;
end;
$$;
revoke all on all functions in schema campus from public;
