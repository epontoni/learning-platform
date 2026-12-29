import type { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { getCurrentUser } from '@/lib/auth/session';
import { verifySameOrigin } from '@/lib/security/csrf';
import { evaluateExercise } from '@/lib/learning/evaluator';
import { computeUpdatedMastery } from '@/lib/learning/competencies';

const attemptSchema = z.object({
  exerciseId: z.string().min(1).optional(),
  externalKey: z.string().min(1).optional(),
  courseSlug: z.string().optional(),
  unitSlug: z.string().optional(),
  lessonSlug: z.string().optional(),
  submittedAnswer: z.unknown(),
  steps: z.array(z.record(z.string(), z.unknown())).optional().default([]),
  hintsUsed: z.number().int().min(0).max(10).optional().default(0),
  timeSpentSeconds: z.number().int().min(0).max(7200).optional().default(0),
  isCorrectOverride: z.boolean().optional(),
  feedbackOverride: z.string().optional(),
});

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user || !isDatabaseConfigured()) {
    return NextResponse.json({ ok: false, persisted: false });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = attemptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos inválidos.' }, { status: 400 });
  }

  const data = parsed.data;
  const exercise = data.exerciseId
    ? await prisma.exercise.findUnique({ where: { id: data.exerciseId } })
    : data.externalKey
      ? await prisma.exercise.findUnique({ where: { externalKey: data.externalKey } })
      : data.courseSlug && data.unitSlug && data.lessonSlug
        ? await prisma.exercise.findFirst({
            where: {
              lesson: {
                slug: data.lessonSlug,
                unit: { slug: data.unitSlug, course: { slug: data.courseSlug } },
              },
            },
            orderBy: { order: 'asc' },
          })
        : null;

  if (!exercise) {
    return NextResponse.json({ ok: false, persisted: false, reason: 'exercise_not_found' });
  }

  const evaluated =
    typeof data.isCorrectOverride === 'boolean'
      ? {
          isCorrect: data.isCorrectOverride,
          score: data.isCorrectOverride ? 1 : 0,
          identifiedErrors: data.isCorrectOverride ? [] : ['logical_error'],
          feedback: data.feedbackOverride || '',
        }
      : evaluateExercise({
          type: exercise.type,
          submittedAnswer: data.submittedAnswer,
          expectedAnswer: (exercise.expectedAnswer as Record<string, unknown>) || {},
          parameters: (exercise.parameters as Record<string, unknown>) || {},
        });

  // Detect if user received AI hints in the last 30 minutes for this lesson/exercise
  const recentTutorHelp = await prisma.pedagogicalInteractionLog.findFirst({
    where: {
      userId: user.id,
      OR: [{ exerciseId: exercise.id }, { lessonId: exercise.lessonId ?? undefined }],
      hintProvided: { not: null },
      createdAt: { gte: new Date(Date.now() - 30 * 60 * 1000) },
    },
  });

  const solvedIndependently =
    evaluated.isCorrect && data.hintsUsed === 0 && !recentTutorHelp;

  const attempt = await prisma.exerciseAttempt.create({
    data: {
      userId: user.id,
      exerciseId: exercise.id,
      submittedAnswer: (data.submittedAnswer ?? {}) as Prisma.InputJsonValue,
      steps: data.steps as Prisma.InputJsonValue,
      isCorrect: evaluated.isCorrect,
      score: evaluated.score,
      identifiedErrors: evaluated.identifiedErrors as Prisma.InputJsonValue,
      feedback: evaluated.feedback,
      hintsUsed: data.hintsUsed,
      solvedIndependently,
      timeSpentSeconds: data.timeSpentSeconds,
    },
  });

  // Update pedagogical log resolution flag
  if (evaluated.isCorrect && exercise.lessonId) {
    await prisma.pedagogicalInteractionLog.updateMany({
      where: {
        userId: user.id,
        lessonId: exercise.lessonId,
        resolvedWithoutAssistance: null,
      },
      data: {
        resolvedWithoutAssistance: solvedIndependently,
      },
    });
  }

  // Update competency mastery if linked
  if (exercise.competencyId) {
    const existing = await prisma.userCompetency.findUnique({
      where: { userId_competencyId: { userId: user.id, competencyId: exercise.competencyId } },
    });
    const next = computeUpdatedMastery({
      previousMastery: existing?.masteryScore ?? 0,
      previousAttempts: existing?.attemptsCount ?? 0,
      previousIndependent: existing?.independentSuccessCount ?? 0,
      previousAssisted: existing?.assistedSuccessCount ?? 0,
      isCorrect: evaluated.isCorrect,
      hintsUsed: data.hintsUsed,
      solvedIndependently,
    });
    await prisma.userCompetency.upsert({
      where: { userId_competencyId: { userId: user.id, competencyId: exercise.competencyId } },
      update: { ...next, lastEvaluatedAt: new Date() },
      create: {
        userId: user.id,
        competencyId: exercise.competencyId,
        ...next,
        lastEvaluatedAt: new Date(),
      },
    });
  }

  return NextResponse.json({
    ok: true,
    persisted: true,
    attemptId: attempt.id,
    result: evaluated,
    solvedIndependently,
  });
}
