'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, LogIn, Mail, Lock, AlertCircle } from 'lucide-react';
import { PasswordInput } from '@/components/ui/PasswordInput';

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '/dashboard';

  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [resending, setResending] = React.useState(false);
  const [resendNotice, setResendNotice] = React.useState<string | null>(null);

  const needsVerification =
    Boolean(error) && /confirm|verific/i.test(error || '');

  const handleResendVerification = async () => {
    if (!email.trim()) {
      setResendNotice('Ingresá tu correo electrónico en el campo de abajo primero.');
      return;
    }
    setResending(true);
    setResendNotice(null);
    try {
      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      setResendNotice(
        data.message || data.error || 'No se pudo reenviar el correo de confirmación.'
      );
    } catch {
      setResendNotice('Error de conexión al reenviar el correo.');
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'No se pudo iniciar sesión.');
        return;
      }
      const safeNext =
        nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/dashboard';
      router.push(safeNext);
      router.refresh();
    } catch {
      setError('Error de conexión con el servidor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto w-full px-4 sm:px-6 py-8 sm:py-12">
      <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-3xl p-5 sm:p-8 shadow-sm space-y-6">
        <div className="space-y-2 text-center">
          <div className="inline-flex p-3 rounded-2xl bg-[var(--border)] text-[var(--accent)]">
            <LogIn className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Iniciar sesión
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Accedé a tu panel, tus competencias y el tutor socrático IA.
          </p>
        </div>

        {error && (
          <div className="space-y-2 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            {needsVerification && (
              <button
                type="button"
                disabled={resending}
                onClick={() => void handleResendVerification()}
                className="inline-flex items-center gap-1.5 font-extrabold underline underline-offset-2 hover:opacity-80 disabled:opacity-50"
              >
                {resending && <Loader2 className="h-3 w-3 animate-spin" />}
                Reenviar correo de confirmación
              </button>
            )}
          </div>
        )}

        {resendNotice && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs">
            {resendNotice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-xs font-bold text-[var(--text-secondary)]">
              Correo electrónico
            </label>
            <div className="relative">
              <Mail className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-3" />
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nombre@universidad.edu.ar"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="password" className="text-xs font-bold text-[var(--text-secondary)]">
                Contraseña
              </label>
              <Link
                href="/recuperar-contrasena"
                className="text-[11px] font-semibold text-[var(--accent)] hover:underline"
              >
                ¿Olvidaste tu clave?
              </Link>
            </div>
            <PasswordInput
              id="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              leftIcon={<Lock className="h-4 w-4" />}
              className="w-full py-2.5 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 transition-all"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Ingresar</span>
          </button>
        </form>

        <p className="text-center text-xs text-[var(--text-muted)]">
          ¿Todavía no tenés cuenta?{' '}
          <Link href="/registro" className="text-[var(--accent)] font-bold hover:underline">
            Registrate
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex items-center justify-center py-20 text-[var(--text-muted)] text-sm">
          Cargando formulario...
        </div>
      }
    >
      <LoginFormInner />
    </React.Suspense>
  );
}
