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
  const rl = checkRateLimit(`resend-verify:${ip}`, 5, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Demasiados intentos de reenvío. Esperá unos minutos.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
    );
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
    return NextResponse.json({ error: 'Cuerpo JSON inválido.' }, { status: 400 });
  }

  const parsed = forgotPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Ingresá un correo electrónico válido.' }, { status: 400 });
  }

  const genericMessage =
    'Si el correo existe y está pendiente de confirmación, reenviamos un nuevo enlace de verificación.';

  try {
    const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    if (!user || user.status !== 'PENDING_VERIFICATION') {
      return NextResponse.json({ ok: true, message: genericMessage });
    }

    const rawToken = generateOpaqueToken(32);
    const tokenHash = sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await prisma.verificationToken.create({
      data: {
        userId: user.id,
        tokenHash,
        type: 'EMAIL_VERIFICATION',
        expiresAt,
      },
    });

    const verifyUrl = `${getAppBaseUrl()}/verificar-email?token=${encodeURIComponent(rawToken)}`;
    const result = await sendTransactionalEmail({
      to: user.email,
      subject: 'Confirmá tu cuenta en Emanuel.P',
      text: `Hola ${user.firstName}, confirmá tu cuenta ingresando a: ${verifyUrl}`,
      html: renderBrandedEmailHtml({
        heading: 'Confirmá tu cuenta',
        greeting: `Hola ${user.firstName},`,
        message:
          'Te enviamos un nuevo enlace para confirmar tu correo electrónico y activar tu cuenta en Emanuel.P.',
        ctaLabel: 'Confirmar mi cuenta',
        ctaUrl: verifyUrl,
        note: 'Este enlace expira en 24 horas.',
      }),
      actionUrl: verifyUrl,
    });

    return NextResponse.json({
      ok: true,
      message: genericMessage,
      ...(process.env.NODE_ENV !== 'production' && result.previewUrl
        ? { devVerificationUrl: result.previewUrl }
        : {}),
    });
  } catch (err) {
    console.error('[api/auth/resend-verification]', err);
    return NextResponse.json({ ok: true, message: genericMessage });
  }
}
