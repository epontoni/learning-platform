import { MathCanvas } from '@/components/MathCanvas';
import { getCatalogCourses } from '@/lib/content/service';
import { getCurrentUser } from '@/lib/auth/session';
import { isDatabaseConfigured } from '@/lib/db/prisma';
import { getUserActiveSubscriptionSummary } from '@/lib/payments/access';
import { Sparkles, Library, GraduationCap, ArrowRight, Compass, Crown } from 'lucide-react';
import Link from 'next/link';

export default async function Home() {
  const [courses, user] = await Promise.all([getCatalogCourses(), getCurrentUser()]);
  const activeSub =
    user && isDatabaseConfigured() ? await getUserActiveSubscriptionSummary(user.id) : null;
  const isSubscriber = Boolean(activeSub);
  const latestCourses = courses.filter((c) => c.active).slice(0, 3);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-10 sm:space-y-12">
      <div className="relative overflow-hidden bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-3xl p-5 sm:p-8 md:p-12 shadow-sm">
        <MathCanvas />
        <div className="absolute inset-0 bg-gradient-to-r from-[var(--bg-secondary)] via-[var(--bg-secondary)]/85 to-transparent pointer-events-none" />

        <div className="relative z-10 max-w-3xl space-y-5">
          <div className="inline-flex items-center space-x-2 bg-[var(--border)] text-[var(--accent)] px-3 py-1 rounded-full text-xs font-semibold">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Plataforma inteligente de matemática universitaria</span>
          </div>

          <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight leading-tight text-[var(--text-primary)]">
            Aprende <span className="text-gradient">Matemáticas</span>
          </h1>

          <p className="text-sm md:text-base text-[var(--text-secondary)] leading-relaxed max-w-2xl">
            Una propuesta educativa que une la rigurosidad analítica del álgebra, la geometría, la topología y el análisis con laboratorios interactivos, seguimiento por competencias y un tutor socrático con Inteligencia Artificial.
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/explorar"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-extrabold transition-all"
            >
              <span>Explorar cursos</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/laboratorios"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-[var(--text-primary)] text-xs font-bold hover:border-[var(--accent)]"
            >
              <Compass className="h-4 w-4 text-[var(--accent)]" />
              <span>Laboratorios interactivos</span>
            </Link>
          </div>

          <div className="flex flex-wrap gap-6 pt-2">
            <div className="flex items-center space-x-2 text-xs font-semibold text-[var(--text-muted)]">
              <GraduationCap className="h-4 w-4 text-[var(--accent)]" />
              <span>Seguimiento por competencias</span>
            </div>
            <div className="flex items-center space-x-2 text-xs font-semibold text-[var(--text-muted)]">
              <Library className="h-4 w-4 text-[var(--accent)]" />
              <span>Soporte riguroso LaTeX / KaTeX</span>
            </div>
          </div>
        </div>
      </div>

      <section className="space-y-6">
        <div>
          <h2 className="text-xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Nuestros últimos cursos destacados
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Explora las materias activas y empieza a razonar con rigor.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {latestCourses.map((course) => (
            <div
              key={course.slug}
              className="group bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-4 sm:p-6 flex flex-col justify-between hover:shadow-md hover:border-[var(--accent)]/30 transition-all duration-300 relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[var(--accent)]/10 to-transparent" />
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-[var(--text-muted)]">
                  {course.category} • {course.totalLessons} lecciones
                </span>
                <h3 className="text-base font-extrabold text-[var(--text-primary)] mt-2 mb-3 leading-snug group-hover:text-[var(--accent)] transition-colors">
                  {course.title}
                </h3>
                <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed mb-4">
                  {course.description}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--glass-border)] pt-4 mt-auto">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-bold text-[var(--text-muted)]">
                    {course.difficulty === 'Principiante'
                      ? '∽ Iniciante'
                      : course.difficulty === 'Intermedio'
                        ? '∽ Intermedio'
                        : '↗ Avanzado'}
                  </span>
                  {course.accessMode === 'SUBSCRIPTION' ||
                  course.accessMode === 'FREE_OR_SUBSCRIPTION' ? (
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        isSubscriber
                          ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/35'
                          : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      <Crown className="h-2.5 w-2.5" />
                      {isSubscriber
                        ? 'Incluido en tu plan'
                        : course.priceCents > 0
                          ? `Suscripción · o ${new Intl.NumberFormat('es-AR', {
                              style: 'currency',
                              currency: course.currency || 'ARS',
                              maximumFractionDigits: 0,
                            }).format(course.priceCents / 100)}`
                          : 'Suscripción'}
                    </span>
                  ) : course.accessMode === 'ONE_TIME' ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--border)] text-[var(--accent)]">
                      {course.priceCents > 0
                        ? `${new Intl.NumberFormat('es-AR', {
                            style: 'currency',
                            currency: course.currency || 'ARS',
                            maximumFractionDigits: 0,
                          }).format(course.priceCents / 100)} · Permanente`
                        : 'Pago único'}
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      Gratuito
                    </span>
                  )}
                </div>
                <Link
                  href={`/cursos/${course.slug}`}
                  className="inline-flex items-center justify-center px-3 py-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold rounded-lg transition-all shrink-0"
                >
                  Ver contenido
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
