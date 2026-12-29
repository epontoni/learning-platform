import { NextResponse } from 'next/server';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { sha256Hex } from '@/lib/security/sanitize';
import { logAuditEvent } from '@/lib/security/audit';

export async function POST(req: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'La base de datos PostgreSQL todavía no está configurada.' },
      { status: 503 }
    );
  }

  let body: { token?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Cuerpo inválido.' }, { status: 400 });
  }

  const token = typeof body.token === 'string' ? body.token.trim() : '';
  if (!token || token.length < 16) {
    return NextResponse.json({ error: 'Token de verificación inválido.' }, { status: 400 });
  }

  try {
    const tokenHash = sha256Hex(token);
    const record = await prisma.verificationToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!record || record.type !== 'EMAIL_VERIFICATION') {
      return NextResponse.json({ error: 'El enlace de verificación no es válido.' }, { status: 400 });
    }
    if (record.usedAt) {
      return NextResponse.json({ ok: true, message: 'Tu cuenta ya fue verificada previamente.' });
    }
    if (record.expiresAt.getTime() <= Date.now()) {
      return NextResponse.json({ error: 'El enlace de verificación expiró.' }, { status: 400 });
    }

    await prisma.$transaction([
      prisma.verificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      prisma.user.update({
        where: { id: record.userId },
        data: {
          status: record.user.status === 'PENDING_VERIFICATION' ? 'ACTIVE' : record.user.status,
          emailVerifiedAt: new Date(),
        },
      }),
    ]);

    await logAuditEvent({
      actorId: record.userId,
      action: 'AUTH_EMAIL_VERIFIED',
      entityType: 'User',
      entityId: record.userId,
    });

    return NextResponse.json({ ok: true, message: 'Cuenta confirmada correctamente. Ya podés iniciar sesión.' });
  } catch (err) {
    console.error('[api/auth/verify-email]', err);
    return NextResponse.json({ error: 'Error al confirmar la cuenta.' }, { status: 500 });
  }
}
