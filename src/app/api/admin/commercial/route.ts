import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireRole, AuthError } from '@/lib/auth/permissions';
import { verifySameOrigin } from '@/lib/security/csrf';
import { logAuditEvent } from '@/lib/security/audit';

const couponCreateSchema = z.object({
  code: z.string().trim().min(3).max(40),
  description: z.string().max(200).optional().default(''),
  discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
  discountValue: z.number().int().min(1),
  maxRedemptions: z.number().int().min(1).nullable().optional(),
});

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
    return NextResponse.json({ error: 'Cupón inválido.' }, { status: 400 });
  }

  const coupon = await prisma.coupon.create({
    data: {
      code: parsed.data.code.toUpperCase(),
      description: parsed.data.description,
      discountType: parsed.data.discountType,
      discountValue: parsed.data.discountValue,
      maxRedemptions: parsed.data.maxRedemptions ?? null,
      isActive: true,
    },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_COUPON_CREATED',
    entityType: 'Coupon',
    entityId: coupon.id,
    metadata: { code: coupon.code },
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
