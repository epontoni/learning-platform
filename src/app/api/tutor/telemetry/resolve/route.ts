import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { getCurrentUser } from '@/lib/auth/session';
import { verifySameOrigin } from '@/lib/security/csrf';

const resolveSchema = z.object({
  logId: z.string().min(1),
  resolvedWithoutAssistance: z.boolean(),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user || !isDatabaseConfigured()) {
    return NextResponse.json({ ok: false }, { status: 200 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = resolveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos inválidos.' }, { status: 400 });
  }

  await prisma.pedagogicalInteractionLog.updateMany({
    where: { id: parsed.data.logId, userId: user.id },
    data: { resolvedWithoutAssistance: parsed.data.resolvedWithoutAssistance },
  });

  return NextResponse.json({ ok: true });
}
