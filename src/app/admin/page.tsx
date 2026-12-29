import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/session';
import { canAccessAdmin } from '@/lib/auth/permissions';
import { AdminDashboardClient } from '@/components/AdminDashboardClient';
import { ShieldCheck } from 'lucide-react';

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login?next=/admin');
  }

  if (!canAccessAdmin(user)) {
    return (
      <div className="max-w-lg mx-auto px-6 py-20 text-center space-y-3">
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">Acceso restringido</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Esta sección requiere rol de Docente/Editor o Administrador.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6 sm:space-y-8">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
          <ShieldCheck className="h-4 w-4" />
          Administración ({user.role})
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
          Panel de Gestión y Analítica de Aprendizaje
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Gestión académica, sincronización Git → PostgreSQL, operación comercial con Mercado Pago, RBAC y telemetría de autonomía del Tutor IA.
        </p>
      </div>

      <AdminDashboardClient role={user.role === 'ADMIN' ? 'ADMIN' : 'TEACHER'} />
    </div>
  );
}
