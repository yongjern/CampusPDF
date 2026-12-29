import { clearSession, renew } from '../../../server/auth';

export async function GET(req: Request) {
  if (req.headers.get('sec-fetch-site') === 'cross-site') return new Response(null, { status: 403 });
  if (!await renew()) await clearSession();
  return new Response(null, { status: 303, headers: { Location: '/', 'Cache-Control': 'no-store' } });
}
