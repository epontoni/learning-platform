import type { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { requireRole, AuthError } from '@/lib/auth/permissions';
import { verifySameOrigin } from '@/lib/security/csrf';
import { logAuditEvent } from '@/lib/security/audit';
import {
  cancelMercadoPagoPreapproval,
  isMercadoPagoConfigured,
} from '@/lib/payments/mercadopago';

const patchSchema = z.object({
  id: z.string().min(1),
  planId: z.string().min(1).optional(),
  status: z
    .enum(['PENDING', 'AUTHORIZED', 'PAUSED', 'PAYMENT_FAILED', 'CANCELLED', 'EXPIRED'])
    .optional(),
  currentPeriodStart: z.string().trim().nullable().optional(),
  currentPeriodEnd: z.string().trim().nullable().optional(),
  cancelInMercadoPago: z.boolean().optional().default(false),
  note: z.string().trim().max(200).optional(),
});

function parseDateInput(
  raw: string | null | undefined,
  boundary: 'start' | 'end'
): { ok: true; date: Date | null } | { ok: false } {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, date: null };
  }
  const isoCandidate = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? boundary === 'end'
      ? `${raw}T23:59:59.000Z`
      : `${raw}T12:00:00.000Z`
    : raw;
  const parsed = new Date(isoCandidate);
  if (Number.isNaN(parsed.getTime())) {
    return { ok: false };
  }
  return { ok: true, date: parsed };
}

export async function PATCH(req: Request) {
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Datos de suscripción inválidos.' },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const current = await prisma.subscription.findUnique({
    where: { id: data.id },
    include: {
      user: { select: { email: true } },
      plan: { select: { id: true, name: true } },
    },
  });

  if (!current) {
    return NextResponse.json({ error: 'Suscripción no encontrada.' }, { status: 404 });
  }

  const nextPlanId = data.planId ?? current.planId;
  const planChanged = nextPlanId !== current.planId;
  if (planChanged) {
    const targetPlan = await prisma.plan.findUnique({
      where: { id: nextPlanId },
      select: { id: true },
    });
    if (!targetPlan) {
      return NextResponse.json({ error: 'El plan seleccionado no existe.' }, { status: 404 });
    }
  }

  const startRes =
    data.currentPeriodStart !== undefined
      ? parseDateInput(data.currentPeriodStart, 'start')
      : { ok: true as const, date: current.currentPeriodStart };
  const endRes =
    data.currentPeriodEnd !== undefined
      ? parseDateInput(data.currentPeriodEnd, 'end')
      : { ok: true as const, date: current.currentPeriodEnd };

  if (!startRes.ok || !endRes.ok) {
    return NextResponse.json({ error: 'Formato de fecha inválido.' }, { status: 400 });
  }

  if (startRes.date && endRes.date && endRes.date <= startRes.date) {
    return NextResponse.json(
      { error: 'La fecha de finalización debe ser posterior a la fecha de inicio.' },
      { status: 400 }
    );
  }

  const nextStatus = data.status ?? current.status;
  const now = new Date();
  let mpCancelWarning: string | null = null;

  if (
    nextStatus === 'CANCELLED' &&
    data.cancelInMercadoPago &&
    current.mpPreapprovalId &&
    current.status !== 'CANCELLED' &&
    isMercadoPagoConfigured()
  ) {
    try {
      await cancelMercadoPagoPreapproval(current.mpPreapprovalId);
    } catch (err) {
      console.warn('[api/admin/subscriptions] MP cancel warning:', err);
      mpCancelWarning =
        'Se actualizó localmente, pero Mercado Pago no confirmó la cancelación remota (verificá el estado en el panel de MP).';
    }
  }

  const stillValidAfterCancel =
    nextStatus === 'CANCELLED' &&
    Boolean(endRes.date && endRes.date.getTime() > now.getTime());

  const historyArr = Array.isArray(current.history) ? [...current.history] : [];
  historyArr.push({
    at: now.toISOString(),
    from: current.status,
    to: nextStatus,
    actorId: actor.id,
    reason: data.note?.trim() || 'admin_manual_edit',
    ...(planChanged ? { fromPlanId: current.planId, toPlanId: nextPlanId } : {}),
  });

  const updated = await prisma.$transaction(async (tx) => {
    const sub = await tx.subscription.update({
      where: { id: current.id },
      data: {
        planId: nextPlanId,
        status: nextStatus,
        currentPeriodStart: startRes.date,
        currentPeriodEnd: endRes.date,
        cancelAtPeriodEnd: nextStatus === 'AUTHORIZED' ? false : stillValidAfterCancel,
        cancelledAt:
          nextStatus === 'CANCELLED'
            ? (current.cancelledAt ?? now)
            : nextStatus === 'AUTHORIZED'
              ? null
              : current.cancelledAt,
        history: historyArr as Prisma.InputJsonValue,
      },
    });

    if (nextStatus === 'AUTHORIZED') {
      await tx.enrollment.updateMany({
        where: { userId: current.userId, accessType: 'SUBSCRIPTION', status: 'EXPIRED' },
        data: { status: 'ACTIVE', expiresAt: endRes.date },
      });
    } else if (stillValidAfterCancel && endRes.date) {
      await tx.enrollment.updateMany({
        where: { userId: current.userId, accessType: 'SUBSCRIPTION', status: 'ACTIVE' },
        data: { expiresAt: endRes.date },
      });
    } else {
      await tx.enrollment.updateMany({
        where: { userId: current.userId, accessType: 'SUBSCRIPTION', status: 'ACTIVE' },
        data: { status: 'EXPIRED', expiresAt: endRes.date ?? now },
      });
    }

    return sub;
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_SUBSCRIPTION_UPDATED',
    entityType: 'Subscription',
    entityId: updated.id,
    metadata: {
      userEmail: current.user.email,
      fromStatus: current.status,
      toStatus: updated.status,
      fromPlanId: current.planId,
      toPlanId: updated.planId,
      currentPeriodStart: updated.currentPeriodStart?.toISOString() ?? null,
      currentPeriodEnd: updated.currentPeriodEnd?.toISOString() ?? null,
      cancelInMercadoPago: data.cancelInMercadoPago,
      mpCancelWarning,
      note: data.note?.trim() || null,
    },
  });

  return NextResponse.json({
    ok: true,
    subscription: updated,
    mpCancelWarning,
  });
}
