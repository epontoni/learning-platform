import Link from 'next/link';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { getCurrentUser } from '@/lib/auth/session';
import { getUserActiveSubscriptionSummary } from '@/lib/payments/access';
import { SubscribeButton } from '@/components/SubscribeButton';
import { getBillingIntervalMeta } from '@/lib/payments/billing-intervals';
import { Check, Sparkles, Crown } from 'lucide-react';

export default async function PlanesPage() {
  let plans: Array<{
    id: string;
    slug: string;
    name: string;
    description: string;
    billingInterval: string;
    priceCents: number;
    currency: string;
    dailyAiTokenLimit: number;
    features: string[];
    isActive: boolean;
  }> = [];
  let freeDailyTokens = 15000;
  const user = await getCurrentUser();
  const activeSub =
    user && isDatabaseConfigured() ? await getUserActiveSubscriptionSummary(user.id) : null;

  if (isDatabaseConfigured()) {
    try {
      const [dbPlans, tutorCfg] = await Promise.all([
        prisma.plan.findMany({ orderBy: [{ billingInterval: 'asc' }, { priceCents: 'asc' }] }),
        prisma.tutorConfig.findUnique({ where: { id: 'default' } }),
      ]);
      if (tutorCfg?.defaultDailyTokenLimit) {
        freeDailyTokens = tutorCfg.defaultDailyTokenLimit;
      }
      plans = dbPlans
        .map((p) => ({
          id: p.id,
          slug: p.slug,
          name: p.name,
          description: p.description,
          billingInterval: p.billingInterval,
          priceCents: p.priceCents,
          currency: p.currency,
          dailyAiTokenLimit: p.dailyAiTokenLimit,
          features: Array.isArray(p.features) ? (p.features as string[]) : [],
          isActive: p.isActive,
        }))
        .sort(
          (a, b) =>
            getBillingIntervalMeta(a.billingInterval).sortOrder -
              getBillingIntervalMeta(b.billingInterval).sortOrder || a.priceCents - b.priceCents
        );
    } catch (err) {
      console.warn('[planes] DB unavailable:', err);
    }
  }

  const formatARS = (cents: number) =>
    new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: 'ARS',
      maximumFractionDigits: 0,
    }).format(cents / 100);

  return (
    <div className={`${plans.length >= 3 ? 'max-w-6xl' : 'max-w-5xl'} mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8 sm:space-y-10`}>
      <div className="text-center space-y-3 max-w-2xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--border)] text-[var(--accent)] text-xs font-bold">
          <Sparkles className="h-3.5 w-3.5" />
          Suscripciones y Modalidades
        </div>
        <h1 className="text-3xl md:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight">
          Elegí el plan ideal para tu formación matemática
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Pagos seguros en pesos argentinos mediante Mercado Pago. Todos los planes incluyen acceso al catálogo, laboratorios y tutor socrático IA.
        </p>
      </div>

      {activeSub && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Crown className="h-5 w-5 text-amber-500 shrink-0" />
            <div className="text-xs text-[var(--text-primary)]">
              <strong>
                {activeSub.isCancelledGrace
                  ? `Tu suscripción "${activeSub.planName}" fue cancelada, pero sigue vigente por ${activeSub.remainingDays} ${
                      activeSub.remainingDays === 1 ? 'día' : 'días'
                    }`
                  : `Ya sos suscriptor de ${activeSub.planName}`}
              </strong>
              {activeSub.currentPeriodEnd && (
                <span className="text-[var(--text-secondary)]">
                  {' '}
                  · Vigente hasta el{' '}
                  {new Date(activeSub.currentPeriodEnd).toLocaleDateString('es-AR')}
                </span>
              )}
            </div>
          </div>
          <Link
            href="/perfil"
            className="px-4 py-2 rounded-xl border border-amber-500/40 bg-[var(--bg-primary)] text-xs font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-500/10"
          >
            Gestionar en Mi Perfil
          </Link>
        </div>
      )}

      {plans.length === 0 ? (
        <div className="bg-[var(--bg-secondary)] border border-dashed border-[var(--glass-border)] rounded-3xl p-10 text-center space-y-2">
          <p className="text-sm font-bold text-[var(--text-primary)]">
            Los planes de suscripción aún no fueron configurados.
          </p>
        </div>
      ) : (
        <div
          className={
            plans.length === 1
              ? 'grid grid-cols-1 max-w-lg mx-auto gap-6'
              : plans.length === 2
                ? 'grid grid-cols-1 md:grid-cols-2 gap-6'
                : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'
          }
        >
          {plans.map((plan) => {
            const enabled = plan.isActive && plan.priceCents > 0;
            const meta = getBillingIntervalMeta(plan.billingInterval);
            const isAnnual = plan.billingInterval === 'ANNUAL';
            const isMultiMonth = meta.months > 1;
            const monthlyEquivalentCents = isMultiMonth
              ? Math.round(plan.priceCents / meta.months)
              : plan.priceCents;
            const monthlyPlan = plans
              .filter((p) => p.billingInterval === 'MONTHLY' && p.isActive && p.priceCents > 0)
              .sort((a, b) => a.priceCents - b.priceCents)[0];
            const periodSavingsCents =
              isMultiMonth && monthlyPlan ? monthlyPlan.priceCents * meta.months - plan.priceCents : 0;
            const periodSavingsPct =
              isMultiMonth && monthlyPlan && periodSavingsCents > 0
                ? Math.round((periodSavingsCents / (monthlyPlan.priceCents * meta.months)) * 100)
                : 0;
            const isCurrentPlan = activeSub?.planSlug === plan.slug;
            return (
              <div
                key={plan.id}
                className={`bg-[var(--bg-secondary)] rounded-3xl p-5 sm:p-8 flex flex-col justify-between space-y-6 border ${
                  isCurrentPlan
                    ? 'border-amber-500 shadow-lg shadow-amber-500/10'
                    : isAnnual
                      ? 'border-[var(--accent)] shadow-lg shadow-[var(--accent)]/10'
                      : 'border-[var(--glass-border)]'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
                      {meta.shortLabel}
                    </span>
                    <div className="flex items-center gap-2 flex-wrap">
                      {isCurrentPlan && (
                        <span className="inline-flex items-center gap-1 text-[10px] px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-amber-600 text-white font-extrabold">
                          <Crown className="h-3 w-3" />
                          Tu plan actual
                        </span>
                      )}
                      {isMultiMonth && periodSavingsCents > 0 && (
                        <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold">
                          Ahorrás {formatARS(periodSavingsCents)} · {periodSavingsPct}% OFF
                        </span>
                      )}
                      {!enabled && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg-tertiary)] text-[var(--text-muted)] font-bold">
                          No publicado
                        </span>
                      )}
                    </div>
                  </div>
                  <h2 className="text-2xl font-extrabold text-[var(--text-primary)]">{plan.name}</h2>
                  <div className="space-y-1">
                    <div className="text-3xl font-extrabold text-[var(--text-primary)]">
                      {plan.priceCents > 0 ? formatARS(plan.priceCents) : 'Precio por definir'}
                      {plan.priceCents > 0 && (
                        <span className="text-sm font-semibold text-[var(--text-muted)] ml-1.5">
                          {meta.unitSuffix}
                        </span>
                      )}
                    </div>
                    {isMultiMonth && plan.priceCents > 0 && (
                      <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        Equivale a {formatARS(monthlyEquivalentCents)} / mes
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {plan.description}
                  </p>
                  <ul className="space-y-2 pt-2">
                    {plan.features.map((feat, i) => (
                      <li key={i} className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                        <Check className="h-4 w-4 text-emerald-500 shrink-0" />
                        <span>{feat}</span>
                      </li>
                    ))}
                    <li className="flex items-center gap-2 text-xs text-[var(--text-secondary)] font-semibold">
                      <Check className="h-4 w-4 text-emerald-500 shrink-0" />
                      <span>Cuota diaria IA: {plan.dailyAiTokenLimit.toLocaleString('es-AR')} tokens</span>
                    </li>
                  </ul>
                </div>

                {isCurrentPlan && !activeSub?.isCancelledGrace ? (
                  <Link
                    href="/perfil"
                    className="w-full py-3 px-5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white text-sm font-extrabold flex items-center justify-center gap-2 transition-all"
                  >
                    <Crown className="h-4 w-4" />
                    <span>Plan activo · Gestionar en Mi Perfil</span>
                  </Link>
                ) : (
                  <SubscribeButton
                    planSlug={plan.slug}
                    enabled={enabled}
                    priceCents={plan.priceCents}
                    currency={plan.currency}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-5 text-center text-xs text-[var(--text-secondary)]">
        <strong>Acceso Gratuito:</strong> los cursos gratuitos permanecen abiertos y cuentan con una cuota base de{' '}
        <strong>{freeDailyTokens.toLocaleString('es-AR')} tokens/día</strong> en el Tutor Socrático IA.
      </div>
    </div>
  );
}
