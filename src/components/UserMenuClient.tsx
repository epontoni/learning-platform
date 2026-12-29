'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut, User as UserIcon } from 'lucide-react';

export function UserMenuClient({
  user,
}: {
  user: { firstName: string; role: string } | null;
}) {
  const router = useRouter();

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
    router.refresh();
  };

  if (!user) {
    return (
      <div className="hidden lg:flex items-center gap-2">
        <Link
          href="/login"
          className="px-3 py-1.5 rounded-lg text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors"
        >
          Ingresar
        </Link>
        <Link
          href="/registro"
          className="px-3 py-1.5 rounded-lg bg-[var(--border)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white text-xs font-bold transition-colors"
        >
          Crear cuenta
        </Link>
      </div>
    );
  }

  const roleBadgeLabel =
    user.role === 'ADMIN' ? 'ADMIN' : user.role === 'TEACHER' ? 'DOCENTE' : 'ESTUDIANTE';
  const roleBadgeClass =
    user.role === 'ADMIN'
      ? 'bg-[var(--accent)] text-white'
      : user.role === 'TEACHER'
        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
        : 'bg-[var(--bg-tertiary)] text-[var(--text-muted)]';

  return (
    <div className="hidden lg:flex items-center gap-2">
      <Link
        href="/perfil"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs font-bold text-[var(--text-primary)] hover:border-[var(--accent)]"
      >
        <UserIcon className="h-3.5 w-3.5 text-[var(--accent)]" />
        <span>{user.firstName}</span>
        <span className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-full ${roleBadgeClass}`}>
          {roleBadgeLabel}
        </span>
      </Link>
      <button
        type="button"
        onClick={handleLogout}
        title="Cerrar sesión"
        className="p-2 rounded-lg border border-[var(--glass-border)] text-[var(--text-muted)] hover:text-rose-500 transition-colors"
        aria-label="Cerrar sesión"
      >
        <LogOut className="h-4 w-4" />
      </button>
    </div>
  );
}
