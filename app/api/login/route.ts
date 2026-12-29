import { mode, sameOrigin, saveSession, startLocal, supabase } from '../../../server/auth';

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response(null, { status: 403 });
  const method = mode(req.headers);
  if (method === 'disabled') return new Response(null, { status: 503 });
  if (method === 'local') {
    const form = await req.formData().catch(() => null);
    if (form?.get('action') !== 'local') return new Response(null, { status: 400 });
    await startLocal();
    return new Response(null, { status: 303, headers: { Location: '/' } });
  }
  const body = await req.json().catch(() => null);
  const email = typeof body?.email === 'string' ? body.email.trim() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email)) return new Response(null, { status: 400 });
  const client = supabase();
  if (body.token === undefined) {
    const { error } = await client.auth.signInWithOtp({ email });
    return new Response(null, { status: error ? (error.status === 429 ? 429 : 400) : 204 });
  }
  const { token } = body;
  if (typeof token !== 'string' || !/^\d{6,10}$/.test(token)) return new Response(null, { status: 400 });
  const { data, error } = await client.auth.verifyOtp({ email, token, type: 'email' });
  if (error || !data.session || !data.user?.email_confirmed_at) return new Response(null, { status: 401 });
  await saveSession(data.session);
  return new Response(null, { status: 204 });
}
