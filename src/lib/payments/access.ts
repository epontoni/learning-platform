import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { extractCouponFromHistory } from '@/lib/payments/mercadopago';
import {
  type BillingIntervalValue,
  getBillingIntervalDays,
} from '@/lib/payments/billing-intervals';

/**
 * Prisma filter matching a subscription that currently grants access:
 * either AUTHORIZED (not past period end) or CANCELLED while still inside
 * the already-paid period (grace days until currentPeriodEnd).
 */
export function getEffectiveSubscriptionWhere(
  userId: string,
  now: Date = new Date()
): Prisma.SubscriptionWhereInput {
  return {
    userId,
    OR: [
      {
        status: 'AUTHORIZED',
        OR: [{ currentPeriodEnd: null }, { currentPeriodEnd: { gt: now } }],
      },
      {
        status: 'CANCELLED',
        currentPeriodEnd: { gt: now },
      },
    ],
  };
}

export interface ActiveSubscriptionSummary {
  id: string;
  planSlug: string;
  planName: string;
  billingInterval: BillingIntervalValue;
  dailyAiTokenLimit: number;
  status: string;
  currentPeriodEnd: string | null;
  remainingDays: number;
  isCancelledGrace: boolean;
}

/**
 * Returns true if the user has ever had a non-PENDING subscription or a
 * completed/refunded subscription payment. Abandoned PENDING checkouts do not
 * disqualify a user from "first subscription only" coupons.
 */
export async function hasUserPriorSubscription(userId: string): Promise<boolean> {
  const [priorSub, priorPayment] = await Promise.all([
    prisma.subscription.findFirst({
      where: { userId, status: { not: 'PENDING' } },
      select: { id: true },
    }),
    prisma.payment.findFirst({
      where: {
        userId,
        productType: 'SUBSCRIPTION_PAYMENT',
        status: { in: ['APPROVED', 'REFUNDED'] },
      },
      select: { id: true },
    }),
  ]);
  return Boolean(priorSub || priorPayment);
}

/**
 * Returns the user's currently effective subscription (AUTHORIZED or CANCELLED
 * inside its already-paid grace period), or null if none is active.
 */
export async function getUserActiveSubscriptionSummary(
  userId: string
): Promise<ActiveSubscriptionSummary | null> {
  try {
    const now = new Date();
    const sub = await prisma.subscription.findFirst({
      where: getEffectiveSubscriptionWhere(userId, now),
      orderBy: [{ status: 'asc' }, { currentPeriodEnd: 'desc' }],
      include: {
        plan: {
          select: {
            slug: true,
            name: true,
            billingInterval: true,
            dailyAiTokenLimit: true,
          },
        },
      },
    });
    if (!sub) return null;

    const endMs = sub.currentPeriodEnd ? sub.currentPeriodEnd.getTime() : null;
    const remainingDays =
      endMs && endMs > now.getTime()
        ? Math.max(1, Math.ceil((endMs - now.getTime()) / (24 * 60 * 60 * 1000)))
        : 0;

    return {
      id: sub.id,
      planSlug: sub.plan.slug,
      planName: sub.plan.name,
      billingInterval: sub.plan.billingInterval,
      dailyAiTokenLimit: sub.plan.dailyAiTokenLimit,
      status: sub.status,
      currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
      remainingDays,
      isCancelledGrace: sub.status === 'CANCELLED',
    };
  } catch (err) {
    console.warn('[payments/access] getUserActiveSubscriptionSummary fallback:', err);
    return null;
  }
}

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

    const existingPayload =
      payment.auditPayload &&
      typeof payment.auditPayload === 'object' &&
      !Array.isArray(payment.auditPayload)
        ? (payment.auditPayload as Record<string, unknown>)
        : {};
    const mergedPayload: Record<string, unknown> = {
      ...existingPayload,
      ...params.rawPayload,
      ...(existingPayload.refundedCents !== undefined
        ? { refundedCents: existingPayload.refundedCents }
        : {}),
      ...(existingPayload.refunds !== undefined ? { refunds: existingPayload.refunds } : {}),
      ...(existingPayload.mpOrderId !== undefined && params.rawPayload.mpOrderId === undefined
        ? { mpOrderId: existingPayload.mpOrderId }
        : {}),
      ...(existingPayload.apiVersion !== undefined && params.rawPayload.apiVersion === undefined
        ? { apiVersion: existingPayload.apiVersion }
        : {}),
    };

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
          auditPayload: mergedPayload as Prisma.InputJsonValue,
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
        auditPayload: mergedPayload as Prisma.InputJsonValue,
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

    if (
      params.status === 'REFUNDED' &&
      params.statusDetail !== 'partially_refunded'
    ) {
      if (payment.courseId) {
        await tx.enrollment.updateMany({
          where: {
            userId: payment.userId,
            courseId: payment.courseId,
            accessType: 'ONE_TIME',
          },
          data: { status: 'REVOKED' },
        });
      }
      if (payment.subscriptionId) {
        await cancelSubscriptionForRefund(
          tx,
          payment.subscriptionId,
          payment.id,
          new Date(),
          'payment_refunded_webhook'
        );
      }
    }

    return { updated: true, grantedAccess };
  });
}

/**
 * Cancels a subscription immediately and expires its SUBSCRIPTION enrollments
 * when a full refund is processed for one of its payments.
 */
async function cancelSubscriptionForRefund(
  tx: Prisma.TransactionClient,
  subscriptionId: string,
  paymentId: string,
  now: Date,
  reason: string
): Promise<boolean> {
  const sub = await tx.subscription.findUnique({
    where: { id: subscriptionId },
    select: { id: true, userId: true, status: true, cancelledAt: true, history: true },
  });
  if (!sub) return false;

  const historyArr = Array.isArray(sub.history) ? [...sub.history] : [];
  historyArr.push({
    at: now.toISOString(),
    from: sub.status,
    to: 'CANCELLED',
    reason,
    paymentId,
  });

  await tx.subscription.update({
    where: { id: sub.id },
    data: {
      status: 'CANCELLED',
      cancelledAt: sub.cancelledAt ?? now,
      cancelAtPeriodEnd: false,
      currentPeriodEnd: now,
      history: historyArr as Prisma.InputJsonValue,
    },
  });

  await tx.enrollment.updateMany({
    where: {
      userId: sub.userId,
      accessType: 'SUBSCRIPTION',
      status: 'ACTIVE',
    },
    data: {
      status: 'EXPIRED',
      expiresAt: now,
    },
  });

  return true;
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
            Date.now() + getBillingIntervalDays(sub.plan.billingInterval) * 24 * 60 * 60 * 1000
          )
        : sub.currentPeriodEnd);

    const stillValidAfterCancel =
      params.status === 'CANCELLED' &&
      Boolean(periodEnd && periodEnd.getTime() > Date.now());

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
        cancelAtPeriodEnd: params.status === 'AUTHORIZED' ? false : stillValidAfterCancel,
        ...(params.status === 'AUTHORIZED' ? { cancelledAt: null } : {}),
        ...(params.status === 'CANCELLED' && !sub.cancelledAt ? { cancelledAt: new Date() } : {}),
        history: historyArr as Prisma.InputJsonValue,
      },
    });

    // Increment coupon redemption counter once when a discounted subscription becomes AUTHORIZED
    if (params.status === 'AUTHORIZED' && sub.status !== 'AUTHORIZED') {
      const couponEntry = historyArr.find(
        (entry) =>
          entry &&
          typeof entry === 'object' &&
          'couponId' in entry &&
          typeof (entry as { couponId?: unknown }).couponId === 'string'
      ) as { couponId?: string } | undefined;
      if (couponEntry?.couponId) {
        await tx.coupon
          .update({
            where: { id: couponEntry.couponId },
            data: { redemptionsCount: { increment: 1 } },
          })
          .catch(() => {});
      }
    }

    // If subscription leaves active status, preserve SUBSCRIPTION enrollments until periodEnd when cancelled
    if (
      params.status === 'CANCELLED' ||
      params.status === 'EXPIRED' ||
      params.status === 'PAYMENT_FAILED' ||
      params.status === 'PAUSED'
    ) {
      if (stillValidAfterCancel && periodEnd) {
        await tx.enrollment.updateMany({
          where: { userId: sub.userId, accessType: 'SUBSCRIPTION', status: 'ACTIVE' },
          data: { expiresAt: periodEnd },
        });
      } else {
        await tx.enrollment.updateMany({
          where: { userId: sub.userId, accessType: 'SUBSCRIPTION', status: 'ACTIVE' },
          data: { status: 'EXPIRED' },
        });
      }
    }

    return { updated: true };
  });
}

/**
 * Records an individual recurring subscription charge (invoice / authorized payment)
 * as its own Payment row linked to the Subscription so each installment can be
 * inspected and refunded independently (full or partial) from /admin.
 */
export async function recordSubscriptionPayment(params: {
  preapprovalId?: string | null;
  externalReference?: string | null;
  mpPaymentId: string;
  invoiceId?: string | null;
  amountCents: number;
  currency?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'REFUNDED' | 'IN_PROCESS';
  statusDetail?: string | null;
  paidAt?: Date | null;
  rawPayload: Record<string, unknown>;
}): Promise<{ recorded: boolean; paymentId?: string }> {
  return prisma.$transaction(async (tx) => {
    const sub = await tx.subscription.findFirst({
      where: {
        OR: [
          ...(params.preapprovalId ? [{ mpPreapprovalId: params.preapprovalId }] : []),
          ...(params.externalReference
            ? [{ mpExternalReference: params.externalReference }]
            : []),
        ],
      },
      include: { plan: true },
    });

    if (!sub) {
      return { recorded: false };
    }

    const { couponId } = extractCouponFromHistory(sub.history);
    const existing = await tx.payment.findUnique({
      where: { mpPaymentId: params.mpPaymentId },
    });

    const baseAudit: Record<string, unknown> = {
      ...params.rawPayload,
      subscriptionPlanName: sub.plan.name,
      billingInterval: sub.plan.billingInterval,
    };

    if (existing) {
      const existingPayload =
        existing.auditPayload &&
        typeof existing.auditPayload === 'object' &&
        !Array.isArray(existing.auditPayload)
          ? (existing.auditPayload as Record<string, unknown>)
          : {};
      const mergedPayload: Record<string, unknown> = {
        ...existingPayload,
        ...baseAudit,
        ...(existingPayload.refundedCents !== undefined
          ? { refundedCents: existingPayload.refundedCents }
          : {}),
        ...(existingPayload.refunds !== undefined ? { refunds: existingPayload.refunds } : {}),
      };

      const nextStatus =
        params.statusDetail === 'partially_refunded' && existing.status === 'APPROVED'
          ? 'APPROVED'
          : params.status;

      await tx.payment.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          statusDetail: params.statusDetail ?? existing.statusDetail,
          ...(params.amountCents > 0 ? { amountCents: params.amountCents } : {}),
          ...(nextStatus === 'APPROVED' && !existing.paidAt
            ? { paidAt: params.paidAt ?? new Date() }
            : {}),
          auditPayload: mergedPayload as unknown as Prisma.InputJsonValue,
        },
      });
      if (nextStatus === 'REFUNDED' && params.statusDetail !== 'partially_refunded') {
        await cancelSubscriptionForRefund(
          tx,
          sub.id,
          existing.id,
          new Date(),
          'payment_refunded_webhook'
        );
      }
      return { recorded: true, paymentId: existing.id };
    }

    const created = await tx.payment.create({
      data: {
        userId: sub.userId,
        subscriptionId: sub.id,
        couponId,
        mpPaymentId: params.mpPaymentId,
        mpPreferenceId: params.invoiceId ?? sub.mpPreapprovalId ?? null,
        mpExternalReference: `subpay_${sub.id}_${params.mpPaymentId}`,
        amountCents: params.amountCents,
        currency: params.currency || sub.plan.currency || 'ARS',
        status: params.status,
        productType: 'SUBSCRIPTION_PAYMENT',
        statusDetail: params.statusDetail ?? null,
        paidAt: params.status === 'APPROVED' ? (params.paidAt ?? new Date()) : null,
        auditPayload: baseAudit as unknown as Prisma.InputJsonValue,
      },
    });

    if (params.status === 'REFUNDED' && params.statusDetail !== 'partially_refunded') {
      await cancelSubscriptionForRefund(
        tx,
        sub.id,
        created.id,
        new Date(),
        'payment_refunded_webhook'
      );
    }

    return { recorded: true, paymentId: created.id };
  });
}
