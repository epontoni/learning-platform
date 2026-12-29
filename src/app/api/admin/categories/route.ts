import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireRole, AuthError } from '@/lib/auth/permissions';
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

const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'El nombre de la categoría debe tener al menos 2 caracteres.')
    .max(80, 'El nombre de la categoría es demasiado largo.'),
});

export async function GET() {
  try {
    await requireRole(['ADMIN', 'TEACHER']);
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status }
    );
  }

  const categories = await prisma.category.findMany({
    orderBy: { name: 'asc' },
    include: {
      _count: { select: { courses: true } },
    },
  });

  return NextResponse.json({
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      coursesCount: c._count.courses,
    })),
  });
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

  const parsed = createCategorySchema.safeParse(body);
  if (!parsed.success) {
    const firstErr = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
    return NextResponse.json({ error: firstErr || 'Datos inválidos.' }, { status: 400 });
  }

  const name = parsed.data.name;
  const slug = slugify(name);
  if (!slug) {
    return NextResponse.json(
      { error: 'No se pudo generar un identificador válido para la categoría.' },
      { status: 400 }
    );
  }

  const existing = await prisma.category.findFirst({
    where: {
      OR: [
        { slug },
        { name: { equals: name, mode: 'insensitive' } },
      ],
    },
    include: {
      _count: { select: { courses: true } },
    },
  });

  if (existing) {
    return NextResponse.json(
      {
        ok: true,
        existed: true,
        category: {
          id: existing.id,
          name: existing.name,
          slug: existing.slug,
          coursesCount: existing._count.courses,
        },
      },
      { status: 200 }
    );
  }

  const created = await prisma.category.create({
    data: { name, slug },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_CATEGORY_CREATED',
    entityType: 'Category',
    entityId: created.id,
    metadata: { name: created.name, slug: created.slug },
  });

  return NextResponse.json(
    {
      ok: true,
      existed: false,
      category: {
        id: created.id,
        name: created.name,
        slug: created.slug,
        coursesCount: 0,
      },
    },
    { status: 201 }
  );
}
