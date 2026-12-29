import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { requireRole, AuthError } from '@/lib/auth/permissions';
import { verifySameOrigin } from '@/lib/security/csrf';
import { logAuditEvent } from '@/lib/security/audit';
import {
  sanitizeAnnouncementUrl,
  computeAnnouncementStatus,
} from '@/lib/announcements';

const variantSchema = z.enum(['PROMO', 'ACCENT', 'SUCCESS', 'INFO', 'WARNING']);

const createSchema = z.object({
  message: z.string().trim().min(3, 'El mensaje debe tener al menos 3 caracteres.').max(280),
  badgeText: z.string().trim().max(30).optional().default(''),
  couponCode: z.string().trim().max(40).nullable().optional(),
  ctaLabel: z.string().trim().max(40).nullable().optional(),
  ctaUrl: z.string().trim().max(300).nullable().optional(),
  variant: variantSchema.optional().default('PROMO'),
  isActive: z.boolean().optional().default(true),
  startsAt: z.string().trim().nullable().optional(),
  endsAt: z.string().trim().nullable().optional(),
  priority: z.number().int().min(0).max(100).optional().default(0),
});

const updateSchema = z.object({
  id: z.string().min(1),
  message: z.string().trim().min(3, 'El mensaje debe tener al menos 3 caracteres.').max(280).optional(),
  badgeText: z.string().trim().max(30).optional(),
  couponCode: z.string().trim().max(40).nullable().optional(),
  ctaLabel: z.string().trim().max(40).nullable().optional(),
  ctaUrl: z.string().trim().max(300).nullable().optional(),
  variant: variantSchema.optional(),
  isActive: z.boolean().optional(),
  startsAt: z.string().trim().nullable().optional(),
  endsAt: z.string().trim().nullable().optional(),
  priority: z.number().int().min(0).max(100).optional(),
});

function parseOptionalDate(raw: string | null | undefined): { ok: true; date: Date | null } | { ok: false } {
  if (raw === undefined || raw === null || raw.trim() === '') {
    return { ok: true, date: null };
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    return { ok: false };
  }
  return { ok: true, date: d };
}

export async function GET() {
  try {
    await requireRole(['ADMIN']);
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    return NextResponse.json({ error: err instanceof Error ? err.message : 'No autorizado.' }, { status });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL no configurada.' }, { status: 503 });
  }

  const now = new Date();
  const list = await prisma.siteAnnouncement.findMany({
    orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
    take: 50,
  });

  return NextResponse.json({
    announcements: list.map((a) => ({
      ...a,
      computedStatus: computeAnnouncementStatus(a, now),
    })),
  });
}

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

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL no configurada.' }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Datos de anuncio inválidos.' },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const rawUrl = data.ctaUrl?.trim() || '';
  const safeUrl = rawUrl ? sanitizeAnnouncementUrl(rawUrl) : null;
  if (rawUrl && !safeUrl) {
    return NextResponse.json(
      { error: 'La URL del enlace debe comenzar con /, https:// o http://.' },
      { status: 400 }
    );
  }

  const startRes = parseOptionalDate(data.startsAt);
  const endRes = parseOptionalDate(data.endsAt);
  if (!startRes.ok || !endRes.ok) {
    return NextResponse.json({ error: 'Formato de fecha/hora inválido.' }, { status: 400 });
  }
  if (startRes.date && endRes.date && endRes.date <= startRes.date) {
    return NextResponse.json(
      { error: 'La fecha de finalización debe ser posterior a la fecha de inicio.' },
      { status: 400 }
    );
  }

  const created = await prisma.siteAnnouncement.create({
    data: {
      message: data.message,
      badgeText: data.badgeText,
      couponCode: data.couponCode?.trim() ? data.couponCode.trim().toUpperCase() : null,
      ctaLabel: data.ctaLabel?.trim() || null,
      ctaUrl: safeUrl,
      variant: data.variant,
      isActive: data.isActive,
      startsAt: startRes.date,
      endsAt: endRes.date,
      priority: data.priority,
      createdById: actor.id,
    },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_ANNOUNCEMENT_CREATED',
    entityType: 'SiteAnnouncement',
    entityId: created.id,
    metadata: {
      message: created.message,
      couponCode: created.couponCode,
      variant: created.variant,
      isActive: created.isActive,
      startsAt: created.startsAt?.toISOString() ?? null,
      endsAt: created.endsAt?.toISOString() ?? null,
    },
  });

  return NextResponse.json(
    { ok: true, announcement: { ...created, computedStatus: computeAnnouncementStatus(created) } },
    { status: 201 }
  );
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

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL no configurada.' }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Datos de anuncio inválidos.' },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const current = await prisma.siteAnnouncement.findUnique({ where: { id: data.id } });
  if (!current) {
    return NextResponse.json({ error: 'Anuncio no encontrado.' }, { status: 404 });
  }

  let nextCtaUrl: string | null | undefined = undefined;
  if (data.ctaUrl !== undefined) {
    const rawUrl = data.ctaUrl?.trim() || '';
    const safeUrl = rawUrl ? sanitizeAnnouncementUrl(rawUrl) : null;
    if (rawUrl && !safeUrl) {
      return NextResponse.json(
        { error: 'La URL del enlace debe comenzar con /, https:// o http://.' },
        { status: 400 }
      );
    }
    nextCtaUrl = safeUrl;
  }

  const startRes = data.startsAt !== undefined ? parseOptionalDate(data.startsAt) : { ok: true as const, date: current.startsAt };
  const endRes = data.endsAt !== undefined ? parseOptionalDate(data.endsAt) : { ok: true as const, date: current.endsAt };
  if (!startRes.ok || !endRes.ok) {
    return NextResponse.json({ error: 'Formato de fecha/hora inválido.' }, { status: 400 });
  }
  if (startRes.date && endRes.date && endRes.date <= startRes.date) {
    return NextResponse.json(
      { error: 'La fecha de finalización debe ser posterior a la fecha de inicio.' },
      { status: 400 }
    );
  }

  const updated = await prisma.siteAnnouncement.update({
    where: { id: current.id },
    data: {
      ...(data.message !== undefined ? { message: data.message } : {}),
      ...(data.badgeText !== undefined ? { badgeText: data.badgeText } : {}),
      ...(data.couponCode !== undefined
        ? { couponCode: data.couponCode?.trim() ? data.couponCode.trim().toUpperCase() : null }
        : {}),
      ...(data.ctaLabel !== undefined ? { ctaLabel: data.ctaLabel?.trim() || null } : {}),
      ...(nextCtaUrl !== undefined ? { ctaUrl: nextCtaUrl } : {}),
      ...(data.variant !== undefined ? { variant: data.variant } : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      ...(data.startsAt !== undefined ? { startsAt: startRes.date } : {}),
      ...(data.endsAt !== undefined ? { endsAt: endRes.date } : {}),
      ...(data.priority !== undefined ? { priority: data.priority } : {}),
    },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_ANNOUNCEMENT_UPDATED',
    entityType: 'SiteAnnouncement',
    entityId: updated.id,
    metadata: {
      message: updated.message,
      isActive: updated.isActive,
      startsAt: updated.startsAt?.toISOString() ?? null,
      endsAt: updated.endsAt?.toISOString() ?? null,
    },
  });

  return NextResponse.json({
    ok: true,
    announcement: { ...updated, computedStatus: computeAnnouncementStatus(updated) },
  });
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

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL no configurada.' }, { status: 503 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id')?.trim();
  if (!id) {
    return NextResponse.json({ error: 'Falta el parámetro id.' }, { status: 400 });
  }

  const target = await prisma.siteAnnouncement.findUnique({ where: { id }, select: { id: true, message: true } });
  if (!target) {
    return NextResponse.json({ error: 'Anuncio no encontrado.' }, { status: 404 });
  }

  await prisma.siteAnnouncement.delete({ where: { id } });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_ANNOUNCEMENT_DELETED',
    entityType: 'SiteAnnouncement',
    entityId: target.id,
    metadata: { message: target.message },
  });

  return NextResponse.json({ ok: true });
}
