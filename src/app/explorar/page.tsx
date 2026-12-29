import { CourseGrid } from '@/components/CourseGrid';
import { getCatalogCourses } from '@/lib/content/service';
import { getCurrentUser } from '@/lib/auth/session';
import { isDatabaseConfigured } from '@/lib/db/prisma';
import { getUserActiveSubscriptionSummary } from '@/lib/payments/access';
import { Compass, Crown } from 'lucide-react';

export default async function ExplorarPage() {
  const [courses, user] = await Promise.all([getCatalogCourses(), getCurrentUser()]);
  const activeSub =
    user && isDatabaseConfigured() ? await getUserActiveSubscriptionSummary(user.id) : null;
  const isSubscriber = Boolean(activeSub);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6 sm:space-y-8">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center space-x-2 text-[var(--accent)] bg-[var(--border)] px-3 py-1 rounded-full text-xs font-semibold">
            <Compass className="h-3.5 w-3.5" />
            <span>Explorar Catálogo</span>
          </div>
          {isSubscriber && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-200 text-xs font-extrabold">
              <Crown className="h-3.5 w-3.5 text-amber-500" />
              <span>Acceso de suscriptor activo</span>
            </div>
          )}
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-primary)]">
          Encuentra tu próximo desafío
        </h1>
        <p className="text-xs text-[var(--text-muted)] max-w-xl">
          Busca por tema, filtra por categoría o nivel de dificultad para encontrar el curso ideal para ti.
        </p>
      </div>

      <CourseGrid
        initialCourses={courses}
        initialTab="todos"
        showTabs={false}
        showFilters={true}
        isSubscriber={isSubscriber}
      />
    </div>
  );
}
