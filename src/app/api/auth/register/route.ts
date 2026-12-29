import { NextResponse } from 'next/server';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { registerSchema } from '@/lib/auth/schemas';
import { hashPassword } from '@/lib/auth/password';
import { sendTransactionalEmail, getAppBaseUrl, renderBrandedEmailHtml } from '@/lib/auth/email';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { verifySameOrigin } from '@/lib/security/csrf';
import { extractClientIp, generateOpaqueToken, sha256Hex } from '@/lib/security/sanitize';
import { logAuditEvent } from '@/lib/security/audit';

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  const ip = extractClientIp(req.headers);
  const rl = checkRateLimit(`register:${ip}`, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Demasiados intentos de registro. Intentá nuevamente en unos minutos.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'La base de datos PostgreSQL todavía no está configurada (DATABASE_URL).' },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Cuerpo JSON inválido.' }, { status: 400 });
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Datos inválidos.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const { firstName, lastName, email, password } = parsed.data;

  try {
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      // Generic response to mitigate user enumeration while still informing clearly
      return NextResponse.json(
        {
          ok: true,
          message:
            'Si el correo no estaba registrado previamente, enviamos un enlace para confirmar tu cuenta.',
        },
        { status: 201 }
      );
    }

    const passwordHash = await hashPassword(password);
    const user = await prisma.user.create({
      data: {
        firstName,
        lastName,
        email,
        passwordHash,
        role: 'STUDENT',
        status: 'PENDING_VERIFICATION',
        consentAcceptedAt: new Date(),
      },
    });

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
    const emailResult = await sendTransactionalEmail({
      to: user.email,
      subject: 'Confirmá tu cuenta en Emanuel.P',
      text: `Hola ${user.firstName}, confirmá tu cuenta ingresando a: ${verifyUrl}`,
      html: renderBrandedEmailHtml({
        heading: 'Confirmá tu cuenta',
        greeting: `Hola ${user.firstName},`,
        message:
          'Gracias por registrarte en Emanuel.P. Para activar tu acceso a los cursos, ejercicios interactivos y el tutor socrático IA, confirmá tu correo electrónico.',
        ctaLabel: 'Confirmar mi cuenta',
        ctaUrl: verifyUrl,
        note: 'Este enlace expira en 24 horas. Si no creaste esta cuenta, podés ignorar este correo.',
      }),
      actionUrl: verifyUrl,
    });

    await logAuditEvent({
      actorId: user.id,
      action: 'AUTH_REGISTER',
      entityType: 'User',
      entityId: user.id,
      ipAddress: ip,
    });

    return NextResponse.json(
      {
        ok: true,
        message:
          'Si el correo no estaba registrado previamente, enviamos un enlace para confirmar tu cuenta.',
        ...(process.env.NODE_ENV !== 'production' && emailResult.previewUrl
          ? { devVerificationUrl: emailResult.previewUrl }
          : {}),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[api/auth/register]', err);
    return NextResponse.json({ error: 'No se pudo completar el registro.' }, { status: 500 });
  }
}
