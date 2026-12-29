import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { getCurrentUser, revokeAllUserSessions, revokeCurrentSession } from '@/lib/auth/session';
import { updateProfileSchema } from '@/lib/auth/schemas';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { verifySameOrigin } from '@/lib/security/csrf';
import { logAuditEvent } from '@/lib/security/audit';

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Cuerpo inválido.' }, { status: 400 });
  }

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos inválidos.', fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const { firstName, lastName, currentPassword, newPassword } = parsed.data;

  try {
    let passwordHash: string | undefined;
    if (newPassword) {
      const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
      if (!dbUser?.passwordHash || !currentPassword) {
        return NextResponse.json(
          { error: 'Ingresá tu contraseña actual para cambiarla.' },
          { status: 400 }
        );
      }
      const valid = await verifyPassword(currentPassword, dbUser.passwordHash);
      if (!valid) {
        return NextResponse.json({ error: 'La contraseña actual no es correcta.' }, { status: 400 });
      }
      passwordHash = await hashPassword(newPassword);
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        firstName,
        lastName,
        ...(passwordHash ? { passwordHash } : {}),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        role: true,
      },
    });

    await logAuditEvent({
      actorId: user.id,
      action: passwordHash ? 'ACCOUNT_PASSWORD_CHANGED' : 'ACCOUNT_PROFILE_UPDATED',
      entityType: 'User',
      entityId: user.id,
    });

    return NextResponse.json({ ok: true, user: updated });
  } catch (err) {
    console.error('[api/auth/account PATCH]', err);
    return NextResponse.json({ error: 'No se pudo actualizar el perfil.' }, { status: 500 });
  }
}

/**
 * Right to erasure / account anonymization aligned with Argentina Ley 25.326.
 * Keeps financial records anonymized when required for accounting/tax compliance.
 */
export async function DELETE(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  }

  try {
    const anonymizedEmail = `deleted-${user.id}@anonymized.local`;
    await prisma.$transaction([
      prisma.tutorMessage.deleteMany({ where: { conversation: { userId: user.id } } }),
      prisma.tutorConversation.deleteMany({ where: { userId: user.id } }),
      prisma.pedagogicalInteractionLog.deleteMany({ where: { userId: user.id } }),
      prisma.verificationToken.deleteMany({ where: { userId: user.id } }),
      prisma.user.update({
        where: { id: user.id },
        data: {
          firstName: 'Usuario',
          lastName: 'Eliminado',
          email: anonymizedEmail,
          passwordHash: null,
          avatarUrl: null,
          status: 'DELETED',
        },
      }),
    ]);

    await revokeAllUserSessions(user.id);
    await revokeCurrentSession();

    await logAuditEvent({
      actorId: user.id,
      action: 'ACCOUNT_DELETED_ANONYMIZED',
      entityType: 'User',
      entityId: user.id,
    });

    return NextResponse.json({ ok: true, message: 'Tu cuenta fue eliminada y tus datos personales fueron anonimizados.' });
  } catch (err) {
    console.error('[api/auth/account DELETE]', err);
    return NextResponse.json({ error: 'No se pudo eliminar la cuenta.' }, { status: 500 });
  }
}
