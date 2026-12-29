import { NextResponse } from 'next/server';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { resetPasswordSchema } from '@/lib/auth/schemas';
import { hashPassword } from '@/lib/auth/password';
import { revokeAllUserSessions } from '@/lib/auth/session';
import { verifySameOrigin } from '@/lib/security/csrf';
import { sha256Hex } from '@/lib/security/sanitize';
import { logAuditEvent } from '@/lib/security/audit';

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'La base de datos PostgreSQL todavía no está configurada.' },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Cuerpo inválido.' }, { status: 400 });
  }

  const parsed = resetPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos inválidos.', fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const { token, password } = parsed.data;
  const tokenHash = sha256Hex(token);

  try {
    const record = await prisma.verificationToken.findUnique({ where: { tokenHash } });
    if (!record || record.type !== 'PASSWORD_RESET' || record.usedAt) {
      return NextResponse.json({ error: 'El enlace no es válido o ya fue utilizado.' }, { status: 400 });
    }
    if (record.expiresAt.getTime() <= Date.now()) {
      return NextResponse.json({ error: 'El enlace expiró. Solicitá uno nuevo.' }, { status: 400 });
    }

    const passwordHash = await hashPassword(password);
    await prisma.$transaction([
      prisma.verificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      }),
    ]);

    await revokeAllUserSessions(record.userId);
    await logAuditEvent({
      actorId: record.userId,
      action: 'AUTH_PASSWORD_RESET',
      entityType: 'User',
      entityId: record.userId,
    });

    return NextResponse.json({
      ok: true,
      message: 'Contraseña actualizada correctamente. Iniciá sesión con tu nueva clave.',
    });
  } catch (err) {
    console.error('[api/auth/reset-password]', err);
    return NextResponse.json({ error: 'No se pudo restablecer la contraseña.' }, { status: 500 });
  }
}
