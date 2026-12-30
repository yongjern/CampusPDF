import 'server-only';
import { randomBytes } from 'node:crypto';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient, type Session } from '@supabase/supabase-js';
import { initialLocale } from '../locales';
import { databaseUrl as database, profile } from './profiles';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
const localCookie = 'campus_local';
const access = 'campus_access';
const refresh = 'campus_refresh';
const localLifetime = 12 * 3600;
const globalState = globalThis as typeof globalThis & { campusSessions?: Map<string, number> };
const sessions = globalState.campusSessions ??= new Map<string, number>();

export function mode(h: Pick<Headers, 'get' | 'has'>): 'email' | 'local' | 'disabled' {
  if (url && key && database) return 'email';
  const host = h.get('host')?.toLowerCase();
  if (!url && !key && !database && process.env.NODE_ENV === 'development' && host &&
      /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/.test(host) &&
      (!h.has('x-forwarded-host') || h.get('x-forwarded-host') === host) &&
      (!h.has('x-forwarded-for') || /^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(h.get('x-forwarded-for')!))) {
    return 'local';
  }
  return 'disabled';
}

export function sameOrigin(req: Request) {
  const protocol = req.headers.get('x-forwarded-proto') || new URL(req.url).protocol.slice(0, -1);
  return (protocol === 'http' || protocol === 'https') &&
    req.headers.get('origin') === `${protocol}://${req.headers.get('host')}`;
}

export function supabase() {
  if (!url || !key || !database) throw Error('Authentication not configured');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

export async function startLocal() {
  const jar = await cookies();
  const now = Date.now();
  sessions.delete(jar.get(localCookie)?.value ?? '');
  for (const [id, expiry] of sessions) if (expiry <= now) sessions.delete(id);
  const id = randomBytes(32).toString('base64url');
  sessions.set(id, now + localLifetime * 1000);
  jar.set(localCookie, id, { path: '/', httpOnly: true, sameSite: 'strict', maxAge: localLifetime,
    secure: (await headers()).get('x-forwarded-proto') === 'https' });
}

export async function saveSession(session: Session) {
  const jar = await cookies();
  const options = { path: '/', httpOnly: true, secure: process.env.NODE_ENV === 'production' ||
    (await headers()).get('x-forwarded-proto') === 'https', sameSite: 'lax' } as const;
  jar.set(access, session.access_token, { ...options, maxAge: Math.max(1, session.expires_in - 60) });
  jar.set(refresh, session.refresh_token, { ...options, maxAge: 30 * 86400 });
}

export async function clearSession(revoke = false) {
  const jar = await cookies();
  sessions.delete(jar.get(localCookie)?.value ?? '');
  const jwt = jar.get(access)?.value;
  const token = jar.get(refresh)?.value;
  for (const name of [access, refresh, localCookie]) jar.delete(name);
  if (revoke && mode(await headers()) === 'email' && token) {
    const client = supabase();
    const current = jwt ?? (await client.auth.refreshSession({ refresh_token: token })).data.session?.access_token;
    if (current) await client.auth.admin.signOut(current, 'local');
  }
}

export async function renew() {
  const token = (await cookies()).get(refresh)?.value;
  if (!token || mode(await headers()) !== 'email') return null;
  const { data, error } = await supabase().auth.refreshSession({ refresh_token: token });
  if (error || !data.session || !data.user?.email_confirmed_at) return null;
  await saveSession(data.session);
  return data.user.id;
}

export async function identity(writable = false) {
  const method = mode(await headers());
  const jar = await cookies();
  if (method === 'local') {
    const expiry = sessions.get(jar.get(localCookie)?.value ?? '');
    return expiry && expiry > Date.now() ? 'local' : null;
  }
  if (method !== 'email') return null;
  const jwt = jar.get(access)?.value;
  if (!jwt && jar.has(refresh)) {
    // Only route handlers can write the rotated tokens back to the browser.
    if (writable) return renew();
    redirect('/api/refresh');
  }
  if (!jwt) return null;
  const { data, error } = await supabase().auth.getUser(jwt);
  return !error && data.user?.email_confirmed_at ? data.user.id : null;
}

export const gate = cache(async () => {
  const method = mode(await headers());
  const locale = initialLocale(null, (await cookies()).get('ui_locale')?.value);
  const uid = await identity();
  if (!uid) return { method, locale, user: null };
  if (uid === 'local') return { method, locale, user: { uid, plan: 'Free' as const } };
  const account = await profile(uid, locale);
  return { method, locale: account.locale, user: { uid, plan: account.plan } };
});
