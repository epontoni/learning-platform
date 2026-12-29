import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireRole, requireCourseEditAccess, AuthError } from '@/lib/auth/permissions';
import { verifySameOrigin } from '@/lib/security/csrf';
import { logAuditEvent } from '@/lib/security/audit';

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

const createLessonSchema = z.object({
  unitId: z.string().min(1),
  title: z.string().trim().min(2).max(200),
  slug: z.string().trim().max(100).optional(),
  rawContent: z.string().max(100000).optional().default('# Nueva lección\n\nContenido pendiente.'),
  estimatedDurationMinutes: z.number().int().min(1).max(600).optional().default(15),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional().default('PUBLISHED'),
  isFreePreview: z.boolean().optional().default(false),
});

const patchLessonSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(2).max(200).optional(),
  rawContent: z.string().max(100000).optional(),
  estimatedDurationMinutes: z.number().int().min(1).max(600).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  isFreePreview: z.boolean().optional(),
});

const reorderLessonsSchema = z.object({
  unitId: z.string().min(1),
  orderedLessonIds: z.array(z.string().min(1)).min(1),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }
  try {
    await requireRole(['ADMIN', 'TEACHER']);
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = createLessonSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos de lección inválidos.' }, { status: 400 });
  }

  const { unitId, title, rawContent, estimatedDurationMinutes, status, isFreePreview } =
    parsed.data;

  const unit = await prisma.unit.findUnique({
    where: { id: unitId },
    select: { id: true, courseId: true },
  });
  if (!unit) {
    return NextResponse.json({ error: 'Unidad no encontrada.' }, { status: 404 });
  }

  let actor;
  try {
    actor = await requireCourseEditAccess(unit.courseId);
  } catch (err) {
    const errStatus = err instanceof AuthError ? err.status : 403;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status: errStatus }
    );
  }

  const maxOrder = await prisma.lesson.aggregate({
    where: { unitId },
    _max: { order: true },
  });

  const baseSlug = slugify(parsed.data.slug || title) || `leccion-${Date.now()}`;
  const exists = await prisma.lesson.findUnique({
    where: { unitId_slug: { unitId, slug: baseSlug } },
    select: { id: true },
  });
  const slug = exists ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

  const lesson = await prisma.lesson.create({
    data: {
      unitId,
      slug,
      title,
      rawContent,
      estimatedDurationMinutes,
      status,
      isFreePreview,
      order: (maxOrder._max.order ?? -1) + 1,
      adminModified: true,
    },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_LESSON_CREATED',
    entityType: 'Lesson',
    entityId: lesson.id,
    metadata: { unitId, courseId: unit.courseId, title: lesson.title, isFreePreview },
  });

  return NextResponse.json({ ok: true, lesson }, { status: 201 });
}

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }
  try {
    await requireRole(['ADMIN', 'TEACHER']);
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = patchLessonSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos inválidos.' }, { status: 400 });
  }

  const existing = await prisma.lesson.findUnique({
    where: { id: parsed.data.id },
    select: { id: true, unit: { select: { courseId: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: 'Lección no encontrada.' }, { status: 404 });
  }

  let actor;
  try {
    actor = await requireCourseEditAccess(existing.unit.courseId);
  } catch (err) {
    const errStatus = err instanceof AuthError ? err.status : 403;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status: errStatus }
    );
  }

  const lesson = await prisma.lesson.update({
    where: { id: parsed.data.id },
    data: {
      ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
      ...(parsed.data.rawContent !== undefined ? { rawContent: parsed.data.rawContent } : {}),
      ...(parsed.data.estimatedDurationMinutes !== undefined
        ? { estimatedDurationMinutes: parsed.data.estimatedDurationMinutes }
        : {}),
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
      ...(parsed.data.isFreePreview !== undefined
        ? { isFreePreview: parsed.data.isFreePreview }
        : {}),
      adminModified: true,
    },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_LESSON_UPDATED',
    entityType: 'Lesson',
    entityId: lesson.id,
    metadata: { isFreePreview: lesson.isFreePreview },
  });

  return NextResponse.json({ ok: true, lesson });
}

export async function PUT(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }
  try {
    await requireRole(['ADMIN', 'TEACHER']);
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = reorderLessonsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Orden de lecciones inválido.' }, { status: 400 });
  }

  const unit = await prisma.unit.findUnique({
    where: { id: parsed.data.unitId },
    select: { id: true, courseId: true },
  });
  if (!unit) {
    return NextResponse.json({ error: 'Unidad no encontrada.' }, { status: 404 });
  }

  let actor;
  try {
    actor = await requireCourseEditAccess(unit.courseId);
  } catch (err) {
    const errStatus = err instanceof AuthError ? err.status : 403;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status: errStatus }
    );
  }

  await prisma.$transaction(
    parsed.data.orderedLessonIds.map((lessonId, idx) =>
      prisma.lesson.updateMany({
        where: { id: lessonId, unitId: parsed.data.unitId },
        data: { order: idx, adminModified: true },
      })
    )
  );

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_LESSONS_REORDERED',
    entityType: 'Unit',
    entityId: parsed.data.unitId,
    metadata: { count: parsed.data.orderedLessonIds.length },
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }
  try {
    await requireRole(['ADMIN', 'TEACHER']);
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status }
    );
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id')?.trim();
  if (!id) {
    return NextResponse.json({ error: 'Falta el ID de la lección.' }, { status: 400 });
  }

  const existing = await prisma.lesson.findUnique({
    where: { id },
    select: { id: true, unit: { select: { courseId: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: 'Lección no encontrada.' }, { status: 404 });
  }

  let actor;
  try {
    actor = await requireCourseEditAccess(existing.unit.courseId);
  } catch (err) {
    const errStatus = err instanceof AuthError ? err.status : 403;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status: errStatus }
    );
  }

  await prisma.lesson.delete({ where: { id } });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_LESSON_DELETED',
    entityType: 'Lesson',
    entityId: id,
  });

  return NextResponse.json({ ok: true });
}
