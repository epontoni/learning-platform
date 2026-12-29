import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';

/**
 * Grants course enrollment atomically ONLY after a payment has been verified
 * server-side via Mercado Pago API (never from redirect query parameters).
 */
export async function applyVerifiedPaymentOutcome(params: {
  externalReference: string;
  mpPaymentId: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'REFUNDED' | 'IN_PROCESS';
  statusDetail?: string | null;
  amountCents?: number;
  rawPayload: Record<string, unknown>;
}): Promise<{ updated: boolean; grantedAccess: boolean }> {
  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { mpExternalReference: params.externalReference },
    });

    if (!payment) {
      return { updated: false, grantedAccess: false };
    }

    // Verify amount integrity when Mercado Pago provides it
    if (
      params.status === 'APPROVED' &&
      typeof params.amountCents === 'number' &&
      params.amountCents < payment.amountCents
    ) {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: 'REJECTED',
          statusDetail: 'amount_mismatch',
          mpPaymentId: params.mpPaymentId,
          auditPayload: params.rawPayload as Prisma.InputJsonValue,
        },
      });
      return { updated: true, grantedAccess: false };
    }

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        mpPaymentId: params.mpPaymentId,
        status: params.status,
        statusDetail: params.statusDetail ?? null,
        auditPayload: params.rawPayload as Prisma.InputJsonValue,
        ...(params.status === 'APPROVED' && !payment.paidAt ? { paidAt: new Date() } : {}),
      },
    });

    let grantedAccess = false;

    if (params.status === 'APPROVED' && payment.courseId) {
      await tx.enrollment.upsert({
        where: {
          userId_courseId: { userId: payment.userId, courseId: payment.courseId },
        },
        update: {
          accessType: 'ONE_TIME',
          status: 'ACTIVE',
          expiresAt: null,
        },
        create: {
          userId: payment.userId,
          courseId: payment.courseId,
          accessType: 'ONE_TIME',
          status: 'ACTIVE',
          expiresAt: null,
        },
      });

      if (payment.couponId && payment.status !== 'APPROVED') {
        await tx.coupon.update({
          where: { id: payment.couponId },
          data: { redemptionsCount: { increment: 1 } },
        });
      }

      grantedAccess = true;
    }

    if (params.status === 'REFUNDED' && payment.courseId) {
      await tx.enrollment.updateMany({
        where: {
          userId: payment.userId,
          courseId: payment.courseId,
          accessType: 'ONE_TIME',
        },
        data: { status: 'REVOKED' },
      });
    }

    return { updated: true, grantedAccess };
  });
}

/**
 * Updates subscription lifecycle and syncs SUBSCRIPTION enrollments.
 * Never revokes ONE_TIME or FREE enrollments.
 */
export async function applyVerifiedSubscriptionOutcome(params: {
  externalReference: string;
  mpPreapprovalId: string;
  status: 'PENDING' | 'AUTHORIZED' | 'PAUSED' | 'PAYMENT_FAILED' | 'CANCELLED' | 'EXPIRED';
  currentPeriodEnd?: Date | null;
  reason?: string;
}): Promise<{ updated: boolean }> {
  return prisma.$transaction(async (tx) => {
    const sub = await tx.subscription.findUnique({
      where: { mpExternalReference: params.externalReference },
      include: { plan: true },
    });

    if (!sub) return { updated: false };

    const historyArr = Array.isArray(sub.history) ? [...sub.history] : [];
    historyArr.push({
      at: new Date().toISOString(),
      from: sub.status,
      to: params.status,
      reason: params.reason || 'mercadopago_webhook',
    });

    const periodEnd =
      params.currentPeriodEnd ??
      (params.status === 'AUTHORIZED'
        ? new Date(
            Date.now() +
              (sub.plan.billingInterval === 'ANNUAL' ? 365 : 30) * 24 * 60 * 60 * 1000
          )
        : sub.currentPeriodEnd);

    await tx.subscription.update({
      where: { id: sub.id },
      data: {
        mpPreapprovalId: params.mpPreapprovalId,
        status: params.status,
        currentPeriodStart:
          params.status === 'AUTHORIZED' && !sub.currentPeriodStart
            ? new Date()
            : sub.currentPeriodStart,
        currentPeriodEnd: periodEnd,
        ...(params.status === 'CANCELLED' ? { cancelledAt: new Date() } : {}),
        history: historyArr as Prisma.InputJsonValue,
      },
    });

    // If subscription leaves active status, expire only SUBSCRIPTION enrollments
    if (
      params.status === 'CANCELLED' ||
      params.status === 'EXPIRED' ||
      params.status === 'PAYMENT_FAILED' ||
      params.status === 'PAUSED'
    ) {
      const stillValid =
        params.status === 'CANCELLED' && periodEnd && periodEnd.getTime() > Date.now();
      if (!stillValid) {
        await tx.enrollment.updateMany({
          where: { userId: sub.userId, accessType: 'SUBSCRIPTION', status: 'ACTIVE' },
          data: { status: 'EXPIRED' },
        });
      }
    }

    return { updated: true };
  });
}
