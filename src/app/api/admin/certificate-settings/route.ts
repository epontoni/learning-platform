import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { requireRole, AuthError } from '@/lib/auth/permissions';
import { verifySameOrigin } from '@/lib/security/csrf';
import { logAuditEvent } from '@/lib/security/audit';
import { validateSignatureDataUrl } from '@/lib/learning/certificates';

const DEFAULT_DIRECTOR_NAME = 'Prof. Emanuel Pontoni';
const DEFAULT_DIRECTOR_TITLE = 'Dirección Académica · Emanuel.P';

const settingsSchema = z.object({
  directorName: z.string().trim().min(2, 'El nombre es obligatorio.').max(120),
  directorTitle: z.string().trim().max(120).optional().default(DEFAULT_DIRECTOR_TITLE),
  directorSignatureUrl: z.string().nullable().optional(),
});

export async function GET() {
  try {
    await requireRole(['ADMIN']);
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status }
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL no configurada.' }, { status: 503 });
  }

  const settings = await prisma.certificateSettings.findUnique({ where: { id: 'default' } });
  return NextResponse.json({
    settings: settings ?? {
      id: 'default',
      directorName: DEFAULT_DIRECTOR_NAME,
      directorTitle: DEFAULT_DIRECTOR_TITLE,
      directorSignatureUrl: null,
    },
  });
}

export async function PUT(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  let actor;
  try {
    actor = await requireRole(['ADMIN']);
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status }
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL no configurada.' }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Datos inválidos.' },
      { status: 400 }
    );
  }

  let nextSigUrl: string | null | undefined = undefined;
  if (parsed.data.directorSignatureUrl !== undefined) {
    const sigCheck = validateSignatureDataUrl(parsed.data.directorSignatureUrl);
    if (!sigCheck.ok) {
      return NextResponse.json({ error: sigCheck.error }, { status: 400 });
    }
    nextSigUrl = sigCheck.dataUrl;
  }

  const existing = await prisma.certificateSettings.findUnique({ where: { id: 'default' } });
  const saved = await prisma.certificateSettings.upsert({
    where: { id: 'default' },
    update: {
      directorName: parsed.data.directorName,
      directorTitle: parsed.data.directorTitle || DEFAULT_DIRECTOR_TITLE,
      ...(nextSigUrl !== undefined ? { directorSignatureUrl: nextSigUrl } : {}),
    },
    create: {
      id: 'default',
      directorName: parsed.data.directorName,
      directorTitle: parsed.data.directorTitle || DEFAULT_DIRECTOR_TITLE,
      directorSignatureUrl: nextSigUrl ?? existing?.directorSignatureUrl ?? null,
    },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_CERTIFICATE_SETTINGS_UPDATED',
    entityType: 'CertificateSettings',
    entityId: 'default',
    metadata: {
      directorName: saved.directorName,
      directorTitle: saved.directorTitle,
      hasSignatureImage: Boolean(saved.directorSignatureUrl),
    },
  });

  return NextResponse.json({ ok: true, settings: saved });
}
