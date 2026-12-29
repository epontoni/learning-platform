import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireRole, requireCourseEditAccess, AuthError } from '@/lib/auth/permissions';
import { verifySameOrigin } from '@/lib/security/csrf';
import { logAuditEvent } from '@/lib/security/audit';
import { validateSignatureDataUrl } from '@/lib/learning/certificates';

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

const courseCreateSchema = z.object({
  title: z.string().trim().min(3, 'El título es demasiado corto.').max(200),
  slug: z.string().trim().max(100).optional(),
  description: z.string().trim().min(5, 'Agregá una descripción.').max(2000),
  category: z.string().trim().min(2).max(80).optional(),
  categoryIds: z.array(z.string().min(1)).optional(),
  difficulty: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional().default('INTERMEDIATE'),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional().default('DRAFT'),
  accessMode: z
    .enum(['FREE', 'ONE_TIME', 'SUBSCRIPTION', 'FREE_OR_SUBSCRIPTION'])
    .optional()
    .default('FREE'),
  priceCents: z.number().int().min(0).optional().default(0),
  authorSignatureName: z.string().trim().max(120).nullable().optional(),
  authorSignatureTitle: z.string().trim().max(120).nullable().optional(),
  authorSignatureUrl: z.string().nullable().optional(),
});

const coursePatchSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(2000).optional(),
  category: z.string().trim().min(2).max(80).optional(),
  categoryIds: z.array(z.string().min(1)).min(1).optional(),
  difficulty: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  accessMode: z.enum(['FREE', 'ONE_TIME', 'SUBSCRIPTION', 'FREE_OR_SUBSCRIPTION']).optional(),
  priceCents: z.number().int().min(0).optional(),
  authorSignatureName: z.string().trim().max(120).nullable().optional(),
  authorSignatureTitle: z.string().trim().max(120).nullable().optional(),
  authorSignatureUrl: z.string().nullable().optional(),
});

async function resolveCourseCategories(
  categoryIds?: string[],
  fallbackCategoryName?: string
): Promise<{ ok: true; categories: Array<{ id: string; name: string }> } | { ok: false; error: string }> {
  if (categoryIds && categoryIds.length > 0) {
    const uniqueIds = Array.from(new Set(categoryIds));
    const found = await prisma.category.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true, name: true },
    });
    if (found.length === 0 || found.length !== uniqueIds.length) {
      return { ok: false, error: 'Una o más categorías seleccionadas no existen.' };
    }
    const byId = new Map(found.map((c) => [c.id, c]));
    return {
      ok: true,
      categories: uniqueIds.map((id) => byId.get(id)!),
    };
  }

  if (fallbackCategoryName && fallbackCategoryName.trim().length >= 2) {
    const name = fallbackCategoryName.trim();
    const slug = slugify(name);
    if (!slug) {
      return { ok: false, error: 'Categoría inválida.' };
    }
    const existing = await prisma.category.findFirst({
      where: { OR: [{ slug }, { name: { equals: name, mode: 'insensitive' } }] },
      select: { id: true, name: true },
    });
    if (existing) {
      return { ok: true, categories: [existing] };
    }
    const created = await prisma.category.create({
      data: { name, slug },
      select: { id: true, name: true },
    });
    return { ok: true, categories: [created] };
  }

  return { ok: false, error: 'Seleccioná al menos una categoría para el curso.' };
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  let actor;
  try {
    actor = await requireRole(['ADMIN', 'TEACHER']);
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

  const parsed = courseCreateSchema.safeParse(body);
  if (!parsed.success) {
    const firstErr = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
    return NextResponse.json({ error: firstErr || 'Datos inválidos.' }, { status: 400 });
  }

  const data = parsed.data;
  const slug = slugify(data.slug && data.slug.length > 0 ? data.slug : data.title);
  if (!slug) {
    return NextResponse.json({ error: 'No se pudo generar un slug válido.' }, { status: 400 });
  }

  const existing = await prisma.course.findUnique({ where: { slug }, select: { id: true } });
  if (existing) {
    return NextResponse.json(
      { error: 'Ya existe un curso con ese identificador (slug).' },
      { status: 409 }
    );
  }

  const resolvedCats = await resolveCourseCategories(data.categoryIds, data.category);
  if (!resolvedCats.ok) {
    return NextResponse.json({ error: resolvedCats.error }, { status: 400 });
  }

  const accessMode = data.accessMode;
  const priceCents = accessMode === 'FREE' ? 0 : data.priceCents;

  let authorSigUrl: string | null = null;
  if (data.authorSignatureUrl !== undefined) {
    const sigCheck = validateSignatureDataUrl(data.authorSignatureUrl);
    if (!sigCheck.ok) {
      return NextResponse.json({ error: sigCheck.error }, { status: 400 });
    }
    authorSigUrl = sigCheck.dataUrl;
  }

  const created = await prisma.course.create({
    data: {
      slug,
      title: data.title,
      description: data.description,
      category: resolvedCats.categories[0].name,
      difficulty: data.difficulty,
      status: data.status,
      accessMode,
      priceCents,
      currency: 'ARS',
      authorSignatureName: data.authorSignatureName?.trim() || null,
      authorSignatureTitle: data.authorSignatureTitle?.trim() || null,
      authorSignatureUrl: authorSigUrl,
      adminModified: true,
      authors: {
        create: {
          userId: actor.id,
          role: 'OWNER',
        },
      },
      categories: {
        create: resolvedCats.categories.map((cat) => ({
          categoryId: cat.id,
        })),
      },
    },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_COURSE_CREATED',
    entityType: 'Course',
    entityId: created.id,
    metadata: {
      slug: created.slug,
      title: created.title,
      categories: resolvedCats.categories.map((c) => c.name),
    },
  });

  return NextResponse.json({ ok: true, course: created }, { status: 201 });
}

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  let actor;
  try {
    actor = await requireRole(['ADMIN', 'TEACHER']);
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

  const parsed = coursePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos inválidos.' }, { status: 400 });
  }

  const {
    id,
    title,
    description,
    category,
    categoryIds,
    difficulty,
    status,
    accessMode,
    priceCents,
    authorSignatureName,
    authorSignatureTitle,
    authorSignatureUrl,
  } = parsed.data;

  try {
    await requireCourseEditAccess(id);
  } catch (err) {
    const errStatus = err instanceof AuthError ? err.status : 403;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status: errStatus }
    );
  }

  let validatedAuthorSigUrl: string | null | undefined = undefined;
  if (authorSignatureUrl !== undefined) {
    const sigCheck = validateSignatureDataUrl(authorSignatureUrl);
    if (!sigCheck.ok) {
      return NextResponse.json({ error: sigCheck.error }, { status: 400 });
    }
    validatedAuthorSigUrl = sigCheck.dataUrl;
  }

  let resolvedCats: Array<{ id: string; name: string }> | undefined;
  if (categoryIds !== undefined || category !== undefined) {
    const res = await resolveCourseCategories(categoryIds, category);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    resolvedCats = res.categories;
  }

  const normalizedPriceCents =
    accessMode === 'FREE' ? 0 : priceCents !== undefined ? priceCents : undefined;

  const updated = await prisma.course.update({
    where: { id },
    data: {
      ...(title !== undefined ? { title } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(resolvedCats ? { category: resolvedCats[0].name } : {}),
      ...(difficulty !== undefined ? { difficulty } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(accessMode !== undefined ? { accessMode } : {}),
      ...(normalizedPriceCents !== undefined ? { priceCents: normalizedPriceCents } : {}),
      ...(authorSignatureName !== undefined
        ? { authorSignatureName: authorSignatureName?.trim() || null }
        : {}),
      ...(authorSignatureTitle !== undefined
        ? { authorSignatureTitle: authorSignatureTitle?.trim() || null }
        : {}),
      ...(validatedAuthorSigUrl !== undefined
        ? { authorSignatureUrl: validatedAuthorSigUrl }
        : {}),
      ...(resolvedCats
        ? {
            categories: {
              deleteMany: {},
              create: resolvedCats.map((cat) => ({ categoryId: cat.id })),
            },
          }
        : {}),
      adminModified: true,
    },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_COURSE_UPDATED',
    entityType: 'Course',
    entityId: updated.id,
    metadata: {
      status,
      accessMode,
      priceCents,
      ...(resolvedCats ? { categories: resolvedCats.map((c) => c.name) } : {}),
    },
  });

  return NextResponse.json({ ok: true, course: updated });
}

export async function DELETE(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  let actor;
  try {
    actor = await requireRole(['ADMIN', 'TEACHER']);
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
    return NextResponse.json({ error: 'Falta el ID del curso.' }, { status: 400 });
  }

  try {
    await requireCourseEditAccess(id);
  } catch (err) {
    const errStatus = err instanceof AuthError ? err.status : 403;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status: errStatus }
    );
  }

  const course = await prisma.course.findUnique({ where: { id }, select: { id: true, slug: true, title: true } });
  if (!course) {
    return NextResponse.json({ error: 'Curso no encontrado.' }, { status: 404 });
  }

  await prisma.course.delete({ where: { id } });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_COURSE_DELETED',
    entityType: 'Course',
    entityId: course.id,
    metadata: { slug: course.slug, title: course.title },
  });

  return NextResponse.json({ ok: true });
}
