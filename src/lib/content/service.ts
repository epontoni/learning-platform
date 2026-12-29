import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import {
  parseAllCoursesFromFilesystem,
  type ParsedResourceLink,
} from './markdown-parser';

export interface CatalogCourseDTO {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  categories?: string[];
  difficulty: 'Principiante' | 'Intermedio' | 'Avanzado';
  active: boolean;
  entryPoint?: string;
  totalLessons: number;
  priceCents: number;
  currency: string;
  accessMode: 'FREE' | 'ONE_TIME' | 'SUBSCRIPTION' | 'FREE_OR_SUBSCRIPTION';
  estimatedDurationMinutes: number;
  source: 'database' | 'filesystem';
}

export interface CourseDetailDTO extends CatalogCourseDTO {
  learningObjectives: string[];
  prerequisites: string[];
  units: Array<{
    id: string;
    slug: string;
    title: string;
    description: string;
    order: number;
    topics: Array<{
      id: string;
      slug: string;
      title: string;
      duration: string;
      isFreePreview?: boolean;
      resources: ParsedResourceLink[];
    }>;
  }>;
  competencies: Array<{
    id: string;
    code: string;
    title: string;
    description: string;
  }>;
}

export interface LessonPayloadDTO {
  course: {
    id: string;
    slug: string;
    title: string;
    accessMode: string;
    priceCents: number;
    currency: string;
    units: Array<{
      id: string;
      title: string;
      topics: Array<{
        id: string;
        title: string;
        duration?: string;
        isFreePreview?: boolean;
        resources?: ParsedResourceLink[];
      }>;
    }>;
  };
  lesson: {
    id: string;
    slug: string;
    title: string;
    rawContent: string;
    resources: ParsedResourceLink[];
    estimatedDurationMinutes: number;
    isFreePreview?: boolean;
    unitId: string;
    unitDbId?: string;
    courseDbId?: string;
  };
  source: 'database' | 'filesystem';
}

function difficultyLabel(
  value: string
): 'Principiante' | 'Intermedio' | 'Avanzado' {
  if (value === 'BEGINNER') return 'Principiante';
  if (value === 'ADVANCED') return 'Avanzado';
  return 'Intermedio';
}

export async function getCatalogCourses(): Promise<CatalogCourseDTO[]> {
  if (isDatabaseConfigured()) {
    try {
      const dbCourses = await prisma.course.findMany({
        include: {
          categories: {
            include: {
              category: { select: { name: true } },
            },
          },
          units: {
            orderBy: { order: 'asc' },
            include: {
              lessons: {
                where: { status: 'PUBLISHED' },
                orderBy: { order: 'asc' },
                select: { id: true, slug: true },
              },
            },
          },
        },
        orderBy: [{ status: 'asc' }, { title: 'asc' }],
      });

      if (dbCourses.length > 0) {
        return dbCourses.map((c) => {
          const totalLessons = c.units.reduce((acc, u) => acc + u.lessons.length, 0);
          const firstUnit = c.units.find((u) => u.lessons.length > 0);
          const firstLesson = firstUnit?.lessons[0];
          const entryPoint =
            firstUnit && firstLesson
              ? `/cursos/${c.slug}/${firstUnit.slug}/${firstLesson.slug}`
              : undefined;

          return {
            id: c.slug,
            slug: c.slug,
            title: c.title,
            description: c.description,
            category: c.category,
            categories:
              c.categories.length > 0
                ? c.categories.map((cc) => cc.category.name)
                : [c.category],
            difficulty: difficultyLabel(c.difficulty),
            active: c.status === 'PUBLISHED' && Boolean(entryPoint),
            entryPoint,
            totalLessons,
            priceCents: c.priceCents,
            currency: c.currency,
            accessMode: c.accessMode,
            estimatedDurationMinutes: c.estimatedDurationMinutes,
            source: 'database',
          };
        });
      }
    } catch (err) {
      console.warn('[content/service] DB catalog unavailable, using filesystem fallback:', err);
    }
  }

  const parsed = await parseAllCoursesFromFilesystem();
  return parsed.courses.map((c) => {
    const totalLessons = c.units.reduce((acc, u) => acc + u.lessons.length, 0);
    const firstUnit = c.units.find((u) => u.lessons.length > 0);
    const firstLesson = firstUnit?.lessons[0];
    return {
      id: c.slug,
      slug: c.slug,
      title: c.title,
      description: c.description,
      category: c.category,
      categories: [c.category],
      difficulty: difficultyLabel(c.difficulty),
      active: c.active && totalLessons > 0,
      entryPoint:
        c.entryPoint ||
        (firstUnit && firstLesson
          ? `/cursos/${c.slug}/${firstUnit.slug}/${firstLesson.slug}`
          : undefined),
      totalLessons,
      priceCents: 0,
      currency: 'ARS',
      accessMode: 'FREE',
      estimatedDurationMinutes: c.estimatedDurationMinutes,
      source: 'filesystem',
    };
  });
}

export async function getCourseDetail(courseSlug: string): Promise<CourseDetailDTO | null> {
  if (isDatabaseConfigured()) {
    try {
      const c = await prisma.course.findUnique({
        where: { slug: courseSlug },
        include: {
          categories: {
            include: {
              category: { select: { name: true } },
            },
          },
          units: {
            orderBy: { order: 'asc' },
            include: {
              lessons: {
                where: { status: 'PUBLISHED' },
                orderBy: { order: 'asc' },
              },
            },
          },
          competencies: {
            orderBy: { order: 'asc' },
          },
        },
      });

      if (c) {
        const totalLessons = c.units.reduce((acc, u) => acc + u.lessons.length, 0);
        const firstUnit = c.units.find((u) => u.lessons.length > 0);
        const firstLesson = firstUnit?.lessons[0];
        return {
          id: c.slug,
          slug: c.slug,
          title: c.title,
          description: c.description,
          category: c.category,
          categories:
            c.categories.length > 0
              ? c.categories.map((cc) => cc.category.name)
              : [c.category],
          difficulty: difficultyLabel(c.difficulty),
          active: c.status === 'PUBLISHED' && Boolean(firstLesson),
          entryPoint:
            firstUnit && firstLesson
              ? `/cursos/${c.slug}/${firstUnit.slug}/${firstLesson.slug}`
              : undefined,
          totalLessons,
          priceCents: c.priceCents,
          currency: c.currency,
          accessMode: c.accessMode,
          estimatedDurationMinutes: c.estimatedDurationMinutes,
          learningObjectives: Array.isArray(c.learningObjectives)
            ? (c.learningObjectives as string[])
            : [],
          prerequisites: Array.isArray(c.prerequisites)
            ? (c.prerequisites as string[])
            : [],
          units: c.units.map((u) => ({
            id: u.id,
            slug: u.slug,
            title: u.title,
            description: u.description,
            order: u.order,
            topics: u.lessons.map((l) => ({
              id: l.id,
              slug: l.slug,
              title: l.title,
              duration: `${l.estimatedDurationMinutes} min`,
              isFreePreview: l.isFreePreview,
              resources: Array.isArray(l.resources)
                ? (l.resources as unknown as ParsedResourceLink[])
                : [],
            })),
          })),
          competencies: c.competencies.map((comp) => ({
            id: comp.id,
            code: comp.code,
            title: comp.title,
            description: comp.description,
          })),
          source: 'database',
        };
      }
    } catch (err) {
      console.warn('[content/service] DB course detail fallback:', err);
    }
  }

  const parsed = await parseAllCoursesFromFilesystem();
  const c = parsed.courses.find((item) => item.slug === courseSlug);
  if (!c) return null;

  const totalLessons = c.units.reduce((acc, u) => acc + u.lessons.length, 0);
  const firstUnit = c.units.find((u) => u.lessons.length > 0);
  const firstLesson = firstUnit?.lessons[0];

  return {
    id: c.slug,
    slug: c.slug,
    title: c.title,
    description: c.description,
    category: c.category,
    categories: [c.category],
    difficulty: difficultyLabel(c.difficulty),
    active: c.active && totalLessons > 0,
    entryPoint:
      c.entryPoint ||
      (firstUnit && firstLesson
        ? `/cursos/${c.slug}/${firstUnit.slug}/${firstLesson.slug}`
        : undefined),
    totalLessons,
    priceCents: 0,
    currency: 'ARS',
    accessMode: 'FREE',
    estimatedDurationMinutes: c.estimatedDurationMinutes,
    learningObjectives: c.learningObjectives,
    prerequisites: c.prerequisites,
    units: c.units.map((u) => ({
      id: u.slug,
      slug: u.slug,
      title: u.title,
      description: u.description,
      order: u.order,
      topics: u.lessons.map((l) => ({
        id: l.slug,
        slug: l.slug,
        title: l.title,
        duration: `${l.estimatedDurationMinutes} min`,
        resources: l.resources,
      })),
    })),
    competencies: [],
    source: 'filesystem',
  };
}

export async function getLessonPayload(
  courseSlug: string,
  unitSlug: string,
  lessonSlug: string
): Promise<LessonPayloadDTO | null> {
  if (isDatabaseConfigured()) {
    try {
      const c = await prisma.course.findUnique({
        where: { slug: courseSlug },
        include: {
          categories: {
            include: {
              category: { select: { name: true } },
            },
          },
          units: {
            orderBy: { order: 'asc' },
            include: {
              lessons: {
                where: { status: 'PUBLISHED' },
                orderBy: { order: 'asc' },
              },
            },
          },
        },
      });

      if (c) {
        const unit = c.units.find((u) => u.slug === unitSlug);
        const lesson = unit?.lessons.find((l) => l.slug === lessonSlug);
        if (unit && lesson) {
          return {
            course: {
              id: c.slug,
              slug: c.slug,
              title: c.title,
              accessMode: c.accessMode,
              priceCents: c.priceCents,
              currency: c.currency,
              units: c.units.map((u) => ({
                id: u.slug,
                title: u.title,
                topics: u.lessons.map((l) => ({
                  id: l.slug,
                  title: l.title,
                  duration: `${l.estimatedDurationMinutes} min`,
                  isFreePreview: l.isFreePreview,
                  resources: Array.isArray(l.resources)
                    ? (l.resources as unknown as ParsedResourceLink[])
                    : [],
                })),
              })),
            },
            lesson: {
              id: lesson.id,
              slug: lesson.slug,
              title: lesson.title,
              rawContent: lesson.rawContent,
              resources: Array.isArray(lesson.resources)
                ? (lesson.resources as unknown as ParsedResourceLink[])
                : [],
              estimatedDurationMinutes: lesson.estimatedDurationMinutes,
              isFreePreview: lesson.isFreePreview,
              unitId: unit.slug,
              unitDbId: unit.id,
              courseDbId: c.id,
            },
            source: 'database',
          };
        }
      }
    } catch (err) {
      console.warn('[content/service] DB lesson payload fallback:', err);
    }
  }

  const parsed = await parseAllCoursesFromFilesystem();
  const c = parsed.courses.find((item) => item.slug === courseSlug);
  const unit = c?.units.find((u) => u.slug === unitSlug);
  const lesson = unit?.lessons.find((l) => l.slug === lessonSlug);
  if (!c || !unit || !lesson) return null;

  return {
    course: {
      id: c.slug,
      slug: c.slug,
      title: c.title,
      accessMode: 'FREE',
      priceCents: 0,
      currency: 'ARS',
      units: c.units.map((u) => ({
        id: u.slug,
        title: u.title,
        topics: u.lessons.map((l) => ({
          id: l.slug,
          title: l.title,
          duration: `${l.estimatedDurationMinutes} min`,
          resources: l.resources,
        })),
      })),
    },
    lesson: {
      id: `${c.slug}/${unit.slug}/${lesson.slug}`,
      slug: lesson.slug,
      title: lesson.title,
      rawContent: lesson.rawContent,
      resources: lesson.resources,
      estimatedDurationMinutes: lesson.estimatedDurationMinutes,
      unitId: unit.slug,
    },
    source: 'filesystem',
  };
}
