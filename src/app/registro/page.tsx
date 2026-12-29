'use client';

import * as React from 'react';
import Link from 'next/link';
import { Loader2, UserPlus, CheckCircle2, AlertCircle } from 'lucide-react';
import { PasswordInput } from '@/components/ui/PasswordInput';

export default function RegistroPage() {
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [consentAccepted, setConsentAccepted] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<{ message: string; devUrl?: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstName, lastName, email, password, consentAccepted }),
      });
      const data = await res.json();
      if (!res.ok) {
        const firstFieldErr = data.fieldErrors
          ? (Object.values(data.fieldErrors).flat()[0] as string | undefined)
          : undefined;
        setError(firstFieldErr || data.error || 'No se pudo completar el registro.');
        return;
      }
      setSuccess({ message: data.message, devUrl: data.devVerificationUrl });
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
            <UserPlus className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Crear cuenta
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Guardá tu progreso, tus demostraciones y tu historial con el tutor socrático.
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {success ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs leading-relaxed">
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
              <span>{success.message}</span>
            </div>
            {success.devUrl && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs">
                <p className="font-bold text-amber-700 dark:text-amber-300 mb-1">
                  Modo desarrollo (sin SMTP configurado):
                </p>
                <Link href={success.devUrl} className="text-[var(--accent)] underline break-all">
                  Confirmar cuenta ahora
                </Link>
              </div>
            )}
            <Link
              href="/login"
              className="block text-center w-full py-2.5 rounded-xl bg-[var(--accent)] text-white text-sm font-bold"
            >
              Ir a iniciar sesión
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="firstName" className="text-xs font-bold text-[var(--text-secondary)]">
                  Nombre
                </label>
                <input
                  id="firstName"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="lastName" className="text-xs font-bold text-[var(--text-secondary)]">
                  Apellido
                </label>
                <input
                  id="lastName"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="email" className="text-xs font-bold text-[var(--text-secondary)]">
                Correo electrónico
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="password" className="text-xs font-bold text-[var(--text-secondary)]">
                Contraseña (mín. 8 caracteres, letras y números)
              </label>
              <PasswordInput
                id="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full py-2.5 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                required
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-0.5 rounded border-[var(--glass-border)] accent-[var(--accent)]"
              />
              <span>
                Acepto la{' '}
                <Link href="/privacidad" className="text-[var(--accent)] font-semibold hover:underline">
                  Política de Privacidad y Protección de Datos Personales
                </Link>{' '}
                (Ley 25.326, Argentina).
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Crear cuenta</span>
            </button>
          </form>
        )}

        <p className="text-center text-xs text-[var(--text-muted)]">
          ¿Ya tenés cuenta?{' '}
          <Link href="/login" className="text-[var(--accent)] font-bold hover:underline">
            Iniciá sesión
          </Link>
        </p>
      </div>
    </div>
  );
}
