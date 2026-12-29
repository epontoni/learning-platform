'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, AlertCircle, Tag, CheckCircle2 } from 'lucide-react';

export function SubscribeButton({
  planSlug,
  enabled,
  priceCents,
  currency = 'ARS',
}: {
  planSlug: string;
  enabled: boolean;
  priceCents: number;
  currency?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [couponCode, setCouponCode] = React.useState('');
  const [validatingCoupon, setValidatingCoupon] = React.useState(false);
  const [couponInfo, setCouponInfo] = React.useState<{
    code: string;
    finalAmountCents: number;
  } | null>(null);

  const displayAmount = couponInfo ? couponInfo.finalAmountCents : priceCents;
  const formatPrice = (cents: number) =>
    new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: currency || 'ARS',
      maximumFractionDigits: 0,
    }).format(cents / 100);

  const handleValidateCoupon = async () => {
    if (!couponCode.trim()) return;
    setValidatingCoupon(true);
    setError(null);
    try {
      const res = await fetch('/api/payments/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planSlug, code: couponCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setCouponInfo(null);
        setError(data.error || 'Cupón inválido.');
      } else {
        setCouponInfo({ code: data.code, finalAmountCents: data.finalAmountCents });
      }
    } catch {
      setError('Error al validar el cupón.');
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleSubscribe = async () => {
    setLoading(true);
    setError(null);
    const codeToSend = couponInfo?.code || couponCode.trim() || undefined;
    try {
      const res = await fetch('/api/payments/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planSlug,
          ...(codeToSend ? { couponCode: codeToSend } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'No se pudo iniciar la suscripción.');
        return;
      }
      if (data.freeActivated) {
        router.push(data.redirectUrl || '/dashboard');
        router.refresh();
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
    <div className="space-y-3">
      {enabled && (
        <div className="space-y-1.5">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Tag className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Código de cupón"
                value={couponCode}
                onChange={(e) => {
                  setCouponCode(e.target.value);
                  if (couponInfo && e.target.value.trim().toUpperCase() !== couponInfo.code) {
                    setCouponInfo(null);
                  }
                }}
                className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-[var(--text-primary)] uppercase font-mono"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleValidateCoupon()}
              disabled={validatingCoupon || !couponCode.trim()}
              className="px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-tertiary)] text-xs font-bold hover:border-[var(--accent)] disabled:opacity-50"
            >
              {validatingCoupon ? '...' : 'Aplicar'}
            </button>
          </div>
          <p className="text-[10px] text-[var(--text-muted)]">
            Ingresá tu cupón de Emanuel.P aquí antes de ir a Mercado Pago.
          </p>
        </div>
      )}

      {couponInfo && (
        <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>
            Cupón {couponInfo.code} aplicado — Total: {formatPrice(couponInfo.finalAmountCents)}
          </span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 text-xs text-rose-600 bg-rose-500/10 border border-rose-500/30 p-2.5 rounded-xl">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="button"
        onClick={() => void handleSubscribe()}
        disabled={!enabled || loading}
        className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:bg-[var(--bg-tertiary)] disabled:text-[var(--text-muted)] text-white text-sm font-bold flex items-center justify-center gap-2 transition-all"
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        <span>
          {!enabled
            ? 'Pendiente de configuración en Admin'
            : displayAmount === 0
              ? 'Activar plan con cupón (Gratis)'
              : couponInfo
                ? `Suscribirme — ${formatPrice(displayAmount)}`
                : 'Suscribirme con Mercado Pago'}
        </span>
      </button>
    </div>
  );
}
