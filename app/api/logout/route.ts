import { clearSession, sameOrigin } from '../../../server/auth';

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response(null, { status: 403 });
  // Local cookies must stay cleared even if upstream revocation is unavailable.
  await clearSession(true).catch(() => undefined);
  return new Response(null, { status: 303, headers: { Location: '/' } });
}
