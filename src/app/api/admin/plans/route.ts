import type { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { requireRole, AuthError } from '@/lib/auth/permissions';
import { verifySameOrigin } from '@/lib/security/csrf';
import { logAuditEvent } from '@/lib/security/audit';
import { BILLING_INTERVALS } from '@/lib/payments/billing-intervals';

function slugifyPlan(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

const planCreateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'El nombre del plan debe tener al menos 2 caracteres.')
    .max(100),
  slug: z.string().trim().max(64).optional(),
  description: z.string().trim().max(500).optional().default(''),
  billingInterval: z.enum(BILLING_INTERVALS),
  priceCents: z
    .number()
    .int()
    .min(0, 'El precio no puede ser negativo.')
    .max(100_000_000),
  dailyAiTokenLimit: z
    .number()
    .int()
    .min(1000, 'La cuota diaria debe ser de al menos 1.000 tokens.')
    .max(10_000_000),
  features: z
    .array(z.string().trim().min(1).max(200))
    .max(20)
    .optional()
    .default([]),
  isActive: z.boolean().optional().default(true),
});

const planPatchSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2).max(100).optional(),
  slug: z.string().trim().min(2).max(64).optional(),
  description: z.string().trim().max(500).optional(),
  billingInterval: z.enum(BILLING_INTERVALS).optional(),
  priceCents: z.number().int().min(0).max(100_000_000).optional(),
  dailyAiTokenLimit: z.number().int().min(1000).max(10_000_000).optional(),
  features: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
  isActive: z.boolean().optional(),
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = planCreateSchema.safeParse(body);
  if (!parsed.success) {
    const firstErr = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
    return NextResponse.json({ error: firstErr || 'Datos del plan inválidos.' }, { status: 400 });
  }

  const slug = slugifyPlan(parsed.data.slug?.trim() || parsed.data.name);
  if (slug.length < 2) {
    return NextResponse.json(
      { error: 'El identificador (slug) del plan es inválido.' },
      { status: 400 }
    );
  }

  const existing = await prisma.plan.findUnique({
    where: { slug },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: `Ya existe un plan con el identificador "${slug}".` },
      { status: 409 }
    );
  }

  const plan = await prisma.plan.create({
    data: {
      slug,
      name: parsed.data.name,
      description: parsed.data.description,
      billingInterval: parsed.data.billingInterval,
      priceCents: parsed.data.priceCents,
      currency: 'ARS',
      dailyAiTokenLimit: parsed.data.dailyAiTokenLimit,
      features: parsed.data.features as unknown as Prisma.InputJsonValue,
      isActive: parsed.data.isActive,
    },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_PLAN_CREATED',
    entityType: 'Plan',
    entityId: plan.id,
    metadata: {
      slug: plan.slug,
      name: plan.name,
      billingInterval: plan.billingInterval,
      priceCents: plan.priceCents,
      dailyAiTokenLimit: plan.dailyAiTokenLimit,
      isActive: plan.isActive,
    },
  });

  return NextResponse.json({ ok: true, plan }, { status: 201 });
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

  const parsed = planPatchSchema.safeParse(body);
  if (!parsed.success) {
    const firstErr = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
    return NextResponse.json({ error: firstErr || 'Datos del plan inválidos.' }, { status: 400 });
  }

  const current = await prisma.plan.findUnique({ where: { id: parsed.data.id } });
  if (!current) {
    return NextResponse.json({ error: 'Plan no encontrado.' }, { status: 404 });
  }

  let nextSlug: string | undefined;
  if (parsed.data.slug !== undefined) {
    nextSlug = slugifyPlan(parsed.data.slug);
    if (nextSlug.length < 2) {
      return NextResponse.json(
        { error: 'El identificador (slug) del plan es inválido.' },
        { status: 400 }
      );
    }
    if (nextSlug !== current.slug) {
      const collision = await prisma.plan.findUnique({
        where: { slug: nextSlug },
        select: { id: true },
      });
      if (collision) {
        return NextResponse.json(
          { error: `Ya existe un plan con el identificador "${nextSlug}".` },
          { status: 409 }
        );
      }
    }
  }

  const updated = await prisma.plan.update({
    where: { id: current.id },
    data: {
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(nextSlug !== undefined ? { slug: nextSlug } : {}),
      ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
      ...(parsed.data.billingInterval !== undefined
        ? { billingInterval: parsed.data.billingInterval }
        : {}),
      ...(parsed.data.priceCents !== undefined ? { priceCents: parsed.data.priceCents } : {}),
      ...(parsed.data.dailyAiTokenLimit !== undefined
        ? { dailyAiTokenLimit: parsed.data.dailyAiTokenLimit }
        : {}),
      ...(parsed.data.features !== undefined
        ? { features: parsed.data.features as unknown as Prisma.InputJsonValue }
        : {}),
      ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
    },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_PLAN_UPDATED',
    entityType: 'Plan',
    entityId: updated.id,
    metadata: {
      slug: updated.slug,
      name: updated.name,
      billingInterval: updated.billingInterval,
      priceCents: updated.priceCents,
      dailyAiTokenLimit: updated.dailyAiTokenLimit,
      isActive: updated.isActive,
    },
  });

  return NextResponse.json({ ok: true, plan: updated });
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
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status }
    );
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL no configurada.' }, { status: 503 });
  }

  const id = new URL(req.url).searchParams.get('id')?.trim();
  if (!id) {
    return NextResponse.json({ error: 'Falta el parámetro id del plan.' }, { status: 400 });
  }

  const target = await prisma.plan.findUnique({
    where: { id },
    include: { _count: { select: { subscriptions: true } } },
  });
  if (!target) {
    return NextResponse.json({ error: 'Plan no encontrado.' }, { status: 404 });
  }

  if (target._count.subscriptions > 0) {
    return NextResponse.json(
      {
        error: `No se puede eliminar el plan "${target.name}" porque tiene ${target._count.subscriptions} ${
          target._count.subscriptions === 1 ? 'suscripción asociada' : 'suscripciones asociadas'
        }. Pausalo para dejar de ofrecerlo sin afectar el historial.`,
      },
      { status: 409 }
    );
  }

  await prisma.plan.delete({ where: { id: target.id } });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_PLAN_DELETED',
    entityType: 'Plan',
    entityId: target.id,
    metadata: { slug: target.slug, name: target.name },
  });

  return NextResponse.json({ ok: true });
}
