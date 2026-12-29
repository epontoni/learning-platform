import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import type { UserRole, UserStatus } from '@prisma/client';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { generateOpaqueToken, sha256Hex, extractClientIp } from '@/lib/security/sanitize';

export const SESSION_COOKIE_NAME = 'ep_session';
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 días

export interface AuthenticatedUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
  role: UserRole;
  status: UserStatus;
  emailVerifiedAt: Date | null;
  consentAcceptedAt: Date | null;
  createdAt: Date;
}

export async function createSession(userId: string): Promise<{ expiresAt: Date }> {
  const token = generateOpaqueToken(32);
  const tokenHash = sha256Hex(token);
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  const hdrs = await headers();
  const ipAddress = extractClientIp(hdrs);
  const userAgent = hdrs.get('user-agent')?.slice(0, 300) || null;

  await prisma.session.create({
    data: {
      userId,
      tokenHash,
      ipAddress,
      userAgent,
      expiresAt,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  });

  return { expiresAt };
}

export async function revokeCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (rawToken && isDatabaseConfigured()) {
    const tokenHash = sha256Hex(rawToken);
    try {
      await prisma.session.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } catch (err) {
      console.error('[auth/session] Error revoking session:', err);
    }
  }

  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await prisma.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export const getCurrentUser = cache(async (): Promise<AuthenticatedUser | null> => {
  if (!isDatabaseConfigured()) return null;

  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  try {
    const tokenHash = sha256Hex(rawToken);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            avatarUrl: true,
            role: true,
            status: true,
            emailVerifiedAt: true,
            consentAcceptedAt: true,
            createdAt: true,
          },
        },
      },
    });

    if (!session) return null;
    if (session.revokedAt) return null;
    if (session.expiresAt.getTime() <= Date.now()) return null;
    if (session.user.status === 'SUSPENDED' || session.user.status === 'DELETED') return null;

    return session.user;
  } catch (err) {
    console.warn('[auth/session] Failed to resolve session:', err);
    return null;
  }
});
