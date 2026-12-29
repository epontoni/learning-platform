import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import {
  parseAllCoursesFromFilesystem,
  chunkTextForRag,
  type ParsedCatalogResult,
} from './markdown-parser';

export type ConflictStrategy = 'skip' | 'overwrite';

export interface SyncReport {
  status: 'SUCCESS' | 'PARTIAL' | 'CONFLICT' | 'FAILED';
  coursesProcessed: number;
  unitsProcessed: number;
  lessonsProcessed: number;
  mathResourcesSynced: number;
  exercisesSynced: number;
  chunksSynced: number;
  conflictsSkipped: number;
  conflicts: Array<{ entity: string; path: string; reason: string }>;
  errors: Array<{ path: string; message: string }>;
}

export async function syncMarkdownToDatabase(options?: {
  source?: string;
  contentRoot?: string;
  conflictStrategy?: ConflictStrategy;
  courseSlugFilter?: string;
}): Promise<SyncReport> {
  const source = options?.source || 'filesystem';
  const conflictStrategy = options?.conflictStrategy || 'skip';

  let parsed: ParsedCatalogResult;
  try {
    parsed = await parseAllCoursesFromFilesystem(options?.contentRoot);
  } catch (err) {
    return {
      status: 'FAILED',
      coursesProcessed: 0,
      unitsProcessed: 0,
      lessonsProcessed: 0,
      mathResourcesSynced: 0,
      exercisesSynced: 0,
      chunksSynced: 0,
      conflictsSkipped: 0,
      conflicts: [],
      errors: [{ path: 'content/cursos', message: err instanceof Error ? err.message : String(err) }],
    };
  }

  const report: SyncReport = {
    status: 'SUCCESS',
    coursesProcessed: 0,
    unitsProcessed: 0,
    lessonsProcessed: 0,
    mathResourcesSynced: 0,
    exercisesSynced: 0,
    chunksSynced: 0,
    conflictsSkipped: 0,
    conflicts: [],
    errors: [...parsed.errors],
  };

  const targetCourses = options?.courseSlugFilter
    ? parsed.courses.filter((c) => c.slug === options.courseSlugFilter)
    : parsed.courses;

  for (const parsedCourse of targetCourses) {
    try {
      const existingCourse = await prisma.course.findUnique({
        where: { slug: parsedCourse.slug },
      });

      let courseId: string;
      if (existingCourse) {
        if (
          existingCourse.adminModified &&
          existingCourse.sourceHash !== parsedCourse.sourceHash &&
          conflictStrategy === 'skip'
        ) {
          report.conflictsSkipped += 1;
          report.conflicts.push({
            entity: `course:${parsedCourse.slug}`,
            path: parsedCourse.sourcePath,
            reason: 'El curso fue modificado desde el panel administrativo.',
          });
          courseId = existingCourse.id;
        } else {
          const updated = await prisma.course.update({
            where: { id: existingCourse.id },
            data: {
              title: parsedCourse.title,
              description: parsedCourse.description,
              category: parsedCourse.category,
              difficulty: parsedCourse.difficulty,
              estimatedDurationMinutes: parsedCourse.estimatedDurationMinutes,
              sourcePath: parsedCourse.sourcePath,
              sourceHash: parsedCourse.sourceHash,
              lastSyncedAt: new Date(),
              ...(conflictStrategy === 'overwrite' ? { adminModified: false } : {}),
            },
          });
          courseId = updated.id;
        }
      } else {
        const created = await prisma.course.create({
          data: {
            slug: parsedCourse.slug,
            title: parsedCourse.title,
            description: parsedCourse.description,
            category: parsedCourse.category,
            difficulty: parsedCourse.difficulty,
            learningObjectives: parsedCourse.learningObjectives as Prisma.InputJsonValue,
            prerequisites: parsedCourse.prerequisites as Prisma.InputJsonValue,
            estimatedDurationMinutes: parsedCourse.estimatedDurationMinutes,
            status: parsedCourse.active ? 'PUBLISHED' : 'DRAFT',
            accessMode: 'FREE',
            priceCents: 0,
            currency: 'ARS',
            sourcePath: parsedCourse.sourcePath,
            sourceHash: parsedCourse.sourceHash,
            lastSyncedAt: new Date(),
          },
        });
        courseId = created.id;
      }

      // Ensure category exists in Category table and link CourseCategory
      const catName = (parsedCourse.category || 'General').trim();
      const catSlug = catName
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80);
      if (catSlug) {
        const catRecord = await prisma.category.upsert({
          where: { slug: catSlug },
          update: {},
          create: { name: catName, slug: catSlug },
          select: { id: true },
        });
        await prisma.courseCategory.upsert({
          where: { courseId_categoryId: { courseId, categoryId: catRecord.id } },
          update: {},
          create: { courseId, categoryId: catRecord.id },
        });
      }

      report.coursesProcessed += 1;

      for (const parsedUnit of parsedCourse.units) {
        const existingUnit = await prisma.unit.findUnique({
          where: { courseId_slug: { courseId, slug: parsedUnit.slug } },
        });

        let unitId: string;
        if (existingUnit) {
          if (
            existingUnit.adminModified &&
            existingUnit.sourceHash !== parsedUnit.sourceHash &&
            conflictStrategy === 'skip'
          ) {
            report.conflictsSkipped += 1;
            report.conflicts.push({
              entity: `unit:${parsedCourse.slug}/${parsedUnit.slug}`,
              path: parsedUnit.sourcePath,
              reason: 'La unidad fue modificada desde el panel administrativo.',
            });
            unitId = existingUnit.id;
          } else {
            const updatedUnit = await prisma.unit.update({
              where: { id: existingUnit.id },
              data: {
                title: parsedUnit.title,
                description: parsedUnit.description,
                order: parsedUnit.order,
                sourcePath: parsedUnit.sourcePath,
                sourceHash: parsedUnit.sourceHash,
                lastSyncedAt: new Date(),
                ...(conflictStrategy === 'overwrite' ? { adminModified: false } : {}),
              },
            });
            unitId = updatedUnit.id;
          }
        } else {
          const createdUnit = await prisma.unit.create({
            data: {
              courseId,
              slug: parsedUnit.slug,
              title: parsedUnit.title,
              description: parsedUnit.description,
              order: parsedUnit.order,
              sourcePath: parsedUnit.sourcePath,
              sourceHash: parsedUnit.sourceHash,
              lastSyncedAt: new Date(),
            },
          });
          unitId = createdUnit.id;
        }

        report.unitsProcessed += 1;

        for (const parsedLesson of parsedUnit.lessons) {
          const existingLesson = await prisma.lesson.findUnique({
            where: { unitId_slug: { unitId, slug: parsedLesson.slug } },
          });

          let lessonId: string;
          let shouldUpdateChildren = true;

          if (existingLesson) {
            if (existingLesson.sourceHash === parsedLesson.sourceHash) {
              lessonId = existingLesson.id;
              shouldUpdateChildren = false;
            } else if (existingLesson.adminModified && conflictStrategy === 'skip') {
              report.conflictsSkipped += 1;
              report.conflicts.push({
                entity: `lesson:${parsedCourse.slug}/${parsedUnit.slug}/${parsedLesson.slug}`,
                path: parsedLesson.sourcePath,
                reason: 'La lección fue editada administrativamente. Usá resolución explícita para sobrescribir.',
              });
              lessonId = existingLesson.id;
              shouldUpdateChildren = false;
            } else {
              const updatedLesson = await prisma.lesson.update({
                where: { id: existingLesson.id },
                data: {
                  title: parsedLesson.title,
                  rawContent: parsedLesson.rawContent,
                  structuredBlocks: parsedLesson.structuredBlocks as unknown as Prisma.InputJsonValue,
                  resources: parsedLesson.resources as unknown as Prisma.InputJsonValue,
                  order: parsedLesson.order,
                  estimatedDurationMinutes: parsedLesson.estimatedDurationMinutes,
                  sourcePath: parsedLesson.sourcePath,
                  sourceHash: parsedLesson.sourceHash,
                  lastSyncedAt: new Date(),
                  ...(conflictStrategy === 'overwrite' ? { adminModified: false } : {}),
                },
              });
              lessonId = updatedLesson.id;
            }
          } else {
            const createdLesson = await prisma.lesson.create({
              data: {
                unitId,
                slug: parsedLesson.slug,
                title: parsedLesson.title,
                rawContent: parsedLesson.rawContent,
                structuredBlocks: parsedLesson.structuredBlocks as unknown as Prisma.InputJsonValue,
                resources: parsedLesson.resources as unknown as Prisma.InputJsonValue,
                order: parsedLesson.order,
                status: 'PUBLISHED',
                estimatedDurationMinutes: parsedLesson.estimatedDurationMinutes,
                sourcePath: parsedLesson.sourcePath,
                sourceHash: parsedLesson.sourceHash,
                lastSyncedAt: new Date(),
              },
            });
            lessonId = createdLesson.id;
          }

          report.lessonsProcessed += 1;

          if (shouldUpdateChildren) {
            await prisma.mathResource.deleteMany({ where: { lessonId } });
            for (const mr of parsedLesson.mathResources) {
              await prisma.mathResource.create({
                data: {
                  courseId,
                  unitId,
                  lessonId,
                  kind: mr.kind,
                  title: mr.title,
                  latexContent: mr.latexContent,
                  plainText: mr.plainText,
                  referenceCitation: mr.referenceCitation,
                  order: mr.order,
                  sourceHash: mr.sourceHash,
                },
              });
              report.mathResourcesSynced += 1;
            }

            for (const ex of parsedLesson.exercises) {
              await prisma.exercise.upsert({
                where: { externalKey: ex.externalKey },
                update: {
                  prompt: ex.prompt,
                  type: ex.type,
                  difficulty: ex.difficulty,
                  parameters: ex.parameters as Prisma.InputJsonValue,
                  expectedAnswer: ex.expectedAnswer as Prisma.InputJsonValue,
                  rubric: ex.rubric as Prisma.InputJsonValue,
                  feedback: ex.feedback,
                  order: ex.order,
                },
                create: {
                  courseId,
                  unitId,
                  lessonId,
                  externalKey: ex.externalKey,
                  prompt: ex.prompt,
                  type: ex.type,
                  difficulty: ex.difficulty,
                  parameters: ex.parameters as Prisma.InputJsonValue,
                  expectedAnswer: ex.expectedAnswer as Prisma.InputJsonValue,
                  rubric: ex.rubric as Prisma.InputJsonValue,
                  feedback: ex.feedback,
                  order: ex.order,
                },
              });
              report.exercisesSynced += 1;
            }

            const chunks = chunkTextForRag(
              `${parsedCourse.title} — ${parsedUnit.title} — ${parsedLesson.title}`,
              parsedLesson.bodyContent
            );
            const lessonUrl = `/cursos/${parsedCourse.slug}/${parsedUnit.slug}/${parsedLesson.slug}`;

            await prisma.knowledgeChunk.deleteMany({ where: { lessonId } });
            for (const chunk of chunks) {
              await prisma.knowledgeChunk.upsert({
                where: { contentHash: chunk.contentHash },
                update: {
                  courseId,
                  lessonId,
                  sourceLabel: chunk.sourceLabel,
                  sourceUrl: lessonUrl,
                  content: chunk.content,
                  tokenCount: chunk.tokenCount,
                },
                create: {
                  courseId,
                  lessonId,
                  sourceLabel: chunk.sourceLabel,
                  sourceUrl: lessonUrl,
                  content: chunk.content,
                  tokenCount: chunk.tokenCount,
                  contentHash: chunk.contentHash,
                  embedding: [],
                },
              });
              report.chunksSynced += 1;
            }
          }
        }
      }
    } catch (err) {
      report.errors.push({
        path: parsedCourse.sourcePath,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  if (report.errors.length > 0 && report.coursesProcessed === 0) {
    report.status = 'FAILED';
  } else if (report.errors.length > 0) {
    report.status = 'PARTIAL';
  } else if (report.conflictsSkipped > 0) {
    report.status = 'CONFLICT';
  }

  await prisma.contentSyncLog.create({
    data: {
      source,
      status: report.status,
      coursesProcessed: report.coursesProcessed,
      unitsProcessed: report.unitsProcessed,
      lessonsProcessed: report.lessonsProcessed,
      conflictsSkipped: report.conflictsSkipped,
      errors: report.errors as Prisma.InputJsonValue,
      summary: `Cursos: ${report.coursesProcessed}, Unidades: ${report.unitsProcessed}, Lecciones: ${report.lessonsProcessed}, Conflictos omitidos: ${report.conflictsSkipped}, Errores: ${report.errors.length}`,
    },
  });

  return report;
}
