import { NextResponse } from 'next/server';
import { revokeCurrentSession } from '@/lib/auth/session';
import { verifySameOrigin } from '@/lib/security/csrf';

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }
  await revokeCurrentSession();
  return NextResponse.json({ ok: true });
}
