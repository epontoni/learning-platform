import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/session';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { getCatalogCourses } from '@/lib/content/service';
import { getUserActiveSubscriptionSummary } from '@/lib/payments/access';
import { generateLearningRecommendations } from '@/lib/learning/competencies';
import {
  BookOpen,
  Award,
  Clock,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Settings,
  Crown,
} from 'lucide-react';

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login?next=/dashboard');
  }

  const catalog = await getCatalogCourses();
  const activeSubscription = isDatabaseConfigured()
    ? await getUserActiveSubscriptionSummary(user.id)
    : null;

  let enrollments: Array<{
    courseSlug: string;
    courseTitle: string;
    accessType: string;
    status: string;
    entryPoint?: string;
    progressPercent: number;
    completedLessons: number;
    totalLessons: number;
  }> = [];
  let competencies: Array<{
    id: string;
    title: string;
    courseTitle: string;
    masteryScore: number;
    attemptsCount: number;
    independentSuccessCount: number;
  }> = [];
  let recentActivity: Array<{
    id: string;
    lessonTitle: string;
    courseSlug: string;
    unitSlug: string;
    lessonSlug: string;
    isCompleted: boolean;
    lastActivityAt: Date;
  }> = [];
  let recommendations: Array<{ title: string; message: string; priority: 'high' | 'medium' | 'low' }> = [];

  if (isDatabaseConfigured()) {
    try {
      const [dbEnrollments, dbProgress, dbCompetencies] = await Promise.all([
        prisma.enrollment.findMany({
          where: { userId: user.id, status: 'ACTIVE' },
          include: {
            course: {
              include: {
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
            },
          },
        }),
        prisma.lessonProgress.findMany({
          where: { userId: user.id },
          include: {
            lesson: {
              include: {
                unit: {
                  include: {
                    course: { select: { slug: true, title: true } },
                  },
                },
              },
            },
          },
          orderBy: { lastActivityAt: 'desc' },
          take: 10,
        }),
        prisma.userCompetency.findMany({
          where: { userId: user.id },
          include: {
            competency: {
              include: { course: { select: { title: true, slug: true } } },
            },
          },
          orderBy: { masteryScore: 'asc' },
        }),
      ]);

      const completedSet = new Set(
        dbProgress.filter((p) => p.isCompleted).map((p) => p.lessonId)
      );

      enrollments = dbEnrollments.map((enr) => {
        const allLessonIds = enr.course.units.flatMap((u) => u.lessons.map((l) => l.id));
        const completed = allLessonIds.filter((id) => completedSet.has(id)).length;
        const total = allLessonIds.length;
        const firstUnit = enr.course.units.find((u) => u.lessons.length > 0);
        const firstLesson = firstUnit?.lessons[0];
        return {
          courseSlug: enr.course.slug,
          courseTitle: enr.course.title,
          accessType: enr.accessType,
          status: enr.status,
          entryPoint:
            firstUnit && firstLesson
              ? `/cursos/${enr.course.slug}/${firstUnit.slug}/${firstLesson.slug}`
              : `/cursos/${enr.course.slug}`,
          progressPercent: total > 0 ? Math.round((completed / total) * 100) : 0,
          completedLessons: completed,
          totalLessons: total,
        };
      });

      recentActivity = dbProgress.map((p) => ({
        id: p.id,
        lessonTitle: p.lesson.title,
        courseSlug: p.lesson.unit.course.slug,
        unitSlug: p.lesson.unit.slug,
        lessonSlug: p.lesson.slug,
        isCompleted: p.isCompleted,
        lastActivityAt: p.lastActivityAt,
      }));

      competencies = dbCompetencies.map((uc) => ({
        id: uc.id,
        title: uc.competency.title,
        courseTitle: uc.competency.course.title,
        masteryScore: Math.round(uc.masteryScore * 100),
        attemptsCount: uc.attemptsCount,
        independentSuccessCount: uc.independentSuccessCount,
      }));

      recommendations = generateLearningRecommendations(
        dbCompetencies.map((uc) => ({
          title: uc.competency.title,
          courseTitle: uc.competency.course.title,
          masteryScore: uc.masteryScore,
          attemptsCount: uc.attemptsCount,
          independentSuccessCount: uc.independentSuccessCount,
          assistedSuccessCount: uc.assistedSuccessCount,
        }))
      );
    } catch (err) {
      console.warn('[dashboard] Error loading DB analytics:', err);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-6 py-10 space-y-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
            Panel de Aprendizaje
          </span>
          <h1 className="text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Hola, {user.firstName}
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Seguimiento real de cursos, competencias adquiridas y recomendaciones pedagógicas.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {(user.role === 'ADMIN' || user.role === 'TEACHER') && (
            <Link
              href="/admin"
              className="px-4 py-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 text-[var(--accent)] text-xs font-bold hover:bg-[var(--accent)] hover:text-white transition-all"
            >
              Panel Admin
            </Link>
          )}
          <Link
            href="/perfil"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Settings className="h-3.5 w-3.5" />
            Perfil
          </Link>
        </div>
      </div>

      {/* Subscriber Banner */}
      {activeSubscription && (
        <div className="rounded-2xl border border-amber-500/40 bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-transparent p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-300 shrink-0">
              <Crown className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
                  {activeSubscription.isCancelledGrace
                    ? `Suscripción cancelada — ${activeSubscription.remainingDays} ${
                        activeSubscription.remainingDays === 1 ? 'día restante' : 'días restantes'
                      }`
                    : `Suscripción activa — ${activeSubscription.planName}`}
                </h2>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-amber-600 text-white">
                  {activeSubscription.billingInterval === 'ANNUAL' ? 'PRO · Anual' : 'PRO · Mensual'}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Tenés acceso incluido a los cursos por suscripción y una cuota ampliada de{' '}
                <strong>{activeSubscription.dailyAiTokenLimit.toLocaleString('es-AR')} tokens IA/día</strong>.
                {activeSubscription.currentPeriodEnd
                  ? ` Vigente hasta el ${new Date(activeSubscription.currentPeriodEnd).toLocaleDateString('es-AR')}.`
                  : ''}
              </p>
            </div>
          </div>
          <Link
            href="/perfil"
            className="inline-flex items-center justify-center px-4 py-2 rounded-xl border border-amber-500/40 bg-[var(--bg-primary)] text-xs font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-500/10 shrink-0"
          >
            Gestionar en Mi Perfil
          </Link>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-5">
          <BookOpen className="h-5 w-5 text-[var(--accent)] mb-2" />
          <div className="text-2xl font-extrabold text-[var(--text-primary)]">{enrollments.length}</div>
          <div className="text-xs text-[var(--text-muted)]">Cursos adquiridos / inscriptos</div>
        </div>
        <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-5">
          <CheckCircle2 className="h-5 w-5 text-emerald-500 mb-2" />
          <div className="text-2xl font-extrabold text-[var(--text-primary)]">
            {recentActivity.filter((a) => a.isCompleted).length}
          </div>
          <div className="text-xs text-[var(--text-muted)]">Lecciones completadas</div>
        </div>
        <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-5">
          <Award className="h-5 w-5 text-amber-500 mb-2" />
          <div className="text-2xl font-extrabold text-[var(--text-primary)]">
            {competencies.filter((c) => c.masteryScore >= 75).length}
          </div>
          <div className="text-xs text-[var(--text-muted)]">Competencias dominadas</div>
        </div>
        <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-5">
          <Sparkles className="h-5 w-5 text-violet-500 mb-2" />
          <div className="text-2xl font-extrabold text-[var(--text-primary)]">
            {recommendations.length}
          </div>
          <div className="text-xs text-[var(--text-muted)]">Recomendaciones activas</div>
        </div>
      </div>

      {/* Recommendations */}
      {recommendations.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-extrabold text-[var(--text-primary)] flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[var(--accent)]" />
            Recomendaciones del Tutor Pedagógico
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {recommendations.map((rec, idx) => (
              <div
                key={idx}
                className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-5 flex items-start gap-3"
              >
                <AlertTriangle
                  className={`h-5 w-5 shrink-0 mt-0.5 ${
                    rec.priority === 'high' ? 'text-rose-500' : 'text-amber-500'
                  }`}
                />
                <div className="space-y-1">
                  <div className="text-sm font-bold text-[var(--text-primary)]">{rec.title}</div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{rec.message}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Enrolled Courses & Competencies */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-[var(--text-primary)]">Tus cursos activos</h2>
            <Link href="/explorar" className="text-xs font-bold text-[var(--accent)] hover:underline">
              Explorar catálogo →
            </Link>
          </div>
          {enrollments.length === 0 ? (
            <div className="bg-[var(--bg-secondary)] border border-dashed border-[var(--glass-border)] rounded-2xl p-8 text-center space-y-3">
              <p className="text-sm text-[var(--text-secondary)]">
                Todavía no estás inscripto en ningún curso.
              </p>
              <Link
                href="/explorar"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] text-white text-xs font-bold"
              >
                Explorar cursos disponibles
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {enrollments.map((enr) => (
                <div
                  key={enr.courseSlug}
                  className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-5 flex items-center justify-between gap-4"
                >
                  <div className="space-y-2 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-[var(--text-primary)]">
                        {enr.courseTitle}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg-tertiary)] text-[var(--text-muted)] font-bold">
                        {enr.accessType}
                      </span>
                    </div>
                    <div className="h-2 w-full bg-[var(--bg-tertiary)] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent)] rounded-full"
                        style={{ width: `${enr.progressPercent}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {enr.completedLessons}/{enr.totalLessons} lecciones ({enr.progressPercent}%)
                    </div>
                  </div>
                  <Link
                    href={enr.entryPoint || `/cursos/${enr.courseSlug}`}
                    className="px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-bold shrink-0"
                  >
                    Continuar
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Activity */}
        <div className="space-y-4">
          <h2 className="text-lg font-extrabold text-[var(--text-primary)] flex items-center gap-2">
            <Clock className="h-4 w-4 text-[var(--accent)]" />
            Última actividad
          </h2>
          <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-5 space-y-3">
            {recentActivity.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Aún no registraste actividad en lecciones.
              </p>
            ) : (
              recentActivity.slice(0, 6).map((act) => (
                <Link
                  key={act.id}
                  href={`/cursos/${act.courseSlug}/${act.unitSlug}/${act.lessonSlug}`}
                  className="block p-3 rounded-xl hover:bg-[var(--bg-primary)] transition-colors border border-transparent hover:border-[var(--glass-border)]"
                >
                  <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                    {act.lessonTitle}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] mt-0.5 flex items-center justify-between">
                    <span>{act.isCompleted ? 'Completada' : 'En progreso'}</span>
                    <span>{new Date(act.lastActivityAt).toLocaleDateString('es-AR')}</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Competencies */}
      {competencies.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
            Dominio de Competencias Matemáticas
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {competencies.map((comp) => (
              <div
                key={comp.id}
                className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-4 space-y-2"
              >
                <div className="text-[10px] font-bold text-[var(--text-muted)] uppercase">
                  {comp.courseTitle}
                </div>
                <div className="text-xs font-extrabold text-[var(--text-primary)]">{comp.title}</div>
                <div className="h-2 bg-[var(--bg-tertiary)] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      comp.masteryScore >= 75
                        ? 'bg-emerald-500'
                        : comp.masteryScore >= 45
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                    }`}
                    style={{ width: `${comp.masteryScore}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                  <span>Dominio: {comp.masteryScore}%</span>
                  <span>
                    Autónomos: {comp.independentSuccessCount} / {comp.attemptsCount}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Available Catalog Preview */}
      <section className="space-y-4">
        <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
          Cursos disponibles en el catálogo
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {catalog
            .filter((c) => c.active)
            .slice(0, 6)
            .map((course) => (
              <Link
                key={course.slug}
                href={`/cursos/${course.slug}`}
                className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-5 hover:border-[var(--accent)]/40 transition-all space-y-2"
              >
                <span className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  {course.category} • {course.totalLessons} lecciones
                </span>
                <div className="text-sm font-extrabold text-[var(--text-primary)]">{course.title}</div>
                <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{course.description}</p>
              </Link>
            ))}
        </div>
      </section>
    </div>
  );
}
