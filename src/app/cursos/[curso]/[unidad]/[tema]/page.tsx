import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Lock, Unlock } from 'lucide-react';
import { getLessonPayload } from '@/lib/content/service';
import { getCurrentUser } from '@/lib/auth/session';
import { checkCourseAccess } from '@/lib/auth/permissions';
import { MDXContextProvider } from '@/components/MDXContext';
import { MDXWrapper } from '@/components/MDXWrapper';
import { ReadingLayoutClient } from '@/components/ReadingLayoutClient';

interface PageProps {
  params: Promise<{
    curso: string;
    unidad: string;
    tema: string;
  }>;
}

export default async function CourseTopicPage({ params }: PageProps) {
  const { curso, unidad, tema } = await params;

  const payload = await getLessonPayload(curso, unidad, tema);
  if (!payload) {
    notFound();
  }

  const user = await getCurrentUser();
  const access = await checkCourseAccess(user, curso, {
    lessonIsFreePreview: Boolean(payload.lesson.isFreePreview),
  });
  const isPaidCourse = payload.course.accessMode !== 'FREE';
  const showFreePreviewBanner =
    isPaidCourse && access.allowed && access.reason === 'FREE_PREVIEW';

  if (!access.allowed) {
    return (
      <div className="max-w-lg mx-auto px-6 py-20">
        <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-3xl p-8 text-center space-y-5">
          <div className="inline-flex p-3 rounded-2xl bg-[var(--border)] text-[var(--accent)]">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">
            Contenido protegido
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {access.reason === 'AUTH_REQUIRED'
              ? 'Iniciá sesión para acceder a esta lección de pago o suscripción.'
              : 'Necesitás adquirir este curso o contar con una suscripción activa para estudiar esta lección.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {access.reason === 'AUTH_REQUIRED' && (
              <Link
                href={`/login?next=${encodeURIComponent(`/cursos/${curso}/${unidad}/${tema}`)}`}
                className="px-5 py-2.5 rounded-xl bg-[var(--accent)] text-white text-xs font-bold"
              >
                Iniciar sesión
              </Link>
            )}
            <Link
              href={`/cursos/${curso}`}
              className="px-5 py-2.5 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs font-bold"
            >
              Ver detalles y acceso
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <MDXContextProvider
      courseId={payload.course.slug}
      unitId={payload.lesson.unitId}
      topicId={payload.lesson.slug}
      content={payload.lesson.rawContent}
    >
      <ReadingLayoutClient
        course={payload.course}
        currentUnitId={payload.lesson.unitId}
        currentTopicId={payload.lesson.slug}
        currentTopicTitle={payload.lesson.title}
        rawContent={payload.lesson.rawContent}
        resources={payload.lesson.resources}
      >
        {showFreePreviewBanner && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-200">
            <span className="inline-flex items-center gap-2 font-semibold">
              <Unlock className="h-4 w-4 shrink-0" />
              Estás viendo una <strong>clase gratuita de muestra</strong> de este curso pago.
            </span>
            <Link
              href={`/cursos/${curso}`}
              className="font-extrabold underline underline-offset-2 hover:opacity-80"
            >
              Ver acceso al curso completo →
            </Link>
          </div>
        )}
        <MDXWrapper source={payload.lesson.rawContent} />
      </ReadingLayoutClient>
    </MDXContextProvider>
  );
}
