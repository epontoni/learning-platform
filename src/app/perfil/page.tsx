import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/session';
import { ProfileClient } from '@/components/ProfileClient';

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

  return (
    <div className="max-w-3xl mx-auto w-full px-6 py-10 space-y-8">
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
      />
    </div>
  );
}
