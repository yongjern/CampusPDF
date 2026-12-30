import 'server-only';
import postgres from 'postgres';
import { initialLocale, type Locale } from '../locales';

export const databaseUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const state = globalThis as typeof globalThis & { campusDb?: ReturnType<typeof postgres> };
function db() {
  if (!databaseUrl) throw Error('Missing database configuration');
  return state.campusDb ??= postgres(databaseUrl, { prepare: false, max: 4, idle_timeout: 20 });
}

export async function profile(uid: string, guest: Locale) {
  const sql = db();
  const prices = (process.env.STRIPE_PRO_PRICE_IDS ?? '').split(',').map(v => v.trim()).filter(Boolean);
  await sql`insert into campus.profiles (uid, locale) values (${uid}, ${guest}) on conflict (uid) do nothing`;
  const [row] = await sql`select locale, campus.pro(${uid}::uuid, ${sql.array(prices)}::text[]) as pro
    from campus.profiles where uid = ${uid}`;
  if (!row) throw Error('Missing profile');
  const plan: 'Pro' | 'Free' = row.pro === true ? 'Pro' : 'Free';
  return { locale: initialLocale(row.locale, guest), plan };
}

export async function saveLocale(uid: string, locale: Locale) {
  const sql = db();
  await sql`insert into campus.profiles (uid, locale) values (${uid}, ${locale})
    on conflict (uid) do update set locale = excluded.locale`;
}
