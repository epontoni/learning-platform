import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { SubscribeButton } from '@/components/SubscribeButton';
import { Check, Sparkles } from 'lucide-react';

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

  if (isDatabaseConfigured()) {
    try {
      const [dbPlans, tutorCfg] = await Promise.all([
        prisma.plan.findMany({ orderBy: { billingInterval: 'asc' } }),
        prisma.tutorConfig.findUnique({ where: { id: 'default' } }),
      ]);
      if (tutorCfg?.defaultDailyTokenLimit) {
        freeDailyTokens = tutorCfg.defaultDailyTokenLimit;
      }
      plans = dbPlans.map((p) => ({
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
      }));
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
    <div className="max-w-5xl mx-auto px-6 py-12 space-y-10">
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

      {plans.length === 0 ? (
        <div className="bg-[var(--bg-secondary)] border border-dashed border-[var(--glass-border)] rounded-3xl p-10 text-center space-y-2">
          <p className="text-sm font-bold text-[var(--text-primary)]">
            Los planes de suscripción aún no fueron configurados.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {plans.map((plan) => {
            const enabled = plan.isActive && plan.priceCents > 0;
            const isAnnual = plan.billingInterval === 'ANNUAL';
            const monthlyEquivalentCents = isAnnual ? Math.round(plan.priceCents / 12) : plan.priceCents;
            const monthlyPlan = plans.find((p) => p.billingInterval === 'MONTHLY' && p.priceCents > 0);
            const annualSavingsCents =
              isAnnual && monthlyPlan ? monthlyPlan.priceCents * 12 - plan.priceCents : 0;
            const annualSavingsPct =
              isAnnual && monthlyPlan && annualSavingsCents > 0
                ? Math.round((annualSavingsCents / (monthlyPlan.priceCents * 12)) * 100)
                : 0;
            return (
              <div
                key={plan.id}
                className={`bg-[var(--bg-secondary)] rounded-3xl p-8 flex flex-col justify-between space-y-6 border ${
                  isAnnual ? 'border-[var(--accent)] shadow-lg shadow-[var(--accent)]/10' : 'border-[var(--glass-border)]'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
                      {isAnnual ? 'Anual' : 'Mensual'}
                    </span>
                    <div className="flex items-center gap-2">
                      {isAnnual && annualSavingsCents > 0 && (
                        <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold">
                          Ahorrás {formatARS(annualSavingsCents)}/año · {annualSavingsPct}% OFF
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
                          {isAnnual ? 'ARS / año' : 'ARS / mes'}
                        </span>
                      )}
                    </div>
                    {isAnnual && plan.priceCents > 0 && (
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

                <SubscribeButton
                  planSlug={plan.slug}
                  enabled={enabled}
                  priceCents={plan.priceCents}
                  currency={plan.currency}
                />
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
