import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireRole, requireCourseEditAccess, AuthError } from '@/lib/auth/permissions';
import { verifySameOrigin } from '@/lib/security/csrf';
import { logAuditEvent } from '@/lib/security/audit';
import { deleteStoredVideo } from '@/lib/media/video-storage';
import { buildYouTubeStorageKey, extractYouTubeId } from '@/lib/media/youtube';

const linkYouTubeSchema = z.object({
  courseId: z.string().min(1),
  lessonId: z.string().min(1).optional().nullable(),
  title: z.string().trim().min(2, 'Ingresá un título para el video.').max(180),
  youtubeUrl: z.string().trim().min(5, 'Ingresá un enlace de YouTube válido.').max(500),
});

function buildMdxSnippet(videoId: string, title: string): string {
  const safeTitle = title.replace(/"/g, "'").trim();
  return `\n<ProtectedVideo videoId="${videoId}" title="${safeTitle}" />\n`;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const courseId = searchParams.get('courseId')?.trim();
  if (!courseId) {
    return NextResponse.json({ error: 'Falta courseId.' }, { status: 400 });
  }

  try {
    await requireCourseEditAccess(courseId);
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 401;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status }
    );
  }

  const videos = await prisma.lessonVideo.findMany({
    where: { courseId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      title: true,
      lessonId: true,
      storageProvider: true,
      mimeType: true,
      sizeBytes: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ videos });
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

  const parsed = linkYouTubeSchema.safeParse(body);
  if (!parsed.success) {
    const firstErr = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
    return NextResponse.json({ error: firstErr || 'Datos inválidos.' }, { status: 400 });
  }

  const { courseId, lessonId, title, youtubeUrl } = parsed.data;

  try {
    await requireCourseEditAccess(courseId);
  } catch (err) {
    const errStatus = err instanceof AuthError ? err.status : 403;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status: errStatus }
    );
  }

  const youtubeId = extractYouTubeId(youtubeUrl);
  if (!youtubeId) {
    return NextResponse.json(
      {
        error:
          'El enlace no es válido. Pegá una URL de YouTube (watch?v=..., youtu.be/..., embed/... o shorts/...) o el ID de 11 caracteres.',
      },
      { status: 400 }
    );
  }

  const video = await prisma.lessonVideo.create({
    data: {
      courseId,
      lessonId: lessonId ?? null,
      uploadedById: actor.id,
      title,
      storageProvider: 'YOUTUBE',
      storageKey: buildYouTubeStorageKey(youtubeId),
      mimeType: 'video/youtube',
      sizeBytes: 0,
    },
    select: {
      id: true,
      title: true,
      lessonId: true,
      storageProvider: true,
      mimeType: true,
      sizeBytes: true,
      createdAt: true,
    },
  });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_VIDEO_LINKED',
    entityType: 'LessonVideo',
    entityId: video.id,
    metadata: { courseId, provider: 'YOUTUBE' },
  });

  return NextResponse.json(
    {
      ok: true,
      video,
      mdxSnippet: buildMdxSnippet(video.id, video.title),
    },
    { status: 201 }
  );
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
    return NextResponse.json({ error: 'Falta el ID del video.' }, { status: 400 });
  }

  const video = await prisma.lessonVideo.findUnique({ where: { id } });
  if (!video) {
    return NextResponse.json({ error: 'Video no encontrado.' }, { status: 404 });
  }

  try {
    await requireCourseEditAccess(video.courseId);
  } catch (err) {
    const errStatus = err instanceof AuthError ? err.status : 403;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status: errStatus }
    );
  }

  if (video.storageProvider !== 'YOUTUBE') {
    try {
      await deleteStoredVideo(video.storageProvider, video.storageKey);
    } catch (err) {
      console.warn('[api/admin/videos] Could not remove backing blob:', err);
    }
  }

  await prisma.lessonVideo.delete({ where: { id } });

  await logAuditEvent({
    actorId: actor.id,
    action: 'ADMIN_VIDEO_DELETED',
    entityType: 'LessonVideo',
    entityId: id,
    metadata: { courseId: video.courseId, provider: video.storageProvider },
  });

  return NextResponse.json({ ok: true });
}
