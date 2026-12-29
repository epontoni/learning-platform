'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Loader2, CheckCircle2, AlertCircle } from 'lucide-react';

function VerifyEmailInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [state, setState] = React.useState<'loading' | 'success' | 'error'>(
    token ? 'loading' : 'error'
  );
  const [message, setMessage] = React.useState(
    token ? 'Confirmando tu cuenta...' : 'No se proporcionó un token de verificación válido.'
  );

  React.useEffect(() => {
    if (!token) return;
    let active = true;
    fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (res.ok) {
          setState('success');
          setMessage(data.message || 'Cuenta confirmada correctamente.');
        } else {
          setState('error');
          setMessage(data.error || 'No se pudo verificar la cuenta.');
        }
      })
      .catch(() => {
        if (!active) return;
        setState('error');
        setMessage('Error de conexión con el servidor.');
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="max-w-md mx-auto w-full px-6 py-16">
      <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-3xl p-8 text-center space-y-5">
        {state === 'loading' && <Loader2 className="h-10 w-10 animate-spin text-[var(--accent)] mx-auto" />}
        {state === 'success' && <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto" />}
        {state === 'error' && <AlertCircle className="h-10 w-10 text-rose-500 mx-auto" />}
        <h1 className="text-xl font-extrabold text-[var(--text-primary)]">
          {state === 'loading'
            ? 'Verificando email'
            : state === 'success'
              ? '¡Cuenta confirmada!'
              : 'No se pudo confirmar'}
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">{message}</p>
        <Link
          href="/login"
          className="inline-flex items-center justify-center px-6 py-2.5 rounded-xl bg-[var(--accent)] text-white text-sm font-bold"
        >
          Ir a iniciar sesión
        </Link>
      </div>
    </div>
  );
}

export default function VerificarEmailPage() {
  return (
    <React.Suspense fallback={<div className="py-20 text-center text-sm">Verificando...</div>}>
      <VerifyEmailInner />
    </React.Suspense>
  );
}
