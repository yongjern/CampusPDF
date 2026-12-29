import { cookies } from 'next/headers';
import { isLocale } from '../../../locales';
import { identity, sameOrigin } from '../../../server/auth';
import { saveLocale } from '../../../server/profiles';

export async function PUT(req: Request) {
  if (!sameOrigin(req)) return new Response(null, { status: 403 });
  const body = await req.json().catch(() => null);
  if (!isLocale(body?.locale)) return new Response(null, { status: 400 });
  const uid = await identity(true);
  if (!uid) return new Response(null, { status: 401 });
  if (uid !== 'local') await saveLocale(uid, body.locale);
  (await cookies()).set('ui_locale', body.locale, { path: '/', maxAge: 31536000, sameSite: 'lax',
    secure: req.headers.get('origin')?.startsWith('https:') });
  return new Response(null, { status: 204 });
}
