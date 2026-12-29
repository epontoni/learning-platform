import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireCourseEditAccess, AuthError } from '@/lib/auth/permissions';
import { verifySameOrigin } from '@/lib/security/csrf';
import { logAuditEvent } from '@/lib/security/audit';

const addAuthorSchema = z.object({
  email: z.string().trim().email('Ingresá un correo válido.'),
  role: z.enum(['OWNER', 'CO_AUTHOR']).optional().default('CO_AUTHOR'),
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

  const [authors, candidates] = await Promise.all([
    prisma.courseAuthor.findMany({
      where: { courseId },
      orderBy: [{ role: 'desc' }, { createdAt: 'asc' }],
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            role: true,
          },
        },
      },
    }),
    prisma.user.findMany({
      where: {
        role: { in: ['TEACHER', 'ADMIN'] },
        status: 'ACTIVE',
      },
      orderBy: { firstName: 'asc' },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        role: true,
      },
    }),
  ]);

  const existingIds = new Set(authors.map((a) => a.userId));

  return NextResponse.json({
    authors: authors.map((a) => ({
      id: a.id,
      userId: a.userId,
      role: a.role,
      createdAt: a.createdAt,
      name: `${a.user.firstName} ${a.user.lastName}`.trim(),
      email: a.user.email,
      userRole: a.user.role,
    })),
    availableCandidates: candidates
      .filter((c) => !existingIds.has(c.id))
      .map((c) => ({
        id: c.id,
        name: `${c.firstName} ${c.lastName}`.trim(),
        email: c.email,
        role: c.role,
      })),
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

  const parsed = addAuthorSchema.safeParse(body);
  if (!parsed.success) {
    const firstErr = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
    return NextResponse.json({ error: firstErr || 'Datos inválidos.' }, { status: 400 });
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const targetUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, firstName: true, lastName: true, email: true, role: true, status: true },
  });

  if (!targetUser) {
    return NextResponse.json(
      { error: 'No existe un usuario registrado con ese correo electrónico.' },
      { status: 404 }
    );
  }

  if (targetUser.role !== 'TEACHER' && targetUser.role !== 'ADMIN') {
    return NextResponse.json(
      { error: 'Solo los usuarios con rol Docente (TEACHER) o Administrador (ADMIN) pueden ser coautores.' },
      { status: 400 }
    );
  }

  const record = await prisma.courseAuthor.upsert({
    where: { courseId_userId: { courseId, userId: targetUser.id } },
    update: { role: parsed.data.role },
    create: {
      courseId,
      userId: targetUser.id,
      role: parsed.data.role,
    },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_COURSE_AUTHOR_ADDED',
    entityType: 'Course',
    entityId: courseId,
    metadata: { authorUserId: targetUser.id, authorEmail: targetUser.email, role: record.role },
  });

  return NextResponse.json(
    {
      ok: true,
      author: {
        id: record.id,
        userId: targetUser.id,
        role: record.role,
        name: `${targetUser.firstName} ${targetUser.lastName}`.trim(),
        email: targetUser.email,
        userRole: targetUser.role,
      },
    },
    { status: 201 }
  );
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
  const userId = searchParams.get('userId')?.trim();
  if (!userId) {
    return NextResponse.json({ error: 'Falta userId.' }, { status: 400 });
  }

  const existingAuthors = await prisma.courseAuthor.findMany({
    where: { courseId },
    select: { userId: true },
  });

  if (actor.role !== 'ADMIN' && existingAuthors.length <= 1) {
    return NextResponse.json(
      { error: 'No podés eliminar al único autor del curso.' },
      { status: 400 }
    );
  }

  await prisma.courseAuthor.deleteMany({
    where: { courseId, userId },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_COURSE_AUTHOR_REMOVED',
    entityType: 'Course',
    entityId: courseId,
    metadata: { removedUserId: userId },
  });

  return NextResponse.json({ ok: true });
}
