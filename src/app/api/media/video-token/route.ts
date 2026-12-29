import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { getCurrentUser } from '@/lib/auth/session';
import { checkCourseAccess } from '@/lib/auth/permissions';
import { createR2PresignedUrl } from '@/lib/media/video-storage';
import { signVideoPlaybackToken } from '@/lib/media/video-token';
import { parseYouTubeIdFromStorageKey } from '@/lib/media/youtube';

const PROTECTED_JSON_HEADERS = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const videoId = searchParams.get('videoId')?.trim();
  const lessonSlug = searchParams.get('lessonSlug')?.trim();

  if (!videoId) {
    return NextResponse.json({ error: 'Falta videoId.' }, { status: 400 });
  }

  const video = await prisma.lessonVideo.findUnique({
    where: { id: videoId },
    include: {
      course: { select: { id: true, slug: true, accessMode: true } },
      lesson: { select: { isFreePreview: true } },
    },
  });

  if (!video) {
    return NextResponse.json({ error: 'Video no encontrado.' }, { status: 404 });
  }

  let lessonIsFreePreview = Boolean(video.lesson?.isFreePreview);
  if (!lessonIsFreePreview && lessonSlug && lessonSlug !== 'preview') {
    const lessonMatch = await prisma.lesson.findFirst({
      where: {
        slug: lessonSlug,
        unit: { courseId: video.course.id },
      },
      select: { isFreePreview: true },
    });
    if (lessonMatch?.isFreePreview) {
      lessonIsFreePreview = true;
    }
  }

  const user = await getCurrentUser();
  const access = await checkCourseAccess(user, video.course.slug, {
    lessonIsFreePreview,
  });

  if (!access.allowed) {
    return NextResponse.json(
      {
        error:
          access.reason === 'AUTH_REQUIRED'
            ? 'Iniciá sesión para reproducir este video.'
            : 'Necesitás adquirir este curso o tener una suscripción activa para ver este video.',
        reason: access.reason,
        courseSlug: video.course.slug,
      },
      {
        status: access.reason === 'AUTH_REQUIRED' ? 401 : 403,
        headers: PROTECTED_JSON_HEADERS,
      }
    );
  }

  const watermarkText = user
    ? `${user.email} · Emanuel.P`
    : 'Emanuel.P · Uso exclusivo en plataforma';

  // Primary mode: YouTube reference (zero video storage cost)
  if (video.storageProvider === 'YOUTUBE') {
    const youtubeId = parseYouTubeIdFromStorageKey(video.storageKey);
    if (!youtubeId) {
      return NextResponse.json(
        { error: 'Referencia de video inválida.' },
        { status: 500, headers: PROTECTED_JSON_HEADERS }
      );
    }

    return NextResponse.json(
      {
        provider: 'YOUTUBE',
        videoId: video.id,
        title: video.title,
        youtubeId,
        watermarkText,
        courseSlug: video.course.slug,
      },
      { headers: PROTECTED_JSON_HEADERS }
    );
  }

  // Legacy compatibility for any previously uploaded non-YouTube video
  const ttlSeconds = 600;
  let streamUrl: string;

  if (video.storageProvider === 'R2') {
    streamUrl = createR2PresignedUrl({
      method: 'GET',
      key: video.storageKey,
      expiresSeconds: ttlSeconds,
      responseContentDisposition: 'inline',
    });
  } else {
    const token = signVideoPlaybackToken({
      videoId: video.id,
      userId: user?.id ?? 'anonymous-preview',
      ttlSeconds,
    });
    streamUrl = `/api/media/stream/${encodeURIComponent(video.id)}?token=${encodeURIComponent(token)}`;
  }

  return NextResponse.json(
    {
      provider: video.storageProvider,
      videoId: video.id,
      title: video.title,
      streamUrl,
      watermarkText,
      expiresInSeconds: ttlSeconds,
      courseSlug: video.course.slug,
    },
    { headers: PROTECTED_JSON_HEADERS }
  );
}
