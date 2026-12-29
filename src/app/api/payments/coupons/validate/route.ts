import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { getCurrentUser } from '@/lib/auth/session';
import { hasUserPriorSubscription } from '@/lib/payments/access';
import {
  calculateDiscountedAmount,
  isCouponApplicableToTarget,
} from '@/lib/payments/mercadopago';
import type { BillingIntervalValue } from '@/lib/payments/billing-intervals';

const schema = z
  .object({
    courseSlug: z.string().min(1).optional(),
    planSlug: z.string().min(1).optional(),
    code: z.string().trim().min(1).max(40),
  })
  .refine((data) => Boolean(data.courseSlug || data.planSlug), {
    message: 'Indicá un curso o plan para validar el cupón.',
  });

export async function POST(req: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Base de datos no configurada.' }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Código inválido.' }, { status: 400 });
  }

  let baseAmountCents = 0;
  let couponTarget:
    | { kind: 'COURSE'; courseId: string }
    | {
        kind: 'SUBSCRIPTION';
        billingInterval: BillingIntervalValue;
        hasPriorSubscription?: boolean;
      };

  if (parsed.data.planSlug) {
    const plan = await prisma.plan.findUnique({ where: { slug: parsed.data.planSlug } });
    if (!plan || !plan.isActive || plan.priceCents <= 0) {
      return NextResponse.json({ error: 'Plan no disponible.' }, { status: 404 });
    }
    baseAmountCents = plan.priceCents;
    couponTarget = { kind: 'SUBSCRIPTION', billingInterval: plan.billingInterval };
  } else if (parsed.data.courseSlug) {
    const course = await prisma.course.findUnique({ where: { slug: parsed.data.courseSlug } });
    if (!course) {
      return NextResponse.json({ error: 'Curso no encontrado.' }, { status: 404 });
    }
    baseAmountCents = course.priceCents;
    couponTarget = { kind: 'COURSE', courseId: course.id };
  } else {
    return NextResponse.json({ error: 'Indicá un curso o plan para validar el cupón.' }, { status: 400 });
  }

  const coupon = await prisma.coupon.findUnique({
    where: { code: parsed.data.code.toUpperCase() },
  });
  const now = new Date();
  if (!coupon || !coupon.isActive) {
    return NextResponse.json(
      { valid: false, error: 'Cupón inválido o inactivo.' },
      { status: 400 }
    );
  }
  if (coupon.validFrom && coupon.validFrom > now) {
    return NextResponse.json(
      { valid: false, error: 'Este cupón todavía no está vigente.' },
      { status: 400 }
    );
  }
  if (coupon.validUntil && coupon.validUntil < now) {
    return NextResponse.json(
      { valid: false, error: 'Este cupón ya venció.' },
      { status: 400 }
    );
  }
  if (coupon.maxRedemptions !== null && coupon.redemptionsCount >= coupon.maxRedemptions) {
    return NextResponse.json(
      { valid: false, error: 'Este cupón alcanzó el límite máximo de usos.' },
      { status: 400 }
    );
  }

  let resolvedTarget = couponTarget;
  if (coupon.firstSubscriptionOnly && couponTarget.kind === 'SUBSCRIPTION') {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        {
          valid: false,
          error: 'Iniciá sesión para aplicar este cupón exclusivo de primera suscripción.',
        },
        { status: 400 }
      );
    }
    const hasPriorSubscription = await hasUserPriorSubscription(user.id);
    resolvedTarget = { ...couponTarget, hasPriorSubscription };
  }

  const scopeCheck = isCouponApplicableToTarget(
    {
      scope: coupon.scope,
      applicableCourseId: coupon.applicableCourseId,
      firstSubscriptionOnly: coupon.firstSubscriptionOnly,
    },
    resolvedTarget
  );
  if (!scopeCheck.valid) {
    return NextResponse.json(
      { valid: false, error: scopeCheck.reason || 'El cupón no aplica a esta compra.' },
      { status: 400 }
    );
  }

  const finalAmountCents = calculateDiscountedAmount({
    baseAmountCents,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
  });

  return NextResponse.json({
    valid: true,
    code: coupon.code,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    originalAmountCents: baseAmountCents,
    finalAmountCents,
  });
}
