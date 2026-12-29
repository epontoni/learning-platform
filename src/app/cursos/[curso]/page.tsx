import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCourseDetail } from '@/lib/content/service';
import { getCurrentUser } from '@/lib/auth/session';
import { checkCourseAccess } from '@/lib/auth/permissions';
import { CourseCheckoutButton } from '@/components/CourseCheckoutButton';
import { BookOpen, Clock, Award, CheckCircle2, ChevronRight, Lock, Unlock, Crown } from 'lucide-react';

export default async function CourseOverviewPage({
  params,
}: {
  params: Promise<{ curso: string }>;
}) {
  const { curso } = await params;
  const detail = await getCourseDetail(curso);
  if (!detail) {
    notFound();
  }

  const user = await getCurrentUser();
  const access = await checkCourseAccess(user, detail.slug);
  const alreadyEnrolled =
    access.allowed &&
    (access.reason === 'ENROLLED' || access.reason === 'SUBSCRIPTION' || access.reason === 'STAFF');

  const accessModeLabel =
    detail.accessMode === 'FREE'
      ? 'Acceso gratuito'
      : detail.accessMode === 'ONE_TIME'
        ? 'Compra única · Acceso permanente'
        : detail.priceCents > 0
          ? 'Suscripción o compra única (permanente)'
          : detail.accessMode === 'SUBSCRIPTION'
            ? 'Exclusivo por suscripción'
            : 'Incluido con suscripción';

  const priceLabel =
    detail.accessMode === 'FREE'
      ? 'Gratuito'
      : detail.accessMode === 'SUBSCRIPTION'
        ? detail.priceCents > 0
          ? new Intl.NumberFormat('es-AR', {
              style: 'currency',
              currency: detail.currency || 'ARS',
            }).format(detail.priceCents / 100)
          : 'Solo por suscripción'
        : detail.accessMode === 'FREE_OR_SUBSCRIPTION'
          ? detail.priceCents > 0
            ? new Intl.NumberFormat('es-AR', {
                style: 'currency',
                currency: detail.currency || 'ARS',
              }).format(detail.priceCents / 100)
            : 'Incluido con suscripción'
          : detail.priceCents > 0
            ? new Intl.NumberFormat('es-AR', {
                style: 'currency',
                currency: detail.currency || 'ARS',
              }).format(detail.priceCents / 100)
            : 'Precio por definir';

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8 sm:space-y-10">
      <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-3xl p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8 items-start shadow-sm">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
            <span>
              {(detail.categories && detail.categories.length > 0
                ? detail.categories
                : [detail.category]
              ).join(' · ')}
            </span>
            <span>•</span>
            <span>{detail.difficulty}</span>
            <span>•</span>
            <span>{accessModeLabel}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            {detail.title}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            {detail.description}
          </p>
          <div className="flex flex-wrap gap-5 pt-2 text-xs text-[var(--text-muted)] font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="h-4 w-4 text-[var(--accent)]" />
              {detail.totalLessons} lecciones
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-[var(--accent)]" />
              ~{detail.estimatedDurationMinutes} min estimados
            </span>
            {detail.competencies.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <Award className="h-4 w-4 text-[var(--accent)]" />
                {detail.competencies.length} competencias
              </span>
            )}
          </div>
        </div>

        <div
          className={`rounded-2xl p-5 space-y-4 border ${
            access.reason === 'SUBSCRIPTION'
              ? 'bg-amber-500/10 border-amber-500/40'
              : access.reason === 'ENROLLED'
                ? 'bg-emerald-500/10 border-emerald-500/35'
                : 'bg-[var(--bg-primary)] border-[var(--glass-border)]'
          }`}
        >
          <div>
            <div className="text-xs font-bold text-[var(--text-muted)] uppercase">Acceso</div>
            {access.reason === 'SUBSCRIPTION' ? (
              <div className="mt-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-200 text-xs font-extrabold">
                <Crown className="h-3.5 w-3.5" />
                <span>Incluido en tu suscripción</span>
              </div>
            ) : access.reason === 'ENROLLED' ? (
              <div className="mt-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 text-xs font-extrabold">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Curso adquirido · Acceso permanente</span>
              </div>
            ) : (
              <>
                <div className="text-2xl font-extrabold text-[var(--text-primary)] mt-1">
                  {priceLabel}
                </div>
                {detail.accessMode !== 'FREE' && detail.priceCents > 0 && (
                  <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    Pago único · Acceso permanente (disponible siempre)
                  </div>
                )}
              </>
            )}
          </div>
          <CourseCheckoutButton
            courseSlug={detail.slug}
            accessMode={detail.accessMode}
            priceCents={detail.priceCents}
            currency={detail.currency}
            isAuthenticated={Boolean(user)}
            alreadyEnrolled={alreadyEnrolled}
            accessReason={access.reason}
            entryPoint={detail.entryPoint}
          />
          {!alreadyEnrolled &&
          detail.priceCents > 0 &&
          (detail.accessMode === 'SUBSCRIPTION' || detail.accessMode === 'FREE_OR_SUBSCRIPTION') ? (
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase text-[var(--text-muted)]">
                <span className="h-px flex-1 bg-[var(--glass-border)]" />
                <span>o</span>
                <span className="h-px flex-1 bg-[var(--glass-border)]" />
              </div>
              <Link
                href="/planes"
                className="w-full py-2.5 px-4 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-200 text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all"
              >
                <Crown className="h-3.5 w-3.5 text-amber-500" />
                <span>Suscribirme y acceder a todo el catálogo →</span>
              </Link>
            </div>
          ) : null}
        </div>
      </div>

      {/* Competencies */}
      {detail.competencies.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-extrabold text-[var(--text-primary)]">
            Competencias que vas a desarrollar
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {detail.competencies.map((comp) => (
              <div
                key={comp.id}
                className="flex items-start gap-2.5 p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--glass-border)]"
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-[var(--text-primary)]">{comp.title}</div>
                  {comp.description && (
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">{comp.description}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Syllabus */}
      <section className="space-y-4">
        <h2 className="text-xl font-extrabold text-[var(--text-primary)]">Temario del curso</h2>
        <div className="space-y-4">
          {detail.units.map((unit) => (
            <div
              key={unit.id}
              className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl overflow-hidden"
            >
              <div className="px-4 sm:px-6 py-4 bg-[var(--bg-primary)]/60 border-b border-[var(--glass-border)]">
                <h3 className="text-sm font-extrabold text-[var(--text-primary)]">{unit.title}</h3>
                {unit.description && (
                  <p className="text-xs text-[var(--text-muted)] mt-1">{unit.description}</p>
                )}
              </div>
              <ul className="divide-y divide-[var(--glass-border)]">
                {unit.topics.map((topic) => {
                  const isPaidCourse = detail.accessMode !== 'FREE';
                  const isUnlockedPreview = isPaidCourse && Boolean(topic.isFreePreview);
                  const isLocked = isPaidCourse && !alreadyEnrolled && !isUnlockedPreview;
                  return (
                    <li key={topic.id}>
                      <Link
                        href={`/cursos/${detail.slug}/${unit.slug}/${topic.slug}`}
                        title={topic.title}
                        className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 hover:bg-[var(--bg-primary)]/50 transition-colors"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {isLocked ? (
                            <Lock className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
                          ) : isUnlockedPreview ? (
                            <Unlock className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          ) : null}
                          <span
                            title={topic.title}
                            className="text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--accent)] truncate"
                          >
                            {topic.title}
                          </span>
                          {isUnlockedPreview && (
                            <span className="shrink-0 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              Clase gratuita
                            </span>
                          )}
                        </span>
                        <span className="flex items-center gap-2 text-xs text-[var(--text-muted)] shrink-0">
                          {topic.duration}
                          <ChevronRight className="h-4 w-4" />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
