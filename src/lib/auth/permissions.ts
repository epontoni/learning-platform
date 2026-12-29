import type { UserRole } from '@prisma/client';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { getCurrentUser, type AuthenticatedUser } from './session';

export function hasRole(user: Pick<AuthenticatedUser, 'role'> | null, allowed: UserRole[]): boolean {
  if (!user) return false;
  return allowed.includes(user.role);
}

export function canAccessAdmin(user: Pick<AuthenticatedUser, 'role'> | null): boolean {
  return hasRole(user, ['ADMIN', 'TEACHER']);
}

export function canManageUsers(user: Pick<AuthenticatedUser, 'role'> | null): boolean {
  return hasRole(user, ['ADMIN']);
}

export function canManagePayments(user: Pick<AuthenticatedUser, 'role'> | null): boolean {
  return hasRole(user, ['ADMIN']);
}

export function canEditContent(user: Pick<AuthenticatedUser, 'role'> | null): boolean {
  return hasRole(user, ['ADMIN', 'TEACHER']);
}

export function canManageTutorConfig(user: Pick<AuthenticatedUser, 'role'> | null): boolean {
  return hasRole(user, ['ADMIN']);
}

export async function canManageCourse(
  user: Pick<AuthenticatedUser, 'id' | 'role'> | null,
  courseId: string
): Promise<boolean> {
  if (!user) return false;
  if (user.role === 'ADMIN') return true;
  if (user.role !== 'TEACHER') return false;
  if (!isDatabaseConfigured()) return false;

  const authorship = await prisma.courseAuthor.findUnique({
    where: { courseId_userId: { courseId, userId: user.id } },
    select: { id: true },
  });
  return Boolean(authorship);
}

export async function requireCourseEditAccess(courseId: string): Promise<AuthenticatedUser> {
  const user = await requireRole(['ADMIN', 'TEACHER']);
  const allowed = await canManageCourse(user, courseId);
  if (!allowed) {
    throw new AuthError(
      'No tenés permisos para editar este curso. Solo sus autores o un administrador pueden modificarlo.',
      403
    );
  }
  return user;
}

export async function requireUser(): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthError('No autenticado.', 401);
  }
  return user;
}

export async function requireRole(allowed: UserRole[]): Promise<AuthenticatedUser> {
  const user = await requireUser();
  if (!allowed.includes(user.role)) {
    throw new AuthError('No tenés permisos para realizar esta acción.', 403);
  }
  return user;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
  }
}

export interface CourseAccessCheck {
  allowed: boolean;
  reason:
    | 'FREE'
    | 'FREE_PREVIEW'
    | 'STAFF'
    | 'ENROLLED'
    | 'SUBSCRIPTION'
    | 'PAYMENT_REQUIRED'
    | 'AUTH_REQUIRED';
  expiresAt?: Date | null;
}

/**
 * Central server-side check to determine if a user (or anonymous visitor)
 * can access a course's lessons.
 */
export async function checkCourseAccess(
  user: AuthenticatedUser | null,
  courseSlug: string,
  options?: { lessonIsFreePreview?: boolean }
): Promise<CourseAccessCheck> {
  if (options?.lessonIsFreePreview === true) {
    return { allowed: true, reason: 'FREE_PREVIEW' };
  }

  if (!isDatabaseConfigured()) {
    return { allowed: true, reason: 'FREE' };
  }

  try {
    const course = await prisma.course.findUnique({
      where: { slug: courseSlug },
      select: { id: true, accessMode: true, status: true },
    });

    if (!course) {
      return { allowed: true, reason: 'FREE' };
    }

    if (course.accessMode === 'FREE') {
      return { allowed: true, reason: 'FREE' };
    }

    if (!user) {
      return { allowed: false, reason: 'AUTH_REQUIRED' };
    }

    if (user.role === 'ADMIN' || user.role === 'TEACHER') {
      return { allowed: true, reason: 'STAFF' };
    }

    const now = new Date();
    const enrollment = await prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: user.id, courseId: course.id } },
    });

    if (
      enrollment &&
      enrollment.status === 'ACTIVE' &&
      (!enrollment.expiresAt || enrollment.expiresAt > now)
    ) {
      return {
        allowed: true,
        reason: enrollment.accessType === 'SUBSCRIPTION' ? 'SUBSCRIPTION' : 'ENROLLED',
        expiresAt: enrollment.expiresAt,
      };
    }

    if (course.accessMode === 'SUBSCRIPTION' || course.accessMode === 'FREE_OR_SUBSCRIPTION') {
      const activeSub = await prisma.subscription.findFirst({
        where: {
          userId: user.id,
          status: 'AUTHORIZED',
          OR: [{ currentPeriodEnd: null }, { currentPeriodEnd: { gt: now } }],
        },
        orderBy: { currentPeriodEnd: 'desc' },
      });

      if (activeSub) {
        return {
          allowed: true,
          reason: 'SUBSCRIPTION',
          expiresAt: activeSub.currentPeriodEnd,
        };
      }
    }

    return { allowed: false, reason: 'PAYMENT_REQUIRED' };
  } catch (err) {
    console.warn('[auth/permissions] Access check fallback:', err);
    return { allowed: true, reason: 'FREE' };
  }
}
