import crypto from 'crypto';
import type { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { requireRole, AuthError } from '@/lib/auth/permissions';
import { verifySameOrigin } from '@/lib/security/csrf';
import { logAuditEvent } from '@/lib/security/audit';
import {
  isMercadoPagoConfigured,
  extractRefundSummary,
  refundMercadoPagoOrder,
  refundMercadoPagoPayment,
  cancelMercadoPagoPreapproval,
  type PaymentRefundRecord,
} from '@/lib/payments/mercadopago';

const refundSchema = z
  .object({
    paymentId: z.string().min(1),
    mode: z.enum(['FULL', 'PARTIAL']),
    amountCents: z.number().int().min(100).optional(),
    reason: z.string().trim().max(200).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.mode === 'PARTIAL' && typeof val.amountCents !== 'number') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['amountCents'],
        message: 'Debés indicar un monto válido (mínimo $1 ARS) para un reembolso parcial.',
      });
    }
  });

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  let actor;
  try {
    actor = await requireRole(['ADMIN']);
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

  if (!isMercadoPagoConfigured()) {
    return NextResponse.json(
      { error: 'Mercado Pago no está configurado en el servidor.' },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = refundSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Datos de reembolso inválidos.' },
      { status: 400 }
    );
  }

  const { paymentId, mode, amountCents, reason } = parsed.data;

  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      user: { select: { email: true } },
      course: { select: { title: true } },
      subscription: {
        select: {
          id: true,
          status: true,
          mpPreapprovalId: true,
          cancelledAt: true,
          history: true,
        },
      },
    },
  });

  if (!payment) {
    return NextResponse.json({ error: 'Pago no encontrado.' }, { status: 404 });
  }

  if (payment.status === 'REFUNDED') {
    return NextResponse.json(
      { error: 'Este pago ya fue reembolsado por completo.' },
      { status: 400 }
    );
  }

  if (payment.status !== 'APPROVED') {
    return NextResponse.json(
      { error: 'Solo se pueden reembolsar pagos en estado APPROVED.' },
      { status: 400 }
    );
  }

  const { refundedCents, refunds } = extractRefundSummary(payment.auditPayload);
  const remainingCents = Math.max(0, payment.amountCents - refundedCents);

  if (remainingCents <= 0) {
    return NextResponse.json(
      { error: 'No queda saldo reembolsable en este pago.' },
      { status: 400 }
    );
  }

  let targetRefundCents: number;
  if (mode === 'PARTIAL') {
    if (typeof amountCents !== 'number' || amountCents <= 0) {
      return NextResponse.json(
        { error: 'Debés indicar un monto válido para el reembolso parcial.' },
        { status: 400 }
      );
    }
    if (amountCents > remainingCents) {
      return NextResponse.json(
        {
          error: `El monto supera el saldo reembolsable (${(remainingCents / 100).toFixed(2)} ${payment.currency}).`,
        },
        { status: 400 }
      );
    }
    targetRefundCents = amountCents;
  } else {
    targetRefundCents = remainingCents;
  }

  const payloadObj: Record<string, unknown> =
    payment.auditPayload &&
    typeof payment.auditPayload === 'object' &&
    !Array.isArray(payment.auditPayload)
      ? (payment.auditPayload as Record<string, unknown>)
      : {};

  const orderId =
    (typeof payloadObj.mpOrderId === 'string' && payloadObj.mpOrderId.trim().length > 0
      ? payloadObj.mpOrderId.trim()
      : null) ||
    (payment.mpPreferenceId?.startsWith('ORD') ? payment.mpPreferenceId : null);

  const isOrdersApi = payloadObj.apiVersion === 'orders_v1' || Boolean(orderId);
  const isFullEntirePayment = targetRefundCents >= remainingCents && refundedCents === 0;
  const idempotencyKey = `refund_${payment.id}_${crypto.randomUUID()}`;

  let providerRefundId: string | null = null;

  try {
    if (isOrdersApi && orderId) {
      const res = await refundMercadoPagoOrder({
        orderId,
        ...(isFullEntirePayment
          ? {}
          : { amountCents: targetRefundCents, transactionId: payment.mpPaymentId }),
        idempotencyKey,
      });
      providerRefundId = res.providerRefundId;
    } else if (payment.mpPaymentId) {
      const res = await refundMercadoPagoPayment({
        paymentId: payment.mpPaymentId,
        ...(isFullEntirePayment ? {} : { amountCents: targetRefundCents }),
        idempotencyKey,
      });
      providerRefundId = res.providerRefundId;
    } else {
      return NextResponse.json(
        { error: 'Este pago no posee un ID de operación de Mercado Pago reembolsable.' },
        { status: 400 }
      );
    }
  } catch (err) {
    console.error('[api/admin/payments/refund]', err);
    const mpErr = err as { status?: number; message?: string; error?: string };
    const status =
      mpErr?.status && mpErr.status >= 400 && mpErr.status < 500 ? 400 : 502;
    const message =
      (err instanceof Error && err.message) ||
      mpErr?.error ||
      'Mercado Pago rechazó la solicitud de reembolso.';
    return NextResponse.json({ error: message }, { status });
  }

  const newTotalRefundedCents = refundedCents + targetRefundCents;
  const fullyRefunded = newTotalRefundedCents >= payment.amountCents;

  // Locate linked subscription (explicit FK or fallback for legacy subscription payments)
  const linkedSub =
    payment.subscription ??
    (payment.productType === 'SUBSCRIPTION_PAYMENT'
      ? await prisma.subscription.findFirst({
          where: {
            userId: payment.userId,
            status: { in: ['AUTHORIZED', 'PAUSED', 'PENDING', 'CANCELLED'] },
          },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            status: true,
            mpPreapprovalId: true,
            cancelledAt: true,
            history: true,
          },
        })
      : null);

  let subscriptionCancelled = false;
  if (
    fullyRefunded &&
    linkedSub?.mpPreapprovalId &&
    linkedSub.status !== 'CANCELLED' &&
    linkedSub.status !== 'EXPIRED'
  ) {
    try {
      await cancelMercadoPagoPreapproval(linkedSub.mpPreapprovalId);
    } catch (mpSubErr) {
      // Do not fail the refund response if MP already cancelled the preapproval
      console.warn('[api/admin/payments/refund] Preapproval cancel warning:', mpSubErr);
    }
  }

  const now = new Date();
  const newEntry: PaymentRefundRecord = {
    id: idempotencyKey,
    amountCents: targetRefundCents,
    at: now.toISOString(),
    actorId: actor.id,
    mode: fullyRefunded ? 'FULL' : 'PARTIAL',
    ...(reason ? { reason } : {}),
    providerRefundId,
  };

  await prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: fullyRefunded ? 'REFUNDED' : 'APPROVED',
        statusDetail: fullyRefunded ? 'refunded' : 'partially_refunded',
        auditPayload: {
          ...payloadObj,
          refundedCents: newTotalRefundedCents,
          refunds: [...refunds, newEntry],
        } as unknown as Prisma.InputJsonValue,
      },
    });

    if (fullyRefunded && payment.courseId) {
      await tx.enrollment.updateMany({
        where: {
          userId: payment.userId,
          courseId: payment.courseId,
          accessType: 'ONE_TIME',
        },
        data: { status: 'REVOKED' },
      });
    }

    if (linkedSub) {
      const subHistory = Array.isArray(linkedSub.history) ? [...linkedSub.history] : [];
      if (fullyRefunded) {
        subHistory.push({
          at: now.toISOString(),
          from: linkedSub.status,
          to: 'CANCELLED',
          reason: 'payment_refunded',
          paymentId: payment.id,
          amountCents: targetRefundCents,
        });
        await tx.subscription.update({
          where: { id: linkedSub.id },
          data: {
            status: 'CANCELLED',
            cancelledAt: linkedSub.cancelledAt ?? now,
            cancelAtPeriodEnd: false,
            currentPeriodEnd: now,
            history: subHistory as Prisma.InputJsonValue,
          },
        });
        await tx.enrollment.updateMany({
          where: {
            userId: payment.userId,
            accessType: 'SUBSCRIPTION',
            status: 'ACTIVE',
          },
          data: {
            status: 'EXPIRED',
            expiresAt: now,
          },
        });
        subscriptionCancelled = true;
      } else {
        subHistory.push({
          at: now.toISOString(),
          action: 'partial_refund',
          paymentId: payment.id,
          amountCents: targetRefundCents,
        });
        await tx.subscription.update({
          where: { id: linkedSub.id },
          data: {
            history: subHistory as Prisma.InputJsonValue,
          },
        });
      }
    }
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_PAYMENT_REFUNDED',
    entityType: 'Payment',
    entityId: payment.id,
    metadata: {
      mode,
      targetRefundCents,
      newTotalRefundedCents,
      fullyRefunded,
      subscriptionCancelled,
      subscriptionId: linkedSub?.id || null,
      providerRefundId,
      reason: reason || null,
      userEmail: payment.user.email,
      courseTitle: payment.course?.title || null,
    },
  });

  return NextResponse.json({
    ok: true,
    paymentId: payment.id,
    refundedCents: targetRefundCents,
    totalRefundedCents: newTotalRefundedCents,
    remainingCents: Math.max(0, payment.amountCents - newTotalRefundedCents),
    fullyRefunded,
    subscriptionCancelled,
  });
}
