import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireRole, AuthError } from '@/lib/auth/permissions';
import { hashPassword } from '@/lib/auth/password';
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
