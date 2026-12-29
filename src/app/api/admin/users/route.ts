import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireRole, AuthError } from '@/lib/auth/permissions';
import { hashPassword } from '@/lib/auth/password';
import { sendTransactionalEmail, getAppBaseUrl, renderBrandedEmailHtml } from '@/lib/auth/email';
import { generateOpaqueToken, sha256Hex } from '@/lib/security/sanitize';
import { verifySameOrigin } from '@/lib/security/csrf';
import { logAuditEvent } from '@/lib/security/audit';

const userCreateSchema = z.object({
  firstName: z.string().trim().min(2, 'Nombre demasiado corto.').max(80),
  lastName: z.string().trim().max(80).optional().default(''),
  email: z.string().trim().toLowerCase().email('Email inválido.').max(160),
  password: z
    .string()
    .min(8, 'La contraseña debe tener al menos 8 caracteres.')
    .max(128)
    .regex(/[A-Za-z]/, 'La contraseña debe incluir al menos una letra.')
    .regex(/[0-9]/, 'La contraseña debe incluir al menos un número.'),
  role: z.enum(['ADMIN', 'TEACHER', 'STUDENT']),
});

const userPatchSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(['ADMIN', 'TEACHER', 'STUDENT']).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'PENDING_VERIFICATION']).optional(),
});

const userActionSchema = z.object({
  userId: z.string().min(1),
  action: z.enum(['SEND_VERIFICATION', 'SEND_PASSWORD_RESET']),
});

export async function POST(req: Request) {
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

  const parsed = userCreateSchema.safeParse(body);
  if (!parsed.success) {
    const firstErr = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
    return NextResponse.json(
      { error: firstErr || 'Datos inválidos.', fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const { firstName, lastName, email, password, role } = parsed.data;
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    return NextResponse.json({ error: 'Ya existe un usuario con ese correo electrónico.' }, { status: 409 });
  }

  const passwordHash = await hashPassword(password);
  const created = await prisma.user.create({
    data: {
      firstName,
      lastName,
      email,
      passwordHash,
      role,
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
      consentAcceptedAt: new Date(),
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      role: true,
      status: true,
      createdAt: true,
    },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_USER_CREATED',
    entityType: 'User',
    entityId: created.id,
    metadata: { email: created.email, role: created.role },
  });

  return NextResponse.json({ ok: true, user: created }, { status: 201 });
}

export async function PATCH(req: Request) {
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

  const parsed = userPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos inválidos.' }, { status: 400 });
  }

  const { userId, role, status } = parsed.data;
  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(role ? { role } : {}),
      ...(status ? { status } : {}),
    },
    select: { id: true, email: true, role: true, status: true },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_USER_UPDATED',
    entityType: 'User',
    entityId: updated.id,
    metadata: { role, status },
  });

  return NextResponse.json({ ok: true, user: updated });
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
    return NextResponse.json({ error: err instanceof Error ? err.message : 'No autorizado.' }, { status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = userActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Acción inválida.' }, { status: 400 });
  }

  const target = await prisma.user.findUnique({
    where: { id: parsed.data.userId },
    select: { id: true, firstName: true, email: true, status: true },
  });

  if (!target) {
    return NextResponse.json({ error: 'Usuario no encontrado.' }, { status: 404 });
  }

  const rawToken = generateOpaqueToken(32);
  const tokenHash = sha256Hex(rawToken);
  const isVerification = parsed.data.action === 'SEND_VERIFICATION';
  const expiresAt = new Date(
    Date.now() + (isVerification ? 24 * 60 * 60 * 1000 : 60 * 60 * 1000)
  );

  await prisma.verificationToken.create({
    data: {
      userId: target.id,
      tokenHash,
      type: isVerification ? 'EMAIL_VERIFICATION' : 'PASSWORD_RESET',
      expiresAt,
    },
  });

  const actionUrl = isVerification
    ? `${getAppBaseUrl()}/verificar-email?token=${encodeURIComponent(rawToken)}`
    : `${getAppBaseUrl()}/restablecer-contrasena?token=${encodeURIComponent(rawToken)}`;

  const emailResult = await sendTransactionalEmail({
    to: target.email,
    subject: isVerification
      ? 'Confirmá tu cuenta en Emanuel.P'
      : 'Restablecer contraseña — Emanuel.P',
    text: isVerification
      ? `Hola ${target.firstName}, confirmá tu cuenta ingresando a: ${actionUrl}`
      : `Hola ${target.firstName}, para restablecer tu contraseña en Emanuel.P ingresá a: ${actionUrl} (válido por 1 hora).`,
    html: renderBrandedEmailHtml(
      isVerification
        ? {
            heading: 'Confirmá tu cuenta',
            greeting: `Hola ${target.firstName},`,
            message:
              'Un administrador te reenvió el enlace para confirmar tu correo electrónico y activar tu cuenta en Emanuel.P.',
            ctaLabel: 'Confirmar mi cuenta',
            ctaUrl: actionUrl,
            note: 'Este enlace expira en 24 horas.',
          }
        : {
            heading: 'Blanqueo de contraseña',
            greeting: `Hola ${target.firstName},`,
            message:
              'Un administrador generó un enlace para que puedas cambiar o restablecer tu contraseña en Emanuel.P.',
            ctaLabel: 'Crear nueva contraseña',
            ctaUrl: actionUrl,
            note: 'Este enlace expira en 1 hora. Si no reconocés esta acción, contactá al soporte.',
          }
    ),
    actionUrl,
  });

  await logAuditEvent({
    actorId: actor.id,
    action: isVerification ? 'ADMIN_USER_SENT_VERIFICATION' : 'ADMIN_USER_SENT_PASSWORD_RESET',
    entityType: 'User',
    entityId: target.id,
    metadata: { email: target.email, sent: emailResult.sent, provider: emailResult.provider },
  });

  return NextResponse.json({
    ok: true,
    sent: emailResult.sent,
    provider: emailResult.provider,
    actionUrl,
  });
}

export async function DELETE(req: Request) {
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

  const { searchParams } = new URL(req.url);
  const userId = searchParams.get('userId')?.trim();
  if (!userId) {
    return NextResponse.json({ error: 'Falta userId.' }, { status: 400 });
  }

  if (userId === actor.id) {
    return NextResponse.json(
      { error: 'No podés eliminar tu propia cuenta de administrador desde este panel.' },
      { status: 400 }
    );
  }

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, role: true },
  });
  if (!target) {
    return NextResponse.json({ error: 'Usuario no encontrado.' }, { status: 404 });
  }

  if (target.role === 'ADMIN') {
    const otherAdmins = await prisma.user.count({
      where: { role: 'ADMIN', status: 'ACTIVE', id: { not: userId } },
    });
    if (otherAdmins === 0) {
      return NextResponse.json(
        { error: 'No se puede eliminar al último administrador activo.' },
        { status: 400 }
      );
    }
  }

  await prisma.user.delete({ where: { id: userId } });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_USER_DELETED',
    entityType: 'User',
    entityId: target.id,
    metadata: { email: target.email, role: target.role },
  });

  return NextResponse.json({ ok: true });
}
