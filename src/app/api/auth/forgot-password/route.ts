import { NextResponse } from 'next/server';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { forgotPasswordSchema } from '@/lib/auth/schemas';
import { sendTransactionalEmail, getAppBaseUrl } from '@/lib/auth/email';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { verifySameOrigin } from '@/lib/security/csrf';
import { extractClientIp, generateOpaqueToken, sha256Hex } from '@/lib/security/sanitize';

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  const ip = extractClientIp(req.headers);
  const rl = checkRateLimit(`forgot:${ip}`, 8, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Demasiadas solicitudes.' }, { status: 429 });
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

  const parsed = forgotPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Ingresá un email válido.' }, { status: 400 });
  }

  const { email } = parsed.data;
  const genericMsg =
    'Si existe una cuenta con ese correo electrónico, enviamos instrucciones para restablecer tu contraseña.';

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || user.status === 'DELETED') {
      return NextResponse.json({ ok: true, message: genericMsg });
    }

    const rawToken = generateOpaqueToken(32);
    const tokenHash = sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hora

    await prisma.verificationToken.create({
      data: {
        userId: user.id,
        tokenHash,
        type: 'PASSWORD_RESET',
        expiresAt,
      },
    });

    const resetUrl = `${getAppBaseUrl()}/restablecer-contrasena?token=${encodeURIComponent(rawToken)}`;
    const result = await sendTransactionalEmail({
      to: user.email,
      subject: 'Restablecer contraseña — Emanuel.P',
      text: `Para restablecer tu contraseña en Emanuel.P ingresá a: ${resetUrl} (válido por 1 hora).`,
      html: `<p>Para restablecer tu contraseña en Emanuel.P hacé clic en el enlace:</p><p><a href="${resetUrl}">Restablecer contraseña</a></p><p>El enlace expira en 1 hora.</p>`,
      actionUrl: resetUrl,
    });

    return NextResponse.json({
      ok: true,
      message: genericMsg,
      ...(process.env.NODE_ENV !== 'production' && result.previewUrl
        ? { devResetUrl: result.previewUrl }
        : {}),
    });
  } catch (err) {
    console.error('[api/auth/forgot-password]', err);
    return NextResponse.json({ ok: true, message: genericMsg });
  }
}
