'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, ShoppingCart, Tag, CheckCircle2, AlertCircle } from 'lucide-react';

interface CourseCheckoutButtonProps {
  courseSlug: string;
  accessMode: 'FREE' | 'ONE_TIME' | 'SUBSCRIPTION' | 'FREE_OR_SUBSCRIPTION';
  priceCents: number;
  currency: string;
  isAuthenticated: boolean;
  alreadyEnrolled: boolean;
  entryPoint?: string;
}

export function CourseCheckoutButton({
  courseSlug,
  accessMode,
  priceCents,
  currency,
  isAuthenticated,
  alreadyEnrolled,
  entryPoint,
}: CourseCheckoutButtonProps) {
  const router = useRouter();
  const [couponCode, setCouponCode] = React.useState('');
  const [couponInfo, setCouponInfo] = React.useState<{
    code: string;
    finalAmountCents: number;
  } | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [validatingCoupon, setValidatingCoupon] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const isFree = accessMode === 'FREE' || priceCents <= 0;
  const displayAmount = couponInfo ? couponInfo.finalAmountCents : priceCents;
  const formatPrice = (cents: number) =>
    new Intl.NumberFormat('es-AR', { style: 'currency', currency: currency || 'ARS' }).format(
      cents / 100
    );

  const handleValidateCoupon = async () => {
    if (!couponCode.trim()) return;
    setValidatingCoupon(true);
    setError(null);
    try {
      const res = await fetch('/api/payments/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseSlug, code: couponCode.trim() }),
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

  const handleStart = async () => {
    if (alreadyEnrolled && entryPoint) {
      router.push(entryPoint);
      return;
    }

    if (isFree && !isAuthenticated && entryPoint) {
      router.push(entryPoint);
      return;
    }

    if (!isAuthenticated) {
      router.push(`/login?next=${encodeURIComponent(`/cursos/${courseSlug}`)}`);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const codeToSend = couponInfo?.code || couponCode.trim() || undefined;
      const res = await fetch('/api/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseSlug,
          ...(codeToSend ? { couponCode: codeToSend } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'No se pudo iniciar la inscripción.');
        return;
      }
      if (data.freeEnrolled) {
        router.push(entryPoint || data.redirectUrl || `/cursos/${courseSlug}`);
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
      {!isFree && !alreadyEnrolled && (
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Tag className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Código de cupón"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-[var(--text-primary)]"
            />
          </div>
          <button
            type="button"
            onClick={handleValidateCoupon}
            disabled={validatingCoupon || !couponCode.trim()}
            className="px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-tertiary)] text-xs font-bold hover:border-[var(--accent)]"
          >
            {validatingCoupon ? '...' : 'Aplicar'}
          </button>
        </div>
      )}

      {couponInfo && (
        <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>Cupón {couponInfo.code} aplicado — Total: {formatPrice(couponInfo.finalAmountCents)}</span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="button"
        onClick={handleStart}
        disabled={loading}
        className="w-full py-3 px-5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-extrabold flex items-center justify-center gap-2 transition-all disabled:opacity-60"
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : !isFree && !alreadyEnrolled ? (
          <ShoppingCart className="h-4 w-4" />
        ) : null}
        <span>
          {alreadyEnrolled
            ? 'Continuar cursando'
            : isFree
              ? 'Ingresar al curso (Gratuito)'
              : `Comprar con Mercado Pago — ${formatPrice(displayAmount)}`}
        </span>
      </button>
    </div>
  );
}
