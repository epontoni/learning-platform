'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { PasswordInput } from '@/components/ui/PasswordInput';

function ResetPasswordInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';

  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'No se pudo actualizar la contraseña.');
      } else {
        setDone(true);
      }
    } catch {
      setError('Error de conexión.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto w-full px-6 py-12">
      <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-3xl p-8 space-y-6">
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)] text-center">
          Nueva contraseña
        </h1>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {done ? (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto" />
            <p className="text-sm text-[var(--text-secondary)]">
              Tu contraseña se actualizó y se cerraron las sesiones anteriores por seguridad.
            </p>
            <Link
              href="/login"
              className="inline-flex px-6 py-2.5 rounded-xl bg-[var(--accent)] text-white text-sm font-bold"
            >
              Iniciar sesión
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <PasswordInput
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nueva contraseña (mín. 8 caracteres)"
              className="w-full py-2.5 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
            <PasswordInput
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirmar contraseña"
              className="w-full py-2.5 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={loading || !token}
              className="w-full py-2.5 rounded-xl bg-[var(--accent)] text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Guardar contraseña</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function RestablecerContrasenaPage() {
  return (
    <React.Suspense fallback={<div className="py-20 text-center text-sm">Cargando...</div>}>
      <ResetPasswordInner />
    </React.Suspense>
  );
}
