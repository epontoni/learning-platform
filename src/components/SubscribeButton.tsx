'use client';

import * as React from 'react';
import { Loader2, AlertCircle } from 'lucide-react';

export function SubscribeButton({
  planSlug,
  enabled,
}: {
  planSlug: string;
  enabled: boolean;
}) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleSubscribe = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/payments/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planSlug }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'No se pudo iniciar la suscripción.');
        return;
      }
      if (data.initPoint) {
        window.location.href = data.initPoint;
      }
    } catch {
      setError('Error de conexión con el servidor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2">
      {error && (
        <div className="flex items-start gap-2 text-xs text-rose-600 bg-rose-500/10 border border-rose-500/30 p-2.5 rounded-xl">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      <button
        type="button"
        onClick={handleSubscribe}
        disabled={!enabled || loading}
        className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:bg-[var(--bg-tertiary)] disabled:text-[var(--text-muted)] text-white text-sm font-bold flex items-center justify-center gap-2 transition-all"
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        <span>{enabled ? 'Suscribirme con Mercado Pago' : 'Pendiente de configuración en Admin'}</span>
      </button>
    </div>
  );
}
