import { NextResponse } from 'next/server';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { loginSchema } from '@/lib/auth/schemas';
import { verifyPassword } from '@/lib/auth/password';
import { createSession } from '@/lib/auth/session';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { verifySameOrigin } from '@/lib/security/csrf';
import { extractClientIp } from '@/lib/security/sanitize';
import { logAuditEvent } from '@/lib/security/audit';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  const ip = extractClientIp(req.headers);
  const rl = checkRateLimit(`login:${ip}`, 20, LOCKOUT_WINDOW_MS);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Demasiados intentos. Esperá unos minutos antes de volver a intentar.' },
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

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Credenciales inválidas.' }, { status: 400 });
  }

  const { email, password } = parsed.data;
  const windowStart = new Date(Date.now() - LOCKOUT_WINDOW_MS);

  try {
    const recentFailures = await prisma.loginAttempt.count({
      where: {
        email,
        succeeded: false,
        createdAt: { gte: windowStart },
      },
    });

    if (recentFailures >= MAX_FAILED_ATTEMPTS) {
      return NextResponse.json(
        { error: 'Cuenta temporalmente bloqueada por demasiados intentos fallidos. Probá en 15 minutos.' },
        { status: 429 }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    const genericError = 'Email o contraseña incorrectos.';

    if (!user || !user.passwordHash) {
      await prisma.loginAttempt.create({ data: { email, ipAddress: ip, succeeded: false } });
      return NextResponse.json({ error: genericError }, { status: 401 });
    }

    const isValid = await verifyPassword(password, user.passwordHash);
    if (!isValid) {
      await prisma.loginAttempt.create({ data: { email, ipAddress: ip, succeeded: false } });
      return NextResponse.json({ error: genericError }, { status: 401 });
    }

    if (user.status === 'SUSPENDED' || user.status === 'DELETED') {
      return NextResponse.json(
        { error: 'Tu cuenta no se encuentra habilitada. Contactá al administrador.' },
        { status: 403 }
      );
    }

    if (user.status === 'PENDING_VERIFICATION' || !user.emailVerifiedAt) {
      return NextResponse.json(
        { error: 'Debés confirmar tu email antes de iniciar sesión. Revisá tu casilla.' },
        { status: 403 }
      );
    }

    await prisma.$transaction([
      prisma.loginAttempt.create({ data: { email, ipAddress: ip, succeeded: true } }),
      prisma.user.update({ where: { id: user.id }, data: { lastActivityAt: new Date() } }),
    ]);

    await createSession(user.id);

    await logAuditEvent({
      actorId: user.id,
      action: 'AUTH_LOGIN',
      entityType: 'User',
      entityId: user.id,
      ipAddress: ip,
    });

    return NextResponse.json({
      ok: true,
      user: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    console.error('[api/auth/login]', err);
    return NextResponse.json({ error: 'Error al iniciar sesión.' }, { status: 500 });
  }
}
