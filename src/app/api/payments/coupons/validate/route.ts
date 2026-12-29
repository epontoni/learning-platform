import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { calculateDiscountedAmount } from '@/lib/payments/mercadopago';

const schema = z.object({
  courseSlug: z.string().min(1),
  code: z.string().trim().min(1).max(40),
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

  const course = await prisma.course.findUnique({ where: { slug: parsed.data.courseSlug } });
  if (!course) return NextResponse.json({ error: 'Curso no encontrado.' }, { status: 404 });

  const coupon = await prisma.coupon.findUnique({
    where: { code: parsed.data.code.toUpperCase() },
  });
  const now = new Date();
  if (
    !coupon ||
    !coupon.isActive ||
    (coupon.validFrom && coupon.validFrom > now) ||
    (coupon.validUntil && coupon.validUntil < now) ||
    (coupon.maxRedemptions !== null && coupon.redemptionsCount >= coupon.maxRedemptions) ||
    (coupon.applicableCourseId && coupon.applicableCourseId !== course.id)
  ) {
    return NextResponse.json({ valid: false, error: 'Cupón inválido o expirado.' }, { status: 400 });
  }

  const finalAmountCents = calculateDiscountedAmount({
    baseAmountCents: course.priceCents,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
  });

  return NextResponse.json({
    valid: true,
    code: coupon.code,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    originalAmountCents: course.priceCents,
    finalAmountCents,
  });
}
