import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireRole, AuthError } from '@/lib/auth/permissions';
import { verifySameOrigin } from '@/lib/security/csrf';
import { logAuditEvent } from '@/lib/security/audit';

const tutorConfigSchema = z.object({
  model: z.string().min(2).max(80),
  assistanceLevel: z.number().int().min(1).max(3),
  maxHintsPerProblem: z.number().int().min(1).max(10),
  defaultDailyTokenLimit: z.number().int().min(1000).max(5_000_000),
  antiTopazeEnabled: z.boolean(),
});

export async function PUT(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  let actor;
  try {
    actor = await requireRole(['ADMIN']);
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    return NextResponse.json({ error: err instanceof Error ? err.message : 'No autorizado.' }, { status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = tutorConfigSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Configuración inválida.' }, { status: 400 });
  }

  const cfg = await prisma.tutorConfig.upsert({
    where: { id: 'default' },
    update: parsed.data,
    create: { id: 'default', ...parsed.data },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_TUTOR_CONFIG_UPDATED',
    entityType: 'TutorConfig',
    entityId: 'default',
    metadata: parsed.data,
  });

  return NextResponse.json({ ok: true, tutorConfig: cfg });
}
