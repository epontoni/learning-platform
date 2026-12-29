'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Loader2,
  Save,
  Trash2,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  CalendarClock,
  Tag,
  XCircle,
  Award,
} from 'lucide-react';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { SignaturePadUploader } from '@/components/ui/SignaturePadUploader';
import {
  type BillingIntervalValue,
  getBillingIntervalMeta,
} from '@/lib/payments/billing-intervals';

export interface ProfileSubscription {
  id: string;
  planName: string;
  billingInterval: BillingIntervalValue;
  priceCents: number;
  status: string;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelledAt: string | null;
  couponCode: string | null;
  remainingDays: number;
  hasAutoRenewal: boolean;
}

interface ProfileClientProps {
  initialUser: {
    firstName: string;
    lastName: string;
    email: string;
    role: string;
  };
  initialSubscription: ProfileSubscription | null;
  initialDirectorSignature?: {
    directorName: string;
    directorTitle: string;
    directorSignatureUrl: string | null;
  } | null;
}

const formatARS = (cents: number) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(cents / 100);

export function ProfileClient({
  initialUser,
  initialSubscription,
  initialDirectorSignature,
}: ProfileClientProps) {
  const router = useRouter();
  const [firstName, setFirstName] = React.useState(initialUser.firstName);
  const [lastName, setLastName] = React.useState(initialUser.lastName);
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [cancellingSub, setCancellingSub] = React.useState(false);
  const [directorName, setDirectorName] = React.useState(
    initialDirectorSignature?.directorName ?? 'Prof. Emanuel Pontoni'
  );
  const [directorTitle, setDirectorTitle] = React.useState(
    initialDirectorSignature?.directorTitle ?? 'Dirección Académica · Emanuel.P'
  );
  const [directorSignatureUrl, setDirectorSignatureUrl] = React.useState<string | null>(
    initialDirectorSignature?.directorSignatureUrl ?? null
  );
  const [savingDirectorSig, setSavingDirectorSig] = React.useState(false);
  const [subscription, setSubscription] = React.useState<ProfileSubscription | null>(
    initialSubscription
  );
  const [feedback, setFeedback] = React.useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/auth/account', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName,
          lastName,
          ...(newPassword ? { currentPassword, newPassword } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'No se pudo actualizar.' });
      } else {
        setCurrentPassword('');
        setNewPassword('');
        setFeedback({ type: 'ok', text: 'Perfil actualizado correctamente.' });
        router.refresh();
      }
    } catch {
      setFeedback({ type: 'err', text: 'Error de conexión.' });
    } finally {
      setSaving(false);
    }
  };

  const handleCancelSubscription = async () => {
    if (!subscription) return;
    const untilText = subscription.currentPeriodEnd
      ? ` Conservarás el acceso hasta el ${new Date(subscription.currentPeriodEnd).toLocaleDateString('es-AR')} (${subscription.remainingDays} ${subscription.remainingDays === 1 ? 'día restante' : 'días restantes'}).`
      : '';
    const confirmed = window.confirm(
      `¿Seguro que deseás cancelar tu suscripción "${subscription.planName}"? No se realizarán nuevos cobros.${untilText}`
    );
    if (!confirmed) return;

    setCancellingSub(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/payments/subscriptions/${subscription.id}/cancel`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: 'err',
          text: data.error || 'No se pudo cancelar la suscripción.',
        });
      } else {
        const endMs = subscription.currentPeriodEnd
          ? new Date(subscription.currentPeriodEnd).getTime()
          : null;
        const remainingDays =
          endMs && endMs > Date.now()
            ? Math.max(1, Math.ceil((endMs - Date.now()) / (24 * 60 * 60 * 1000)))
            : 0;
        setSubscription({
          ...subscription,
          status: 'CANCELLED',
          cancelledAt: new Date().toISOString(),
          remainingDays,
        });
        setFeedback({
          type: 'ok',
          text:
            remainingDays > 0 && subscription.currentPeriodEnd
              ? `Suscripción cancelada. No se realizarán nuevos cobros y conservás el acceso hasta el ${new Date(subscription.currentPeriodEnd).toLocaleDateString('es-AR')}.`
              : 'Suscripción cancelada correctamente.',
        });
        router.refresh();
      }
    } catch {
      setFeedback({ type: 'err', text: 'Error de conexión al cancelar la suscripción.' });
    } finally {
      setCancellingSub(false);
    }
  };

  const handleSaveDirectorSignature = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDirectorSig(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/certificate-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          directorName: directorName.trim(),
          directorTitle: directorTitle.trim(),
          directorSignatureUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: 'err',
          text: data.error || 'No se pudo guardar la firma del Director Académico.',
        });
      } else {
        setFeedback({
          type: 'ok',
          text: 'Firma del Director Académico guardada. Se imprimirá en los certificados descargados.',
        });
        router.refresh();
      }
    } catch {
      setFeedback({ type: 'err', text: 'Error de conexión al guardar la firma.' });
    } finally {
      setSavingDirectorSig(false);
    }
  };

  const handleDelete = async () => {
    const confirmed = window.confirm(
      '¿Seguro que deseás eliminar tu cuenta? Tus datos personales y conversaciones serán anonimizados permanentemente.'
    );
    if (!confirmed) return;
    setDeleting(true);
    try {
      const res = await fetch('/api/auth/account', { method: 'DELETE' });
      if (res.ok) {
        router.push('/');
        router.refresh();
      } else {
        const data = await res.json();
        setFeedback({ type: 'err', text: data.error || 'No se pudo eliminar la cuenta.' });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Error de conexión.' });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`flex items-center gap-2 p-3.5 rounded-xl text-xs border ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-4 sm:p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">Nombre</label>
            <input
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">Apellido</label>
            <input
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">Email</label>
          <input
            value={initialUser.email}
            disabled
            className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-tertiary)] text-sm text-[var(--text-muted)]"
          />
        </div>

        <hr className="border-[var(--glass-border)]" />
        <p className="text-xs font-bold text-[var(--text-primary)]">Cambiar contraseña (opcional)</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <PasswordInput
            placeholder="Contraseña actual"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm"
          />
          <PasswordInput
            placeholder="Nueva contraseña (mín. 8 caracteres)"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] text-white text-xs font-bold"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Guardar cambios
        </button>
      </form>

      {/* Academic Director Signature (ADMIN only) */}
      {initialUser.role === 'ADMIN' && (
        <form
          onSubmit={handleSaveDirectorSignature}
          className="bg-[var(--bg-secondary)] border border-amber-500/35 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-amber-500" />
            <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
              Firma del Director Académico (certificados)
            </h2>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Esta firma se imprimirá en todos los certificados PDF emitidos por la plataforma.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">
                Nombre del Director Académico
              </label>
              <input
                required
                minLength={2}
                maxLength={120}
                value={directorName}
                onChange={(e) => setDirectorName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">
                Cargo / Leyenda
              </label>
              <input
                maxLength={120}
                value={directorTitle}
                onChange={(e) => setDirectorTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm"
              />
            </div>
          </div>

          <SignaturePadUploader
            label="Firma digital del Director Académico (PNG o JPG, máx. 500 KB)"
            value={directorSignatureUrl}
            onChange={setDirectorSignatureUrl}
            signerNamePreview={directorName}
            signerTitlePreview={directorTitle}
          />

          <button
            type="submit"
            disabled={savingDirectorSig}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white text-xs font-extrabold disabled:opacity-60"
          >
            {savingDirectorSig ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Guardar firma del Director Académico
          </button>
        </form>
      )}

      {/* Subscription Management */}
      <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-sm font-extrabold text-[var(--text-primary)]">Mi suscripción</h2>
          </div>
          {subscription && (
            <span
              className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold ${
                subscription.status === 'AUTHORIZED'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : subscription.status === 'CANCELLED' && subscription.remainingDays > 0
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : subscription.status === 'PENDING'
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
              }`}
            >
              {subscription.status === 'AUTHORIZED'
                ? 'ACTIVA'
                : subscription.status === 'CANCELLED' && subscription.remainingDays > 0
                  ? 'CANCELADA (VIGENTE)'
                  : subscription.status}
            </span>
          )}
        </div>

        {!subscription ? (
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
            <p>No tenés una suscripción activa en este momento.</p>
            <Link
              href="/planes"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold"
            >
              Ver planes de suscripción
            </Link>
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[var(--bg-primary)] border border-[var(--glass-border)]">
              <div>
                <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Plan</div>
                <div className="font-bold text-sm text-[var(--text-primary)] mt-0.5">
                  {subscription.planName}{' '}
                  <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                    ({getBillingIntervalMeta(subscription.billingInterval).shortLabel})
                  </span>
                </div>
                <div className="text-[11px] font-mono text-[var(--text-secondary)]">
                  {formatARS(subscription.priceCents)} /{' '}
                  {getBillingIntervalMeta(subscription.billingInterval).periodNoun}
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                  <CalendarClock className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>
                    Inicio:{' '}
                    <strong>
                      {subscription.currentPeriodStart
                        ? new Date(subscription.currentPeriodStart).toLocaleDateString('es-AR')
                        : '—'}
                    </strong>
                  </span>
                </div>
                <div className="text-[var(--text-secondary)] pl-5">
                  {subscription.status === 'AUTHORIZED' && subscription.hasAutoRenewal
                    ? 'Próxima renovación: '
                    : 'Vigencia hasta: '}
                  <strong>
                    {subscription.currentPeriodEnd
                      ? new Date(subscription.currentPeriodEnd).toLocaleDateString('es-AR')
                      : '—'}
                  </strong>
                </div>
                {subscription.couponCode && (
                  <div className="pl-5">
                    <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] font-mono font-bold">
                      <Tag className="h-3 w-3" />
                      Cupón: {subscription.couponCode}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {subscription.status === 'AUTHORIZED' && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] text-[var(--text-muted)] max-w-md">
                  {subscription.hasAutoRenewal
                    ? 'Tu suscripción tiene renovación automática con Mercado Pago. Si la cancelás, no habrá nuevos cobros y conservarás el acceso hasta el final del período ya abonado.'
                    : 'Tu suscripción promocional no posee renovación automática y finalizará en la fecha indicada.'}
                </p>
                <button
                  type="button"
                  disabled={cancellingSub}
                  onClick={() => void handleCancelSubscription()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-bold disabled:opacity-50"
                >
                  {cancellingSub ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5" />
                  )}
                  Cancelar suscripción
                </button>
              </div>
            )}

            {subscription.status === 'CANCELLED' && subscription.remainingDays > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200">
                <p className="text-[11px]">
                  Cancelaste la renovación automática. Seguís teniendo acceso completo durante{' '}
                  <strong>
                    {subscription.remainingDays}{' '}
                    {subscription.remainingDays === 1 ? 'día restante' : 'días restantes'}
                  </strong>
                  {subscription.currentPeriodEnd
                    ? ` (hasta el ${new Date(subscription.currentPeriodEnd).toLocaleDateString('es-AR')}).`
                    : '.'}
                </p>
                <Link
                  href="/planes"
                  className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white text-[11px] font-bold shrink-0"
                >
                  Volver a suscribirme
                </Link>
              </div>
            )}

            {(subscription.status !== 'AUTHORIZED' &&
              !(subscription.status === 'CANCELLED' && subscription.remainingDays > 0)) && (
              <div className="flex flex-wrap items-center justify-between gap-3 text-[var(--text-secondary)]">
                <p className="text-[11px]">
                  Tu última suscripción no está vigente. Podés reactivar un plan cuando quieras.
                </p>
                <Link
                  href="/planes"
                  className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold"
                >
                  Ver planes
                </Link>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="bg-rose-500/5 border border-rose-500/20 rounded-2xl p-6 space-y-3">
        <h2 className="text-sm font-bold text-rose-700 dark:text-rose-300">
          Eliminar cuenta (Derecho de supresión — Ley 25.326)
        </h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Esta acción anonimiza tus datos personales y elimina tu historial de conversaciones del tutor IA. No puede deshacerse.
        </p>
        <button
          type="button"
          onClick={handleDelete}
          disabled={deleting}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
        >
          {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          Eliminar mi cuenta
        </button>
      </div>
    </div>
  );
}
