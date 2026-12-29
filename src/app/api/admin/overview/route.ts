import { NextResponse } from 'next/server';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { requireRole, AuthError } from '@/lib/auth/permissions';
import {
  extractCouponFromHistory,
  extractRefundSummary,
} from '@/lib/payments/mercadopago';
import { computeAnnouncementStatus } from '@/lib/announcements';

export async function GET() {
  let actor;
  try {
    actor = await requireRole(['ADMIN', 'TEACHER']);
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status }
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL no configurada.' }, { status: 503 });
  }

  const isAdmin = actor.role === 'ADMIN';
  const courseScopeWhere = isAdmin
    ? {}
    : { authors: { some: { userId: actor.id } } };

  const [
    usersCount,
    courses,
    categories,
    enrollments,
    progressRecords,
    exerciseAttempts,
    paymentsSummary,
    subscriptionsList,
    activeSubscriptions,
    tutorUsage,
    autonomyLogs,
    plans,
    coupons,
    users,
    announcementsList,
    syncLogs,
    tutorConfig,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.course.findMany({
      where: courseScopeWhere,
      include: {
        _count: { select: { units: true, enrollments: true } },
        authors: {
          orderBy: [{ role: 'desc' }, { createdAt: 'asc' }],
          include: {
            user: {
              select: { id: true, firstName: true, lastName: true, email: true, role: true },
            },
          },
        },
        categories: {
          include: {
            category: {
              select: { id: true, name: true, slug: true },
            },
          },
        },
        units: {
          orderBy: { order: 'asc' },
          include: {
            lessons: {
              orderBy: { order: 'asc' },
              select: { id: true, title: true, slug: true, status: true, isFreePreview: true },
            },
          },
        },
      },
      orderBy: { title: 'asc' },
    }),
    prisma.category.findMany({
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { courses: true } },
      },
    }),
    prisma.enrollment.findMany({
      where: isAdmin ? {} : { course: courseScopeWhere },
      orderBy: { grantedAt: 'desc' },
      take: 200,
      include: {
        user: { select: { id: true, firstName: true, lastName: true, email: true } },
        course: {
          select: {
            id: true,
            title: true,
            units: { select: { lessons: { select: { id: true } } } },
          },
        },
      },
    }),
    prisma.lessonProgress.findMany({
      where: isAdmin ? {} : { lesson: { unit: { course: courseScopeWhere } } },
      include: {
        lesson: {
          select: {
            id: true,
            title: true,
            unit: {
              select: {
                title: true,
                course: { select: { id: true, title: true } },
              },
            },
          },
        },
      },
    }),
    prisma.exerciseAttempt.findMany({
      where: isAdmin ? {} : { exercise: { course: courseScopeWhere } },
      select: { isCorrect: true, solvedIndependently: true },
    }),
    isAdmin
      ? prisma.payment.findMany({
          orderBy: { createdAt: 'desc' },
          take: 200,
          include: {
            user: { select: { email: true, firstName: true, lastName: true } },
            course: { select: { title: true, slug: true } },
            coupon: { select: { code: true, discountType: true, discountValue: true } },
            subscription: {
              select: {
                id: true,
                plan: { select: { name: true, billingInterval: true } },
              },
            },
          },
        })
      : Promise.resolve([]),
    isAdmin
      ? prisma.subscription.findMany({
          orderBy: { createdAt: 'desc' },
          take: 200,
          include: {
            user: { select: { firstName: true, lastName: true, email: true } },
            plan: { select: { name: true, billingInterval: true, priceCents: true } },
          },
        })
      : Promise.resolve([]),
    isAdmin ? prisma.subscription.count({ where: { status: 'AUTHORIZED' } }) : Promise.resolve(0),
    prisma.tutorMessage.aggregate({
      where: isAdmin ? {} : { conversation: { course: courseScopeWhere } },
      _sum: { inputTokens: true, outputTokens: true },
      _count: { _all: true },
    }),
    prisma.pedagogicalInteractionLog.findMany({
      where: isAdmin ? {} : { conversation: { course: courseScopeWhere } },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        delegationDetected: true,
        resolvedWithoutAssistance: true,
        hintLevel: true,
        createdAt: true,
      },
    }),
    isAdmin
      ? prisma.plan.findMany({
          orderBy: [{ billingInterval: 'asc' }, { priceCents: 'asc' }],
          include: { _count: { select: { subscriptions: true } } },
        })
      : Promise.resolve([]),
    isAdmin ? prisma.coupon.findMany({ orderBy: { createdAt: 'desc' } }) : Promise.resolve([]),
    isAdmin
      ? prisma.user.findMany({
          orderBy: { createdAt: 'desc' },
          take: 250,
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            role: true,
            status: true,
            createdAt: true,
            lastActivityAt: true,
          },
        })
      : Promise.resolve([]),
    isAdmin
      ? prisma.siteAnnouncement.findMany({
          orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
          take: 50,
        })
      : Promise.resolve([]),
    prisma.contentSyncLog.findMany({ orderBy: { createdAt: 'desc' }, take: 10 }),
    prisma.tutorConfig.findUnique({ where: { id: 'default' } }),
  ]);

  const formattedPayments = isAdmin
    ? paymentsSummary.map((p) => {
        const { refundedCents, refunds } = extractRefundSummary(p.auditPayload);
        const remainingCents =
          p.status === 'REFUNDED' ? 0 : Math.max(0, p.amountCents - refundedCents);
        const hasMpOrderId =
          Boolean(
            p.auditPayload &&
              typeof p.auditPayload === 'object' &&
              !Array.isArray(p.auditPayload) &&
              typeof (p.auditPayload as Record<string, unknown>).mpOrderId === 'string' &&
              ((p.auditPayload as Record<string, unknown>).mpOrderId as string).trim().length > 0
          ) || Boolean(p.mpPreferenceId?.startsWith('ORD'));
        const hasMpRef = Boolean(p.mpPaymentId || hasMpOrderId);
        return {
          id: p.id,
          mpPaymentId: p.mpPaymentId,
          amountCents: p.amountCents,
          currency: p.currency,
          status: p.status,
          statusDetail: p.statusDetail,
          productType: p.productType,
          createdAt: p.createdAt,
          paidAt: p.paidAt,
          user: p.user,
          course: p.course,
          subscriptionPlan: p.subscription?.plan
            ? {
                name: p.subscription.plan.name,
                billingInterval: p.subscription.plan.billingInterval,
              }
            : null,
          coupon: p.coupon
            ? {
                code: p.coupon.code,
                discountType: p.coupon.discountType,
                discountValue: p.coupon.discountValue,
              }
            : null,
          refundedCents,
          remainingCents,
          refundsCount: refunds.length,
          canRefund: p.status === 'APPROVED' && remainingCents > 0 && hasMpRef,
        };
      })
    : [];

  const formattedSubscriptions = isAdmin
    ? subscriptionsList.map((s) => {
        const { couponCode } = extractCouponFromHistory(s.history);
        return {
          id: s.id,
          planId: s.planId,
          hasMpPreapproval: Boolean(s.mpPreapprovalId),
          userName: `${s.user.firstName} ${s.user.lastName}`.trim(),
          userEmail: s.user.email,
          planName: s.plan.name,
          billingInterval: s.plan.billingInterval,
          priceCents: s.plan.priceCents,
          status: s.status,
          currentPeriodStart: s.currentPeriodStart,
          currentPeriodEnd: s.currentPeriodEnd,
          cancelledAt: s.cancelledAt,
          createdAt: s.createdAt,
          couponCode,
        };
      })
    : [];

  const approvedRevenueCents = isAdmin
    ? formattedPayments
        .filter((p) => p.status === 'APPROVED')
        .reduce((acc, p) => acc + Math.max(0, p.amountCents - p.refundedCents), 0)
    : 0;
  const pendingPayments = isAdmin
    ? paymentsSummary.filter((p) => p.status === 'PENDING' || p.status === 'IN_PROCESS').length
    : 0;
  const rejectedPayments = isAdmin
    ? paymentsSummary.filter((p) => p.status === 'REJECTED').length
    : 0;

  const totalDelegations = autonomyLogs.filter((l) => l.delegationDetected).length;
  const resolvedEvaluated = autonomyLogs.filter((l) => l.resolvedWithoutAssistance !== null);
  const resolvedAutonomously = resolvedEvaluated.filter(
    (l) => l.resolvedWithoutAssistance === true
  ).length;

  // Map user progress per lesson for enrolledStudents & lessonFeedback aggregation
  const progressByUserLesson = new Map<
    string,
    { isCompleted: boolean; studyTimeSeconds: number; lastActivityAt: Date }
  >();
  const feedbackMap = new Map<
    string,
    {
      lessonId: string;
      courseId: string;
      courseTitle: string;
      unitTitle: string;
      lessonTitle: string;
      likes: number;
      dislikes: number;
      completions: number;
      totalStudySeconds: number;
      viewers: number;
    }
  >();

  let totalLikes = 0;
  let totalDislikes = 0;
  let totalCompletedLessons = 0;

  for (const rec of progressRecords) {
    progressByUserLesson.set(`${rec.userId}:${rec.lessonId}`, {
      isCompleted: rec.isCompleted,
      studyTimeSeconds: rec.studyTimeSeconds,
      lastActivityAt: rec.lastActivityAt,
    });

    if (rec.isCompleted) totalCompletedLessons += 1;
    if (rec.feedbackRating === 'like') totalLikes += 1;
    if (rec.feedbackRating === 'dislike') totalDislikes += 1;

    const existing = feedbackMap.get(rec.lessonId) ?? {
      lessonId: rec.lessonId,
      courseId: rec.lesson.unit.course.id,
      courseTitle: rec.lesson.unit.course.title,
      unitTitle: rec.lesson.unit.title,
      lessonTitle: rec.lesson.title,
      likes: 0,
      dislikes: 0,
      completions: 0,
      totalStudySeconds: 0,
      viewers: 0,
    };
    existing.viewers += 1;
    existing.totalStudySeconds += rec.studyTimeSeconds;
    if (rec.isCompleted) existing.completions += 1;
    if (rec.feedbackRating === 'like') existing.likes += 1;
    if (rec.feedbackRating === 'dislike') existing.dislikes += 1;
    feedbackMap.set(rec.lessonId, existing);
  }

  const enrolledStudents = enrollments.map((enr) => {
    const lessonIds = enr.course.units.flatMap((u) => u.lessons.map((l) => l.id));
    let completedLessons = 0;
    let studyTimeSeconds = 0;
    let lastActivityAt: Date | null = null;
    for (const lid of lessonIds) {
      const p = progressByUserLesson.get(`${enr.user.id}:${lid}`);
      if (!p) continue;
      if (p.isCompleted) completedLessons += 1;
      studyTimeSeconds += p.studyTimeSeconds;
      if (!lastActivityAt || p.lastActivityAt > lastActivityAt) {
        lastActivityAt = p.lastActivityAt;
      }
    }
    const totalLessons = lessonIds.length;
    return {
      enrollmentId: enr.id,
      userId: enr.user.id,
      userName: `${enr.user.firstName} ${enr.user.lastName}`.trim(),
      userEmail: enr.user.email,
      courseId: enr.course.id,
      courseTitle: enr.course.title,
      accessType: enr.accessType,
      status: enr.status,
      grantedAt: enr.grantedAt,
      completedLessons,
      totalLessons,
      progressPercent: totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0,
      studyTimeMinutes: Math.round(studyTimeSeconds / 60),
      lastActivityAt,
    };
  });

  const lessonFeedback = Array.from(feedbackMap.values())
    .map((f) => {
      const totalVotes = f.likes + f.dislikes;
      return {
        lessonId: f.lessonId,
        courseId: f.courseId,
        courseTitle: f.courseTitle,
        unitTitle: f.unitTitle,
        lessonTitle: f.lessonTitle,
        likes: f.likes,
        dislikes: f.dislikes,
        clarityPercent: totalVotes > 0 ? Math.round((f.likes / totalVotes) * 100) : null,
        completions: f.completions,
        avgStudyMinutes: f.viewers > 0 ? Math.round(f.totalStudySeconds / f.viewers / 60) : 0,
      };
    })
    .sort((a, b) => b.likes + b.dislikes - (a.likes + a.dislikes) || b.completions - a.completions);

  const avgCompletionPercent =
    enrolledStudents.length > 0
      ? Math.round(
          enrolledStudents.reduce((acc, s) => acc + s.progressPercent, 0) / enrolledStudents.length
        )
      : 0;
  const totalAttempts = exerciseAttempts.length;
  const correctAttempts = exerciseAttempts.filter((a) => a.isCorrect).length;
  const independentCorrect = exerciseAttempts.filter(
    (a) => a.isCorrect && a.solvedIndependently
  ).length;
  const totalFeedbackVotes = totalLikes + totalDislikes;

  return NextResponse.json({
    metrics: {
      usersCount,
      coursesCount: courses.length,
      approvedRevenueCents,
      activeSubscriptions,
      pendingPayments,
      rejectedPayments,
      totalMessages: tutorUsage._count._all,
      totalTokens: (tutorUsage._sum.inputTokens ?? 0) + (tutorUsage._sum.outputTokens ?? 0),
      autonomyLogsCount: autonomyLogs.length,
      totalDelegations,
      autonomyRatePercent:
        resolvedEvaluated.length > 0
          ? Math.round((resolvedAutonomously / resolvedEvaluated.length) * 100)
          : null,
    },
    academicStats: {
      activeEnrollments: enrollments.filter((e) => e.status === 'ACTIVE').length,
      totalCompletedLessons,
      avgCompletionPercent,
      totalExerciseAttempts: totalAttempts,
      exerciseAccuracyPercent:
        totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : null,
      independentSolvePercent:
        correctAttempts > 0 ? Math.round((independentCorrect / correctAttempts) * 100) : null,
      totalLikes,
      totalDislikes,
      clarityPercent:
        totalFeedbackVotes > 0 ? Math.round((totalLikes / totalFeedbackVotes) * 100) : null,
    },
    categories: categories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      coursesCount: cat._count.courses,
    })),
    courses: courses.map((c) => ({
      id: c.id,
      slug: c.slug,
      title: c.title,
      description: c.description,
      category: c.category,
      categoryIds: c.categories.map((cc) => cc.category.id),
      categories: c.categories.map((cc) => cc.category),
      difficulty: c.difficulty,
      status: c.status,
      accessMode: c.accessMode,
      priceCents: c.priceCents,
      currency: c.currency,
      authorSignatureName: c.authorSignatureName,
      authorSignatureTitle: c.authorSignatureTitle,
      authorSignatureUrl: c.authorSignatureUrl,
      adminModified: c.adminModified,
      unitsCount: c._count.units,
      lessonsCount: c.units.reduce((acc, u) => acc + u.lessons.length, 0),
      freePreviewCount: c.units.reduce(
        (acc, u) => acc + u.lessons.filter((l) => l.isFreePreview).length,
        0
      ),
      enrollmentsCount: c._count.enrollments,
      authors: c.authors.map((a) => ({
        userId: a.userId,
        role: a.role,
        name: `${a.user.firstName} ${a.user.lastName}`.trim(),
        email: a.user.email,
      })),
    })),
    enrolledStudents,
    lessonFeedback,
    payments: formattedPayments,
    subscriptions: formattedSubscriptions,
    plans: isAdmin
      ? plans.map((p) => ({
          id: p.id,
          slug: p.slug,
          name: p.name,
          description: p.description,
          billingInterval: p.billingInterval,
          priceCents: p.priceCents,
          currency: p.currency,
          dailyAiTokenLimit: p.dailyAiTokenLimit,
          features: Array.isArray(p.features)
            ? p.features.filter((f): f is string => typeof f === 'string')
            : [],
          isActive: p.isActive,
          subscriptionsCount: p._count.subscriptions,
        }))
      : [],
    coupons: isAdmin
      ? (() => {
          const nowMs = Date.now();
          return coupons.map((cp) => {
            const validityStatus: 'ACTIVE_NOW' | 'SCHEDULED' | 'EXPIRED' | 'PAUSED' = !cp.isActive
              ? 'PAUSED'
              : cp.validFrom && cp.validFrom.getTime() > nowMs
                ? 'SCHEDULED'
                : cp.validUntil && cp.validUntil.getTime() < nowMs
                  ? 'EXPIRED'
                  : 'ACTIVE_NOW';
            return {
              ...cp,
              validityStatus,
            };
          });
        })()
      : [],
    users,
    announcements: isAdmin
      ? announcementsList.map((a) => ({
          id: a.id,
          message: a.message,
          badgeText: a.badgeText,
          couponCode: a.couponCode,
          ctaLabel: a.ctaLabel,
          ctaUrl: a.ctaUrl,
          variant: a.variant,
          isActive: a.isActive,
          startsAt: a.startsAt,
          endsAt: a.endsAt,
          priority: a.priority,
          updatedAt: a.updatedAt,
          computedStatus: computeAnnouncementStatus(a),
        }))
      : [],
    syncLogs,
    tutorConfig,
  });
}
