import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireRole, AuthError } from '@/lib/auth/permissions';
import { verifySameOrigin } from '@/lib/security/csrf';
import { logAuditEvent } from '@/lib/security/audit';
import { COUPON_SCOPES } from '@/lib/payments/billing-intervals';

const couponScopeEnum = z.enum(COUPON_SCOPES);

const couponCreateSchema = z.object({
  code: z.string().trim().min(3, 'El código debe tener al menos 3 caracteres.').max(40),
  description: z.string().trim().max(200).optional().default(''),
  scope: couponScopeEnum.optional().default('ALL'),
  firstSubscriptionOnly: z.boolean().optional().default(false),
  applicableCourseId: z.string().trim().min(1).nullable().optional(),
  discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
  discountValue: z.number().int().min(1, 'El descuento debe ser mayor a 0.'),
  maxRedemptions: z.number().int().min(1, 'El límite de usos debe ser al menos 1.').nullable().optional(),
  validFrom: z.string().trim().nullable().optional(),
  validUntil: z.string().trim().nullable().optional(),
});

const couponUpdateSchema = z.object({
  id: z.string().min(1),
  code: z.string().trim().min(3, 'El código debe tener al menos 3 caracteres.').max(40).optional(),
  description: z.string().trim().max(200).optional(),
  scope: couponScopeEnum.optional(),
  firstSubscriptionOnly: z.boolean().optional(),
  applicableCourseId: z.string().trim().min(1).nullable().optional(),
  discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']).optional(),
  discountValue: z.number().int().min(1, 'El descuento debe ser mayor a 0.').optional(),
  maxRedemptions: z.number().int().min(1, 'El límite de usos debe ser al menos 1.').nullable().optional(),
  validFrom: z.string().trim().nullable().optional(),
  validUntil: z.string().trim().nullable().optional(),
  isActive: z.boolean().optional(),
});

function parseOptionalCouponDate(
  raw: string | null | undefined
): { ok: true; date: Date | null } | { ok: false } {
  if (raw === undefined || raw === null || raw.trim() === '') {
    return { ok: true, date: null };
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    return { ok: false };
  }
  return { ok: true, date: d };
}

const planPatchSchema = z.object({
  id: z.string().min(1),
  priceCents: z.number().int().min(0),
  dailyAiTokenLimit: z.number().int().min(1000),
  isActive: z.boolean(),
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
    return NextResponse.json({ error: err instanceof Error ? err.message : 'No autorizado.' }, { status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = couponCreateSchema.safeParse(body);
  if (!parsed.success) {
    const firstErr = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
    return NextResponse.json({ error: firstErr || 'Cupón inválido.' }, { status: 400 });
  }

  const normalizedCode = parsed.data.code.toUpperCase();
  if (parsed.data.discountType === 'PERCENTAGE' && parsed.data.discountValue > 100) {
    return NextResponse.json(
      { error: 'El porcentaje de descuento no puede superar el 100%.' },
      { status: 400 }
    );
  }

  const existing = await prisma.coupon.findUnique({
    where: { code: normalizedCode },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: `Ya existe un cupón con el código "${normalizedCode}".` },
      { status: 409 }
    );
  }

  const scope = parsed.data.scope ?? 'ALL';
  const applicableCourseId =
    scope === 'COURSE' ? (parsed.data.applicableCourseId ?? null) : null;
  const firstSubscriptionOnly =
    scope === 'COURSE' ? false : Boolean(parsed.data.firstSubscriptionOnly);
  const validFromRes = parseOptionalCouponDate(parsed.data.validFrom);
  const validUntilRes = parseOptionalCouponDate(parsed.data.validUntil);
  if (!validFromRes.ok || !validUntilRes.ok) {
    return NextResponse.json(
      { error: 'Formato de fecha/hora de vigencia inválido.' },
      { status: 400 }
    );
  }
  if (validFromRes.date && validUntilRes.date && validUntilRes.date <= validFromRes.date) {
    return NextResponse.json(
      { error: 'La fecha de vencimiento debe ser posterior a la fecha de inicio.' },
      { status: 400 }
    );
  }

  const coupon = await prisma.coupon.create({
    data: {
      code: normalizedCode,
      description: parsed.data.description,
      scope,
      firstSubscriptionOnly,
      applicableCourseId,
      discountType: parsed.data.discountType,
      discountValue: parsed.data.discountValue,
      maxRedemptions: parsed.data.maxRedemptions ?? null,
      validFrom: validFromRes.date,
      validUntil: validUntilRes.date,
      isActive: true,
    },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_COUPON_CREATED',
    entityType: 'Coupon',
    entityId: coupon.id,
    metadata: {
      code: coupon.code,
      scope: coupon.scope,
      firstSubscriptionOnly: coupon.firstSubscriptionOnly,
      applicableCourseId: coupon.applicableCourseId,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      maxRedemptions: coupon.maxRedemptions,
      validFrom: coupon.validFrom?.toISOString() ?? null,
      validUntil: coupon.validUntil?.toISOString() ?? null,
    },
  });

  return NextResponse.json({ ok: true, coupon }, { status: 201 });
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
    return NextResponse.json({ error: err instanceof Error ? err.message : 'No autorizado.' }, { status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = planPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Plan inválido.' }, { status: 400 });
  }

  const plan = await prisma.plan.update({
    where: { id: parsed.data.id },
    data: {
      priceCents: parsed.data.priceCents,
      dailyAiTokenLimit: parsed.data.dailyAiTokenLimit,
      isActive: parsed.data.isActive,
    },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_PLAN_UPDATED',
    entityType: 'Plan',
    entityId: plan.id,
    metadata: parsed.data,
  });

  return NextResponse.json({ ok: true, plan });
}

export async function PUT(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }
  let actor;
  try {
    actor = await requireRole(['ADMIN']);
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    return NextResponse.json({ error: err instanceof Error ? err.message : 'No autorizado.' }, { status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = couponUpdateSchema.safeParse(body);
  if (!parsed.success) {
    const firstErr = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
    return NextResponse.json({ error: firstErr || 'Datos de cupón inválidos.' }, { status: 400 });
  }

  const current = await prisma.coupon.findUnique({ where: { id: parsed.data.id } });
  if (!current) {
    return NextResponse.json({ error: 'Cupón no encontrado.' }, { status: 404 });
  }

  const nextType = parsed.data.discountType ?? current.discountType;
  const nextValue = parsed.data.discountValue ?? current.discountValue;
  if (nextType === 'PERCENTAGE' && nextValue > 100) {
    return NextResponse.json(
      { error: 'El porcentaje de descuento no puede superar el 100%.' },
      { status: 400 }
    );
  }

  const nextCode = parsed.data.code ? parsed.data.code.toUpperCase() : undefined;
  if (nextCode && nextCode !== current.code) {
    const dup = await prisma.coupon.findUnique({
      where: { code: nextCode },
      select: { id: true },
    });
    if (dup) {
      return NextResponse.json(
        { error: `Ya existe otro cupón con el código "${nextCode}".` },
        { status: 409 }
      );
    }
  }

  const nextScope = parsed.data.scope ?? current.scope;
  const nextApplicableCourseId =
    nextScope === 'COURSE'
      ? parsed.data.applicableCourseId !== undefined
        ? parsed.data.applicableCourseId
        : current.applicableCourseId
      : null;
  const nextFirstSubscriptionOnly =
    nextScope === 'COURSE'
      ? false
      : parsed.data.firstSubscriptionOnly !== undefined
        ? parsed.data.firstSubscriptionOnly
        : current.firstSubscriptionOnly;
  const validFromRes =
    parsed.data.validFrom !== undefined
      ? parseOptionalCouponDate(parsed.data.validFrom)
      : { ok: true as const, date: current.validFrom };
  const validUntilRes =
    parsed.data.validUntil !== undefined
      ? parseOptionalCouponDate(parsed.data.validUntil)
      : { ok: true as const, date: current.validUntil };
  if (!validFromRes.ok || !validUntilRes.ok) {
    return NextResponse.json(
      { error: 'Formato de fecha/hora de vigencia inválido.' },
      { status: 400 }
    );
  }
  if (validFromRes.date && validUntilRes.date && validUntilRes.date <= validFromRes.date) {
    return NextResponse.json(
      { error: 'La fecha de vencimiento debe ser posterior a la fecha de inicio.' },
      { status: 400 }
    );
  }

  const updated = await prisma.coupon.update({
    where: { id: current.id },
    data: {
      ...(nextCode !== undefined ? { code: nextCode } : {}),
      ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
      scope: nextScope,
      firstSubscriptionOnly: nextFirstSubscriptionOnly,
      applicableCourseId: nextApplicableCourseId,
      ...(parsed.data.discountType !== undefined ? { discountType: parsed.data.discountType } : {}),
      ...(parsed.data.discountValue !== undefined ? { discountValue: parsed.data.discountValue } : {}),
      ...(parsed.data.maxRedemptions !== undefined ? { maxRedemptions: parsed.data.maxRedemptions } : {}),
      ...(parsed.data.validFrom !== undefined ? { validFrom: validFromRes.date } : {}),
      ...(parsed.data.validUntil !== undefined ? { validUntil: validUntilRes.date } : {}),
      ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
    },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_COUPON_UPDATED',
    entityType: 'Coupon',
    entityId: updated.id,
    metadata: {
      code: updated.code,
      scope: updated.scope,
      firstSubscriptionOnly: updated.firstSubscriptionOnly,
      applicableCourseId: updated.applicableCourseId,
      discountType: updated.discountType,
      discountValue: updated.discountValue,
      maxRedemptions: updated.maxRedemptions,
      validFrom: updated.validFrom?.toISOString() ?? null,
      validUntil: updated.validUntil?.toISOString() ?? null,
      isActive: updated.isActive,
    },
  });

  return NextResponse.json({ ok: true, coupon: updated });
}

export async function DELETE(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }
  let actor;
  try {
    actor = await requireRole(['ADMIN']);
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    return NextResponse.json({ error: err instanceof Error ? err.message : 'No autorizado.' }, { status });
  }

  const { searchParams } = new URL(req.url);
  const couponId = searchParams.get('couponId')?.trim();
  if (!couponId) {
    return NextResponse.json({ error: 'Falta couponId.' }, { status: 400 });
  }

  const target = await prisma.coupon.findUnique({
    where: { id: couponId },
    select: { id: true, code: true },
  });
  if (!target) {
    return NextResponse.json({ error: 'Cupón no encontrado.' }, { status: 404 });
  }

  await prisma.coupon.delete({ where: { id: couponId } });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_COUPON_DELETED',
    entityType: 'Coupon',
    entityId: target.id,
    metadata: { code: target.code },
  });

  return NextResponse.json({ ok: true });
}
