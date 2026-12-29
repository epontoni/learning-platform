'use client';

import * as React from 'react';
import Link from 'next/link';
import { Loader2, KeyRound, CheckCircle2, AlertCircle } from 'lucide-react';

export default function RecuperarContrasenaPage() {
  const [email, setEmail] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<{ message: string; devResetUrl?: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Error al solicitar recuperación.');
      } else {
        setResult({ message: data.message, devResetUrl: data.devResetUrl });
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
        <div className="space-y-2 text-center">
          <div className="inline-flex p-3 rounded-2xl bg-[var(--border)] text-[var(--accent)]">
            <KeyRound className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">Recuperar contraseña</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Te enviaremos un enlace temporal si tu correo está registrado.
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {result ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>{result.message}</span>
            </div>
            {result.devResetUrl && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs">
                <p className="font-bold text-amber-700 dark:text-amber-300 mb-1">Modo desarrollo:</p>
                <Link href={result.devResetUrl} className="text-[var(--accent)] underline break-all">
                  Restablecer contraseña ahora
                </Link>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@email.com"
              className="w-full px-3 py-2.5 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-[var(--accent)] text-white text-sm font-bold flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Enviar instrucciones</span>
            </button>
          </form>
        )}

        <p className="text-center text-xs text-[var(--text-muted)]">
          <Link href="/login" className="text-[var(--accent)] font-bold hover:underline">
            Volver a iniciar sesión
          </Link>
        </p>
      </div>
    </div>
  );
}
