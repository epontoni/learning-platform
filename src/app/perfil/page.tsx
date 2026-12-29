import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/session';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { getEffectiveSubscriptionWhere } from '@/lib/payments/access';
import { extractCouponFromHistory } from '@/lib/payments/mercadopago';
import { ProfileClient, type ProfileSubscription } from '@/components/ProfileClient';

const ROLE_LABELS: Record<'ADMIN' | 'TEACHER' | 'STUDENT', string> = {
  ADMIN: 'Administrador',
  TEACHER: 'Docente / Editor',
  STUDENT: 'Estudiante',
};

export default async function PerfilPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login?next=/perfil');
  }

  let initialSubscription: ProfileSubscription | null = null;
  let initialDirectorSignature: {
    directorName: string;
    directorTitle: string;
    directorSignatureUrl: string | null;
  } | null = null;

  if (isDatabaseConfigured()) {
    try {
      const now = new Date();
      const [effectiveSub, certSettings] = await Promise.all([
        prisma.subscription.findFirst({
          where: getEffectiveSubscriptionWhere(user.id, now),
          orderBy: [{ status: 'asc' }, { currentPeriodEnd: 'desc' }],
          include: {
            plan: { select: { name: true, billingInterval: true, priceCents: true } },
          },
        }),
        user.role === 'ADMIN'
          ? prisma.certificateSettings.findUnique({ where: { id: 'default' } })
          : Promise.resolve(null),
      ]);
      if (user.role === 'ADMIN') {
        initialDirectorSignature = {
          directorName: certSettings?.directorName ?? 'Prof. Emanuel Pontoni',
          directorTitle: certSettings?.directorTitle ?? 'Dirección Académica · Emanuel.P',
          directorSignatureUrl: certSettings?.directorSignatureUrl ?? null,
        };
      }
      const sub =
        effectiveSub ??
        (await prisma.subscription.findFirst({
          where: { userId: user.id },
          orderBy: { createdAt: 'desc' },
          include: {
            plan: { select: { name: true, billingInterval: true, priceCents: true } },
          },
        }));

      if (sub) {
        const { couponCode } = extractCouponFromHistory(sub.history);
        const endMs = sub.currentPeriodEnd ? sub.currentPeriodEnd.getTime() : null;
        const remainingDays =
          endMs && endMs > now.getTime()
            ? Math.max(1, Math.ceil((endMs - now.getTime()) / (24 * 60 * 60 * 1000)))
            : 0;
        const hasAutoRenewal = Boolean(sub.mpPreapprovalId);

        initialSubscription = {
          id: sub.id,
          planName: sub.plan.name,
          billingInterval: sub.plan.billingInterval,
          priceCents: sub.plan.priceCents,
          status: sub.status,
          currentPeriodStart: sub.currentPeriodStart?.toISOString() ?? null,
          currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
          cancelledAt: sub.cancelledAt?.toISOString() ?? null,
          couponCode,
          remainingDays,
          hasAutoRenewal,
        };
      }
    } catch (err) {
      console.warn('[perfil] Error loading subscription:', err);
    }
  }

  return (
    <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 py-6 sm:py-10 space-y-6 sm:space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">
          Mi perfil y privacidad
        </h1>
        <p className="text-xs text-[var(--text-muted)] mt-1">
          Perfil activo:{' '}
          <strong className="text-[var(--accent)]">
            {ROLE_LABELS[user.role] ?? user.role} ({user.role})
          </strong>
        </p>
      </div>

      <ProfileClient
        initialUser={{
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          role: user.role,
        }}
        initialSubscription={initialSubscription}
        initialDirectorSignature={initialDirectorSignature}
      />
    </div>
  );
}
