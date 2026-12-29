import crypto from 'crypto';
import type { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { getCurrentUser } from '@/lib/auth/session';
import { verifySameOrigin } from '@/lib/security/csrf';
import { hasUserPriorSubscription } from '@/lib/payments/access';
import { getBillingIntervalDays } from '@/lib/payments/billing-intervals';
import {
  isMercadoPagoConfigured,
  createMercadoPagoSubscription,
  calculateDiscountedAmount,
  isCouponApplicableToTarget,
} from '@/lib/payments/mercadopago';

const subSchema = z.object({
  planSlug: z.string().min(1),
  couponCode: z.string().trim().max(40).optional(),
});

function formatMpSubscriptionError(err: unknown): { status: number; message: string } | null {
  if (!err || typeof err !== 'object') return null;
  const mpErr = err as { status?: number; message?: string; error?: string };
  const raw = `${mpErr.message || ''} ${mpErr.error || ''}`.toLowerCase();

  if (mpErr.status && mpErr.status >= 400 && mpErr.status < 500) {
    if (raw.includes('payer') && (raw.includes('collector') || raw.includes('same') || raw.includes('test'))) {
      return {
        status: 400,
        message:
          'Mercado Pago rechazó el correo del pagador. En sandbox no podés suscribirte con la misma cuenta vendedora: configurá MERCADOPAGO_TEST_PAYER_EMAIL con un usuario comprador de prueba.',
      };
    }
    if (raw.includes('back_url')) {
      return {
        status: 400,
        message:
          'Mercado Pago exige una URL pública https:// válida en back_url. Configurá MERCADOPAGO_BACK_URL_BASE o APP_URL con https://.',
      };
    }
    return {
      status: 400,
      message: mpErr.message || mpErr.error || 'Mercado Pago rechazó la solicitud de suscripción.',
    };
  }

  return null;
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Debés iniciar sesión.' }, { status: 401 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Configuración de base de datos pendiente.' },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = subSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Plan inválido.' }, { status: 400 });
  }

  const plan = await prisma.plan.findUnique({ where: { slug: parsed.data.planSlug } });
  if (!plan || !plan.isActive || plan.priceCents <= 0) {
    return NextResponse.json(
      { error: 'Este plan no se encuentra habilitado comercialmente todavía.' },
      { status: 400 }
    );
  }

  let finalAmountCents = plan.priceCents;
  let couponId: string | null = null;
  let appliedCouponCode: string | null = null;

  if (parsed.data.couponCode) {
    const coupon = await prisma.coupon.findUnique({
      where: { code: parsed.data.couponCode.toUpperCase() },
    });
    const now = new Date();
    if (
      !coupon ||
      !coupon.isActive ||
      (coupon.validFrom && coupon.validFrom > now) ||
      (coupon.validUntil && coupon.validUntil < now) ||
      (coupon.maxRedemptions !== null && coupon.redemptionsCount >= coupon.maxRedemptions)
    ) {
      return NextResponse.json(
        { error: 'El cupón ingresado no es válido, está agotado o expiró.' },
        { status: 400 }
      );
    }
    const hasPriorSubscription = coupon.firstSubscriptionOnly
      ? await hasUserPriorSubscription(user.id)
      : false;
    const scopeCheck = isCouponApplicableToTarget(
      {
        scope: coupon.scope,
        applicableCourseId: coupon.applicableCourseId,
        firstSubscriptionOnly: coupon.firstSubscriptionOnly,
      },
      { kind: 'SUBSCRIPTION', billingInterval: plan.billingInterval, hasPriorSubscription }
    );
    if (!scopeCheck.valid) {
      return NextResponse.json(
        { error: scopeCheck.reason || 'El cupón ingresado no aplica a este plan.' },
        { status: 400 }
      );
    }
    finalAmountCents = calculateDiscountedAmount({
      baseAmountCents: plan.priceCents,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
    });
    couponId = coupon.id;
    appliedCouponCode = coupon.code;
  }

  // 100% discount coupon activates subscription directly without going through Mercado Pago
  if (finalAmountCents === 0 && couponId) {
    const now = new Date();
    const periodEnd = new Date(
      now.getTime() + getBillingIntervalDays(plan.billingInterval) * 24 * 60 * 60 * 1000
    );
    const externalReference = `sub_promo_${plan.id}_${user.id}_${crypto.randomUUID()}`;

    await prisma.$transaction([
      prisma.subscription.create({
        data: {
          userId: user.id,
          planId: plan.id,
          mpExternalReference: externalReference,
          status: 'AUTHORIZED',
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          history: [
            {
              at: now.toISOString(),
              to: 'AUTHORIZED',
              reason: 'coupon_100_percent',
              couponId,
              couponCode: appliedCouponCode,
            },
          ] as Prisma.InputJsonValue,
        },
      }),
      prisma.coupon.update({
        where: { id: couponId },
        data: { redemptionsCount: { increment: 1 } },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      freeActivated: true,
      redirectUrl: '/dashboard',
    });
  }

  if (!isMercadoPagoConfigured()) {
    return NextResponse.json(
      { error: 'Configuración de Mercado Pago pendiente.' },
      { status: 503 }
    );
  }

  let subscriptionId: string | null = null;

  try {
    const externalReference = `sub_${plan.id}_${user.id}_${crypto.randomUUID()}`;
    const subscription = await prisma.subscription.create({
      data: {
        userId: user.id,
        planId: plan.id,
        mpExternalReference: externalReference,
        status: 'PENDING',
        history: [
          {
            at: new Date().toISOString(),
            to: 'PENDING',
            reason: 'user_checkout',
            ...(couponId ? { couponId, couponCode: appliedCouponCode } : {}),
          },
        ] as Prisma.InputJsonValue,
      },
    });
    subscriptionId = subscription.id;

    const reason = appliedCouponCode
      ? `Emanuel.P — ${plan.name} (Cupón ${appliedCouponCode})`
      : `Emanuel.P — ${plan.name}`;

    const mp = await createMercadoPagoSubscription({
      externalReference,
      reason,
      amountCents: finalAmountCents,
      currency: plan.currency,
      billingInterval: plan.billingInterval,
      payerEmail: user.email,
    });

    await prisma.subscription.update({
      where: { id: subscription.id },
      data: { mpPreapprovalId: mp.id },
    });

    return NextResponse.json({
      ok: true,
      externalReference,
      initPoint: mp.initPoint,
    });
  } catch (err) {
    if (subscriptionId) {
      await prisma.subscription.delete({ where: { id: subscriptionId } }).catch(() => {});
    }
    console.error('[api/payments/subscriptions]', err);
    const mapped = formatMpSubscriptionError(err);
    if (mapped) {
      return NextResponse.json({ error: mapped.message }, { status: mapped.status });
    }
    return NextResponse.json({ error: 'No se pudo iniciar la suscripción.' }, { status: 500 });
  }
}
