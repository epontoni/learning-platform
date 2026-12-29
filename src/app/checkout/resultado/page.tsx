'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Loader2, CheckCircle2, Clock, XCircle, RefreshCw } from 'lucide-react';

interface StatusResponse {
  kind: 'payment' | 'subscription';
  status: string;
  course?: { slug: string; title: string } | null;
  planName?: string;
}

function CheckoutResultInner() {
  const searchParams = useSearchParams();
  const ref = searchParams.get('ref') || '';
  const type = searchParams.get('type') || 'payment';

  const [loading, setLoading] = React.useState(Boolean(ref));
  const [data, setData] = React.useState<StatusResponse | null>(null);
  const [error, setError] = React.useState<string | null>(
    ref ? null : 'No se encontró una referencia de operación válida.'
  );

  const fetchStatus = React.useCallback(async () => {
    if (!ref) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/payments/status?ref=${encodeURIComponent(ref)}&type=${encodeURIComponent(type)}`
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'No se pudo verificar el estado de la operación.');
      } else {
        setData(json);
      }
    } catch {
      setError('Error de conexión al verificar el pago.');
    } finally {
      setLoading(false);
    }
  }, [ref, type]);

  React.useEffect(() => {
    if (!ref) return;
    let cancelled = false;
    fetch(
      `/api/payments/status?ref=${encodeURIComponent(ref)}&type=${encodeURIComponent(type)}`
    )
      .then(async (res) => {
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(json.error || 'No se pudo verificar el estado de la operación.');
        } else {
          setData(json);
        }
      })
      .catch(() => {
        if (!cancelled) setError('Error de conexión al verificar el pago.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ref, type]);

  const isApproved = data?.status === 'APPROVED' || data?.status === 'AUTHORIZED';
  const isPending = data?.status === 'PENDING' || data?.status === 'IN_PROCESS';

  return (
    <div className="max-w-lg mx-auto px-6 py-16">
      <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-3xl p-8 text-center space-y-5">
        {loading ? (
          <>
            <Loader2 className="h-10 w-10 animate-spin text-[var(--accent)] mx-auto" />
            <h1 className="text-xl font-extrabold text-[var(--text-primary)]">
              Verificando confirmación del servidor...
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Por seguridad, el acceso solo se habilita tras la confirmación oficial de Mercado Pago mediante webhook.
            </p>
          </>
        ) : error ? (
          <>
            <XCircle className="h-10 w-10 text-rose-500 mx-auto" />
            <h1 className="text-xl font-extrabold text-[var(--text-primary)]">Estado no disponible</h1>
            <p className="text-sm text-[var(--text-secondary)]">{error}</p>
          </>
        ) : isApproved ? (
          <>
            <CheckCircle2 className="h-12 w-12 text-emerald-500 mx-auto" />
            <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">
              ¡Operación confirmada!
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Tu acceso ya está activo{data?.course ? ` para ${data.course.title}` : data?.planName ? ` al plan ${data.planName}` : ''}.
            </p>
            <Link
              href={data?.course ? `/cursos/${data.course.slug}` : '/dashboard'}
              className="inline-flex px-6 py-2.5 rounded-xl bg-[var(--accent)] text-white text-sm font-bold"
            >
              {data?.course ? 'Ir al curso' : 'Ir a mi panel'}
            </Link>
          </>
        ) : isPending ? (
          <>
            <Clock className="h-12 w-12 text-amber-500 mx-auto" />
            <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">Pago pendiente</h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Estamos esperando la confirmación oficial de Mercado Pago. En cuanto se acredite, tu acceso se habilitará automáticamente.
            </p>
            <button
              type="button"
              onClick={fetchStatus}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs font-bold"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Volver a verificar
            </button>
          </>
        ) : (
          <>
            <XCircle className="h-12 w-12 text-rose-500 mx-auto" />
            <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">
              Operación {data?.status || 'rechazada'}
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              No se otorgó el acceso porque el pago no fue aprobado. Podés reintentar desde el catálogo.
            </p>
            <Link
              href="/explorar"
              className="inline-flex px-6 py-2.5 rounded-xl bg-[var(--accent)] text-white text-sm font-bold"
            >
              Volver al catálogo
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

export default function CheckoutResultadoPage() {
  return (
    <React.Suspense fallback={<div className="py-20 text-center text-sm">Verificando pago...</div>}>
      <CheckoutResultInner />
    </React.Suspense>
  );
}
