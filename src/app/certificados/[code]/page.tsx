import Link from 'next/link';
import { Award, CheckCircle2, Download, ShieldCheck, AlertCircle, BookOpen } from 'lucide-react';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { getCurrentUser } from '@/lib/auth/session';

export default async function CertificateVerifyPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const normalizedCode = decodeURIComponent(code).trim().toUpperCase();

  const [user, cert] = await Promise.all([
    getCurrentUser(),
    isDatabaseConfigured()
      ? prisma.certificate.findUnique({
          where: { code: normalizedCode },
          include: { course: { select: { slug: true, title: true } } },
        })
      : Promise.resolve(null),
  ]);

  if (!cert) {
    return (
      <div className="max-w-xl mx-auto px-6 py-20">
        <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-3xl p-8 text-center space-y-4">
          <div className="inline-flex p-3 rounded-2xl bg-rose-500/10 text-rose-500">
            <AlertCircle className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-extrabold text-[var(--text-primary)]">
            Certificado no encontrado
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            No encontramos ningún certificado registrado con el código{' '}
            <span className="font-mono font-bold">{normalizedCode}</span>.
          </p>
          <Link
            href="/"
            className="inline-flex items-center px-5 py-2.5 rounded-xl bg-[var(--accent)] text-white text-xs font-bold"
          >
            Volver al inicio
          </Link>
        </div>
      </div>
    );
  }

  const canDownload = Boolean(user && (user.id === cert.userId || user.role === 'ADMIN'));

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      <div className="flex items-center justify-center gap-2 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-full px-4 py-1.5 w-fit mx-auto text-center">
        <ShieldCheck className="h-4 w-4 shrink-0" />
        <span>Certificado auténtico verificado por Emanuel.P</span>
      </div>

      <div className="bg-[var(--bg-secondary)] border-2 border-amber-500/50 rounded-3xl p-5 sm:p-8 md:p-12 text-center space-y-5 shadow-lg shadow-amber-500/5 relative overflow-hidden">
        <div className="inline-flex p-3.5 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-300">
          <Award className="h-9 w-9" />
        </div>
        <div className="space-y-1">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400">
            Certificado de finalización
          </div>
          <p className="text-xs text-[var(--text-muted)]">Se otorga el presente reconocimiento a</p>
        </div>
        <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight">
          {cert.studentName}
        </h1>
        <p className="text-sm text-[var(--text-secondary)] max-w-lg mx-auto">
          Por haber completado satisfactoriamente el 100% del curso{' '}
          <strong className="text-[var(--text-primary)]">{cert.courseTitle}</strong>.
        </p>

        <div className="flex flex-wrap justify-center gap-4 pt-2 text-xs text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--bg-primary)] border border-[var(--glass-border)]">
            <BookOpen className="h-3.5 w-3.5 text-[var(--accent)]" />
            {cert.totalLessons} lecciones completadas
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--bg-primary)] border border-[var(--glass-border)]">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            Emitido el{' '}
            {cert.issuedAt.toLocaleDateString('es-AR', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </span>
        </div>

        <div className="pt-4 border-t border-[var(--glass-border)] flex flex-wrap items-center justify-center gap-3">
          <span className="font-mono text-xs px-3 py-1.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--glass-border)] font-bold text-[var(--text-secondary)] break-all">
            Código: {cert.code}
          </span>
          {canDownload && (
            <a
              href={`/api/certificates/${cert.id}/download`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white text-xs font-extrabold transition-all"
            >
              <Download className="h-3.5 w-3.5" />
              Descargar PDF
            </a>
          )}
          <Link
            href={`/cursos/${cert.course.slug}`}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs font-bold hover:border-[var(--accent)]"
          >
            Ver curso
          </Link>
        </div>
      </div>
    </div>
  );
}
