import { NextResponse } from 'next/server';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { forgotPasswordSchema } from '@/lib/auth/schemas';
import { sendTransactionalEmail, getAppBaseUrl, renderBrandedEmailHtml } from '@/lib/auth/email';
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
      html: renderBrandedEmailHtml({
        heading: 'Restablecer contraseña',
        greeting: `Hola ${user.firstName},`,
        message:
          'Recibimos una solicitud para cambiar la contraseña de tu cuenta en Emanuel.P. Hacé clic en el botón de abajo para elegir una nueva clave.',
        ctaLabel: 'Crear nueva contraseña',
        ctaUrl: resetUrl,
        note: 'Este enlace expira en 1 hora. Si no solicitaste el cambio, podés ignorar este mensaje.',
      }),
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
