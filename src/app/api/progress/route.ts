import type { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { getCurrentUser } from '@/lib/auth/session';
import { verifySameOrigin } from '@/lib/security/csrf';
import { ensureCourseCertificateIfCompleted } from '@/lib/learning/certificates';

const progressSchema = z.object({
  courseSlug: z.string().min(1),
  unitSlug: z.string().min(1),
  lessonSlug: z.string().min(1),
  isCompleted: z.boolean().optional(),
  progressPercent: z.number().min(0).max(100).optional(),
  studyTimeDeltaSeconds: z.number().min(0).max(3600).optional(),
  lastPosition: z.record(z.string(), z.unknown()).optional(),
  feedbackRating: z.enum(['like', 'dislike']).nullable().optional(),
});

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || !isDatabaseConfigured()) {
    return NextResponse.json({ progress: {} });
  }

  const { searchParams } = new URL(req.url);
  const courseSlug = searchParams.get('courseSlug');

  const records = await prisma.lessonProgress.findMany({
    where: {
      userId: user.id,
      ...(courseSlug
        ? { lesson: { unit: { course: { slug: courseSlug } } } }
        : {}),
    },
    include: {
      lesson: {
        select: {
          slug: true,
          unit: { select: { slug: true, course: { select: { slug: true } } } },
        },
      },
    },
  });

  const progressMap: Record<
    string,
    {
      isCompleted: boolean;
      progressPercent: number;
      studyTimeSeconds: number;
      feedbackRating: string | null;
      lastAccessed: string;
    }
  > = {};

  for (const r of records) {
    const key = `${r.lesson.unit.course.slug}/${r.lesson.unit.slug}/${r.lesson.slug}`;
    progressMap[key] = {
      isCompleted: r.isCompleted,
      progressPercent: r.progressPercent,
      studyTimeSeconds: r.studyTimeSeconds,
      feedbackRating: r.feedbackRating,
      lastAccessed: r.lastActivityAt.toISOString(),
    };
  }

  return NextResponse.json({ progress: progressMap });
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, persisted: false }, { status: 200 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: false, persisted: false }, { status: 200 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = progressSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos inválidos.' }, { status: 400 });
  }

  const data = parsed.data;
  const lesson = await prisma.lesson.findFirst({
    where: {
      slug: data.lessonSlug,
      unit: {
        slug: data.unitSlug,
        course: { slug: data.courseSlug },
      },
    },
    include: { unit: true },
  });

  if (!lesson) {
    return NextResponse.json({ ok: false, persisted: false, reason: 'lesson_not_in_db' });
  }

  await prisma.lessonProgress.upsert({
    where: { userId_lessonId: { userId: user.id, lessonId: lesson.id } },
    update: {
      ...(typeof data.isCompleted === 'boolean' ? { isCompleted: data.isCompleted } : {}),
      ...(typeof data.progressPercent === 'number'
        ? { progressPercent: Math.round(data.progressPercent) }
        : {}),
      ...(typeof data.studyTimeDeltaSeconds === 'number' && data.studyTimeDeltaSeconds > 0
        ? { studyTimeSeconds: { increment: Math.round(data.studyTimeDeltaSeconds) } }
        : {}),
      ...(data.lastPosition ? { lastPosition: data.lastPosition as Prisma.InputJsonValue } : {}),
      ...(data.feedbackRating !== undefined ? { feedbackRating: data.feedbackRating } : {}),
      lastActivityAt: new Date(),
    },
    create: {
      userId: user.id,
      lessonId: lesson.id,
      isCompleted: Boolean(data.isCompleted),
      progressPercent: data.isCompleted ? 100 : Math.round(data.progressPercent ?? 0),
      studyTimeSeconds: Math.round(data.studyTimeDeltaSeconds ?? 0),
      lastPosition: (data.lastPosition ?? {}) as Prisma.InputJsonValue,
      feedbackRating: data.feedbackRating ?? null,
      lastActivityAt: new Date(),
    },
  });

  // Ensure free enrollment tracking when authenticated student interacts with a free course
  const course = await prisma.course.findUnique({
    where: { id: lesson.unit.courseId },
    select: { id: true, accessMode: true },
  });
  if (course && course.accessMode === 'FREE') {
    await prisma.enrollment.upsert({
      where: { userId_courseId: { userId: user.id, courseId: course.id } },
      update: {},
      create: { userId: user.id, courseId: course.id, accessType: 'FREE', status: 'ACTIVE' },
    });
  }

  let certificateCode: string | null = null;
  if (data.isCompleted === true) {
    const issued = await ensureCourseCertificateIfCompleted(user.id, lesson.unit.courseId).catch(
      () => null
    );
    certificateCode = issued?.code ?? null;
  }

  return NextResponse.json({ ok: true, persisted: true, certificateCode });
}
