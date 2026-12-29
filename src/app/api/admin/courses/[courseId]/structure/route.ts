import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireCourseEditAccess, AuthError } from '@/lib/auth/permissions';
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

const createUnitSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).optional().default(''),
  slug: z.string().trim().max(80).optional(),
});

const patchUnitSchema = z.object({
  unitId: z.string().min(1),
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(1000).optional(),
});

const reorderUnitsSchema = z.object({
  orderedUnitIds: z.array(z.string().min(1)).min(1),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ courseId: string }> }
) {
  const { courseId } = await context.params;
  try {
    await requireCourseEditAccess(courseId);
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status }
    );
  }

  const course = await prisma.course.findUnique({
    where: { id: courseId },
    include: {
      authors: {
        orderBy: [{ role: 'desc' }, { createdAt: 'asc' }],
        include: {
          user: {
            select: { id: true, firstName: true, lastName: true, email: true, role: true },
          },
        },
      },
      units: {
        orderBy: { order: 'asc' },
        include: {
          lessons: {
            orderBy: { order: 'asc' },
            include: {
              progressRecords: {
                select: { isCompleted: true, feedbackRating: true, studyTimeSeconds: true },
              },
            },
          },
        },
      },
    },
  });

  if (!course) {
    return NextResponse.json({ error: 'Curso no encontrado.' }, { status: 404 });
  }

  return NextResponse.json({
    course: {
      id: course.id,
      slug: course.slug,
      title: course.title,
      accessMode: course.accessMode,
      priceCents: course.priceCents,
      authors: course.authors.map((a) => ({
        id: a.id,
        userId: a.userId,
        role: a.role,
        name: `${a.user.firstName} ${a.user.lastName}`.trim(),
        email: a.user.email,
        userRole: a.user.role,
      })),
      units: course.units.map((u) => ({
        id: u.id,
        slug: u.slug,
        title: u.title,
        description: u.description,
        order: u.order,
        lessons: u.lessons.map((l) => {
          const likes = l.progressRecords.filter((p) => p.feedbackRating === 'like').length;
          const dislikes = l.progressRecords.filter((p) => p.feedbackRating === 'dislike').length;
          const completions = l.progressRecords.filter((p) => p.isCompleted).length;
          return {
            id: l.id,
            slug: l.slug,
            title: l.title,
            rawContent: l.rawContent,
            status: l.status,
            isFreePreview: l.isFreePreview,
            order: l.order,
            estimatedDurationMinutes: l.estimatedDurationMinutes,
            adminModified: l.adminModified,
            likes,
            dislikes,
            completions,
          };
        }),
      })),
    },
  });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ courseId: string }> }
) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  const { courseId } = await context.params;
  let actor;
  try {
    actor = await requireCourseEditAccess(courseId);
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

  const parsed = createUnitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos de unidad inválidos.' }, { status: 400 });
  }

  const maxOrder = await prisma.unit.aggregate({
    where: { courseId },
    _max: { order: true },
  });
  const baseSlug = slugify(parsed.data.slug || parsed.data.title) || `unidad-${Date.now()}`;
  const exists = await prisma.unit.findUnique({
    where: { courseId_slug: { courseId, slug: baseSlug } },
    select: { id: true },
  });
  const slug = exists ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

  const unit = await prisma.unit.create({
    data: {
      courseId,
      slug,
      title: parsed.data.title,
      description: parsed.data.description,
      order: (maxOrder._max.order ?? -1) + 1,
      adminModified: true,
    },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_UNIT_CREATED',
    entityType: 'Unit',
    entityId: unit.id,
    metadata: { courseId, title: unit.title },
  });

  return NextResponse.json({ ok: true, unit }, { status: 201 });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ courseId: string }> }
) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }
  const { courseId } = await context.params;
  let actor;
  try {
    actor = await requireCourseEditAccess(courseId);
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

  const parsed = patchUnitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos inválidos.' }, { status: 400 });
  }

  const targetUnit = await prisma.unit.findUnique({
    where: { id: parsed.data.unitId },
    select: { id: true, courseId: true },
  });
  if (!targetUnit || targetUnit.courseId !== courseId) {
    return NextResponse.json({ error: 'Unidad no encontrada en este curso.' }, { status: 404 });
  }

  const unit = await prisma.unit.update({
    where: { id: parsed.data.unitId },
    data: {
      ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
      ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
      adminModified: true,
    },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_UNIT_UPDATED',
    entityType: 'Unit',
    entityId: unit.id,
  });

  return NextResponse.json({ ok: true, unit });
}

export async function PUT(
  req: Request,
  context: { params: Promise<{ courseId: string }> }
) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }
  const { courseId } = await context.params;
  let actor;
  try {
    actor = await requireCourseEditAccess(courseId);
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

  const parsed = reorderUnitsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Orden de unidades inválido.' }, { status: 400 });
  }

  await prisma.$transaction(
    parsed.data.orderedUnitIds.map((unitId, idx) =>
      prisma.unit.updateMany({
        where: { id: unitId, courseId },
        data: { order: idx, adminModified: true },
      })
    )
  );

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_UNITS_REORDERED',
    entityType: 'Course',
    entityId: courseId,
    metadata: { count: parsed.data.orderedUnitIds.length },
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ courseId: string }> }
) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }
  const { courseId } = await context.params;
  let actor;
  try {
    actor = await requireCourseEditAccess(courseId);
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status }
    );
  }

  const { searchParams } = new URL(req.url);
  const unitId = searchParams.get('unitId')?.trim();
  if (!unitId) {
    return NextResponse.json({ error: 'Falta unitId.' }, { status: 400 });
  }

  const targetUnit = await prisma.unit.findUnique({
    where: { id: unitId },
    select: { id: true, courseId: true },
  });
  if (!targetUnit || targetUnit.courseId !== courseId) {
    return NextResponse.json({ error: 'Unidad no encontrada en este curso.' }, { status: 404 });
  }

  await prisma.unit.delete({ where: { id: unitId } });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_UNIT_DELETED',
    entityType: 'Unit',
    entityId: unitId,
  });

  return NextResponse.json({ ok: true });
}
