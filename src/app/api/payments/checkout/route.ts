import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { getCurrentUser } from '@/lib/auth/session';
import { verifySameOrigin } from '@/lib/security/csrf';
import {
  isMercadoPagoConfigured,
  createCheckoutOrder,
  calculateDiscountedAmount,
  isCouponApplicableToTarget,
} from '@/lib/payments/mercadopago';
import { logAuditEvent } from '@/lib/security/audit';

const checkoutSchema = z.object({
  courseSlug: z.string().min(1),
  couponCode: z.string().trim().max(40).optional(),
  payerIdentification: z
    .object({
      type: z.string().trim().min(2).max(10),
      number: z.string().trim().min(5).max(20),
    })
    .optional(),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Debés iniciar sesión para inscribirte o comprar.' }, { status: 401 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'La base de datos PostgreSQL no está configurada.' },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos inválidos.' }, { status: 400 });
  }

  const { courseSlug, couponCode, payerIdentification } = parsed.data;

  try {
    const course = await prisma.course.findUnique({ where: { slug: courseSlug } });
    if (!course || course.status !== 'PUBLISHED') {
      return NextResponse.json({ error: 'Curso no disponible.' }, { status: 404 });
    }

    // Free course enrollment (ONLY when accessMode is explicitly FREE)
    if (course.accessMode === 'FREE') {
      await prisma.enrollment.upsert({
        where: { userId_courseId: { userId: user.id, courseId: course.id } },
        update: { status: 'ACTIVE', accessType: 'FREE', expiresAt: null },
        create: { userId: user.id, courseId: course.id, status: 'ACTIVE', accessType: 'FREE' },
      });

      return NextResponse.json({
        ok: true,
        freeEnrolled: true,
        redirectUrl: `/cursos/${course.slug}`,
      });
    }

    if (course.priceCents <= 0) {
      const msg =
        course.accessMode === 'SUBSCRIPTION' || course.accessMode === 'FREE_OR_SUBSCRIPTION'
          ? 'Este curso requiere una suscripción activa. Elegí un plan en /planes.'
          : 'Este curso aún no tiene un precio configurado.';
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    let finalAmountCents = course.priceCents;
    let couponId: string | null = null;

    if (couponCode) {
      const coupon = await prisma.coupon.findUnique({
        where: { code: couponCode.toUpperCase() },
      });
      const now = new Date();
      if (
        !coupon ||
        !coupon.isActive ||
        (coupon.validFrom && coupon.validFrom > now) ||
        (coupon.validUntil && coupon.validUntil < now) ||
        (coupon.maxRedemptions !== null && coupon.redemptionsCount >= coupon.maxRedemptions)
      ) {
        return NextResponse.json({ error: 'El cupón ingresado no es válido o expiró.' }, { status: 400 });
      }
      const scopeCheck = isCouponApplicableToTarget(
        {
          scope: coupon.scope,
          applicableCourseId: coupon.applicableCourseId,
          firstSubscriptionOnly: coupon.firstSubscriptionOnly,
        },
        { kind: 'COURSE', courseId: course.id }
      );
      if (!scopeCheck.valid) {
        return NextResponse.json(
          { error: scopeCheck.reason || 'El cupón ingresado no aplica a este curso.' },
          { status: 400 }
        );
      }
      finalAmountCents = calculateDiscountedAmount({
        baseAmountCents: course.priceCents,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
      });
      couponId = coupon.id;
    }

    // 100% discount coupon grants promotional enrollment
    if (finalAmountCents === 0) {
      await prisma.$transaction([
        prisma.enrollment.upsert({
          where: { userId_courseId: { userId: user.id, courseId: course.id } },
          update: { status: 'ACTIVE', accessType: 'PROMOTIONAL', expiresAt: null },
          create: {
            userId: user.id,
            courseId: course.id,
            status: 'ACTIVE',
            accessType: 'PROMOTIONAL',
          },
        }),
        ...(couponId
          ? [
              prisma.coupon.update({
                where: { id: couponId },
                data: { redemptionsCount: { increment: 1 } },
              }),
            ]
          : []),
      ]);
      return NextResponse.json({
        ok: true,
        freeEnrolled: true,
        redirectUrl: `/cursos/${course.slug}`,
      });
    }

    if (!isMercadoPagoConfigured()) {
      return NextResponse.json(
        {
          error:
            'Mercado Pago aún no está configurado en el servidor (falta MERCADOPAGO_ACCESS_TOKEN).',
        },
        { status: 503 }
      );
    }

    const externalReference = `course_${course.id}_${user.id}_${crypto.randomUUID()}`;
    const payment = await prisma.payment.create({
      data: {
        userId: user.id,
        courseId: course.id,
        couponId,
        mpExternalReference: externalReference,
        amountCents: finalAmountCents,
        currency: course.currency || 'ARS',
        status: 'PENDING',
        productType: 'COURSE_ONE_TIME',
      },
    });

    const buyerProfile = await prisma.user.findUnique({
      where: { id: user.id },
      select: { firstName: true, lastName: true },
    });

    const order = await createCheckoutOrder({
      externalReference,
      title: course.title,
      description: course.description,
      amountCents: finalAmountCents,
      currency: course.currency || 'ARS',
      payerEmail: user.email,
      payerFirstName: buyerProfile?.firstName || user.firstName,
      payerLastName: buyerProfile?.lastName || user.lastName,
      payerIdentification,
      courseSlug: course.slug,
    });

    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        mpPreferenceId: order.id,
        auditPayload: {
          apiVersion: 'orders_v1',
          mpOrderId: order.id,
          initialStatus: order.status ?? 'created',
        },
      },
    });

    await logAuditEvent({
      actorId: user.id,
      action: 'PAYMENT_ORDER_CREATED',
      entityType: 'Payment',
      entityId: payment.id,
      metadata: { courseSlug: course.slug, amountCents: finalAmountCents, mpOrderId: order.id },
    });

    return NextResponse.json({
      ok: true,
      externalReference,
      orderId: order.id,
      initPoint: order.checkoutUrl,
    });
  } catch (err) {
    console.error('[api/payments/checkout]', err);
    return NextResponse.json({ error: 'No se pudo iniciar el proceso de pago.' }, { status: 500 });
  }
}
