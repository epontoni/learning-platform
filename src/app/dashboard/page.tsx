import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/session';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { getUserActiveSubscriptionSummary } from '@/lib/payments/access';
import { syncUserCertificates } from '@/lib/learning/certificates';
import { generateLearningRecommendations } from '@/lib/learning/competencies';
import { getBillingIntervalMeta } from '@/lib/payments/billing-intervals';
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
  Download,
  ExternalLink,
  ShoppingBag,
} from 'lucide-react';

const ACCESS_TYPE_LABELS: Record<string, string> = {
  ONE_TIME: 'Comprado · Permanente',
  PROMOTIONAL: 'Promocional · Permanente',
  SUBSCRIPTION: 'Suscripción',
  FREE: 'Gratuito',
};

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login?next=/dashboard');
  }

  const activeSubscription = isDatabaseConfigured()
    ? await getUserActiveSubscriptionSummary(user.id)
    : null;

  let enrollments: Array<{
    courseId: string;
    courseSlug: string;
    courseTitle: string;
    accessType: string;
    status: string;
    grantedAt: Date;
    entryPoint?: string;
    progressPercent: number;
    completedLessons: number;
    totalLessons: number;
  }> = [];
  let certificates: Array<{
    id: string;
    code: string;
    courseId: string;
    courseSlug: string;
    courseTitle: string;
    totalLessons: number;
    studyTimeMinutes: number;
    issuedAt: Date;
  }> = [];
  let totalCompletedCount = 0;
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
  let recommendations: Array<{
    title: string;
    message: string;
    priority: 'high' | 'medium' | 'low';
  }> = [];

  if (isDatabaseConfigured()) {
    try {
      const [dbEnrollments, dbCompletedProgress, dbRecentActivity, dbCompetencies, dbCertificates] =
        await Promise.all([
          prisma.enrollment.findMany({
            where: { userId: user.id, status: 'ACTIVE' },
            orderBy: { grantedAt: 'desc' },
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
            where: { userId: user.id, isCompleted: true },
            select: { lessonId: true },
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
          syncUserCertificates(user.id),
        ]);

      const completedSet = new Set(dbCompletedProgress.map((p) => p.lessonId));
      totalCompletedCount = completedSet.size;

      enrollments = dbEnrollments.map((enr) => {
        const allLessonIds = enr.course.units.flatMap((u) => u.lessons.map((l) => l.id));
        const completed = allLessonIds.filter((id) => completedSet.has(id)).length;
        const total = allLessonIds.length;
        const firstUnit = enr.course.units.find((u) => u.lessons.length > 0);
        const firstLesson = firstUnit?.lessons[0];
        return {
          courseId: enr.course.id,
          courseSlug: enr.course.slug,
          courseTitle: enr.course.title,
          accessType: enr.accessType,
          status: enr.status,
          grantedAt: enr.grantedAt,
          entryPoint:
            firstUnit && firstLesson
              ? `/cursos/${enr.course.slug}/${firstUnit.slug}/${firstLesson.slug}`
              : `/cursos/${enr.course.slug}`,
          progressPercent: total > 0 ? Math.round((completed / total) * 100) : 0,
          completedLessons: completed,
          totalLessons: total,
        };
      });

      certificates = dbCertificates.map((c) => ({
        id: c.id,
        code: c.code,
        courseId: c.courseId,
        courseSlug: c.course.slug,
        courseTitle: c.courseTitle,
        totalLessons: c.totalLessons,
        studyTimeMinutes: c.studyTimeMinutes,
        issuedAt: c.issuedAt,
      }));

      recentActivity = dbRecentActivity.map((p) => ({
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

  const purchasedCourses = enrollments.filter(
    (e) => e.accessType === 'ONE_TIME' || e.accessType === 'PROMOTIONAL'
  );
  const certByCourseId = new Map(certificates.map((c) => [c.courseId, c]));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8 sm:space-y-10">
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
            Seguimiento real de cursos comprados, certificados obtenidos, competencias y recomendaciones pedagógicas.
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
                  {getBillingIntervalMeta(activeSubscription.billingInterval).shortPro}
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
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-4 sm:p-5">
          <BookOpen className="h-5 w-5 text-[var(--accent)] mb-2" />
          <div className="text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">{enrollments.length}</div>
          <div className="text-xs text-[var(--text-muted)]">
            Cursos activos {purchasedCourses.length > 0 ? `(${purchasedCourses.length} comprado${purchasedCourses.length === 1 ? '' : 's'})` : ''}
          </div>
        </div>
        <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-4 sm:p-5">
          <CheckCircle2 className="h-5 w-5 text-emerald-500 mb-2" />
          <div className="text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">{totalCompletedCount}</div>
          <div className="text-xs text-[var(--text-muted)]">Lecciones completadas</div>
        </div>
        <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-4 sm:p-5">
          <Award className="h-5 w-5 text-amber-500 mb-2" />
          <div className="text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">{certificates.length}</div>
          <div className="text-xs text-[var(--text-muted)]">Certificados obtenidos</div>
        </div>
        <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-4 sm:p-5">
          <Sparkles className="h-5 w-5 text-violet-500 mb-2" />
          <div className="text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
            {competencies.filter((c) => c.masteryScore >= 75).length}
          </div>
          <div className="text-xs text-[var(--text-muted)]">Competencias dominadas</div>
        </div>
      </div>

      {/* Purchased Courses (Permanent Access) */}
      {purchasedCourses.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-emerald-500" />
            <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
              Mis cursos comprados (acceso permanente)
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {purchasedCourses.map((enr) => {
              const cert = certByCourseId.get(enr.courseId);
              return (
                <div
                  key={`purchased-${enr.courseId}`}
                  className="bg-emerald-500/5 border border-emerald-500/30 rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold">
                        <CheckCircle2 className="h-3 w-3" />
                        {ACCESS_TYPE_LABELS[enr.accessType] || 'Comprado · Permanente'}
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)]">
                        Adquirido el {new Date(enr.grantedAt).toLocaleDateString('es-AR')}
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                      {enr.courseTitle}
                    </h3>
                    <div className="h-2 w-full bg-[var(--bg-tertiary)] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full"
                        style={{ width: `${enr.progressPercent}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {enr.completedLessons}/{enr.totalLessons} lecciones ({enr.progressPercent}%)
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={enr.entryPoint || `/cursos/${enr.courseSlug}`}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                    >
                      {enr.progressPercent >= 100 ? 'Repasar curso' : 'Continuar'}
                    </Link>
                    {cert && (
                      <a
                        href={`/api/certificates/${cert.id}/download`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200 text-xs font-extrabold hover:bg-amber-500/25"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Descargar certificado
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Certificates Section */}
      <section id="certificados" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold text-[var(--text-primary)] flex items-center gap-2">
            <Award className="h-5 w-5 text-amber-500" />
            Mis certificados
          </h2>
          {certificates.length > 0 && (
            <span className="text-xs font-bold text-amber-700 dark:text-amber-300">
              {certificates.length} {certificates.length === 1 ? 'certificado' : 'certificados'}
            </span>
          )}
        </div>

        {certificates.length === 0 ? (
          <div className="bg-[var(--bg-secondary)] border border-dashed border-[var(--glass-border)] rounded-2xl p-6 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-bold text-[var(--text-primary)]">
                Todavía no tenés certificados emitidos.
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Completá el 100% de las lecciones de cualquier curso para desbloquear tu certificado descargable en PDF con código verificable.
              </p>
            </div>
            <Link
              href="/explorar"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-bold shrink-0"
            >
              Ver cursos
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {certificates.map((cert) => (
              <div
                key={cert.id}
                className="bg-gradient-to-br from-amber-500/10 via-[var(--bg-secondary)] to-[var(--bg-secondary)] border border-amber-500/40 rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-200">
                      <Award className="h-3 w-3" />
                      Completado 100%
                    </span>
                    <span className="text-[10px] font-mono font-bold text-[var(--text-muted)]">
                      {cert.code}
                    </span>
                  </div>
                  <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                    {cert.courseTitle}
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {cert.totalLessons} lecciones · Emitido el{' '}
                    {new Date(cert.issuedAt).toLocaleDateString('es-AR')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`/api/certificates/${cert.id}/download`}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white text-xs font-extrabold transition-all"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Descargar PDF
                  </a>
                  <Link
                    href={`/certificados/${cert.code}`}
                    title="Abrir página pública de verificación"
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs font-bold hover:border-amber-500"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Verificar
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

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

      {/* Enrolled Courses & Recent Activity */}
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
              {enrollments.map((enr) => {
                const cert = certByCourseId.get(enr.courseId);
                return (
                  <div
                    key={enr.courseSlug}
                    className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-2 flex-1 min-w-[200px]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-[var(--text-primary)]">
                          {enr.courseTitle}
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                            enr.accessType === 'ONE_TIME' || enr.accessType === 'PROMOTIONAL'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : enr.accessType === 'SUBSCRIPTION'
                                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                                : 'bg-[var(--bg-tertiary)] text-[var(--text-muted)]'
                          }`}
                        >
                          {ACCESS_TYPE_LABELS[enr.accessType] || enr.accessType}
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
                    <div className="flex items-center gap-2 shrink-0">
                      {cert && (
                        <a
                          href={`/api/certificates/${cert.id}/download`}
                          title="Descargar certificado en PDF"
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-bold"
                        >
                          <Award className="h-3.5 w-3.5" />
                          PDF
                        </a>
                      )}
                      <Link
                        href={enr.entryPoint || `/cursos/${enr.courseSlug}`}
                        className="px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-bold"
                      >
                        {enr.progressPercent >= 100 ? 'Repasar' : 'Continuar'}
                      </Link>
                    </div>
                  </div>
                );
              })}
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
                    Autónomos: {comp.independentSuccessCount}/{comp.attemptsCount}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
