'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Menu,
  X,
  Home,
  BookOpen,
  Compass,
  Users,
  FlaskConical,
  CreditCard,
  ShieldCheck,
  LogOut,
  User as UserIcon,
  Crown,
} from 'lucide-react';
import type { BillingIntervalValue } from '@/lib/payments/billing-intervals';

interface NavUser {
  firstName: string;
  email: string;
  role: 'ADMIN' | 'TEACHER' | 'STUDENT';
  subscription?: {
    planName: string;
    billingInterval: BillingIntervalValue;
    isCancelledGrace: boolean;
  } | null;
}

export function HeaderNav({ user }: { user?: NavUser | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [isOpen, setIsOpen] = React.useState(false);

  const links = [
    { href: '/', label: 'Inicio', icon: Home, match: pathname === '/' },
    {
      href: user ? '/dashboard' : '/mis-cursos',
      label: user ? 'Mi Panel' : 'Mis cursos',
      icon: BookOpen,
      match:
        pathname === '/dashboard' ||
        pathname === '/mis-cursos' ||
        pathname.startsWith('/cursos/'),
    },
    { href: '/explorar', label: 'Explorar', icon: Compass, match: pathname === '/explorar' },
    {
      href: '/laboratorios',
      label: 'Laboratorios',
      icon: FlaskConical,
      match: pathname === '/laboratorios',
    },
    { href: '/planes', label: 'Planes', icon: CreditCard, match: pathname === '/planes' },
    { href: '/comunidad', label: 'Comunidad', icon: Users, match: pathname === '/comunidad' },
  ];

  const isStaff = user && (user.role === 'ADMIN' || user.role === 'TEACHER');
  const isSubscriber = Boolean(user?.subscription);

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setIsOpen(false);
    router.push('/');
    router.refresh();
  };

  return (
    <>
      {/* Desktop Navigation */}
      <nav className="hidden lg:flex items-center space-x-6">
        {links.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`pb-5 pt-5 transition-colors font-semibold text-sm whitespace-nowrap inline-flex items-center gap-1 ${
              item.match
                ? 'text-[var(--accent)] border-b-2 border-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {item.href === '/planes' && isSubscriber && (
              <Crown className="h-3.5 w-3.5 text-amber-500 shrink-0" />
            )}
            {item.href === '/planes' && isSubscriber ? 'Mi plan' : item.label}
          </Link>
        ))}
        {isStaff && (
          <Link
            href="/admin"
            className={`pb-5 pt-5 transition-colors font-bold text-sm whitespace-nowrap flex items-center gap-1 ${
              pathname.startsWith('/admin')
                ? 'text-[var(--accent)] border-b-2 border-[var(--accent)]'
                : 'text-[var(--accent)]/80 hover:text-[var(--accent)]'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            Admin
          </Link>
        )}
      </nav>

      {/* Mobile Toggle */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="lg:hidden p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]/50 transition-all"
        aria-label={isOpen ? 'Cerrar menú' : 'Abrir menú'}
      >
        {isOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
      </button>

      {/* Mobile Drawer */}
      {isOpen && (
        <>
          <div
            className="fixed inset-0 top-14 sm:top-16 bg-slate-950/30 z-40 lg:hidden"
            onClick={() => setIsOpen(false)}
            aria-hidden="true"
          />
          <div className="absolute top-14 sm:top-16 left-0 right-0 w-full max-h-[calc(100dvh-3.5rem)] overflow-y-auto bg-[var(--bg-primary)]/95 backdrop-blur-lg border-b border-[var(--glass-border)] py-4 px-4 sm:px-6 lg:hidden flex flex-col space-y-2 shadow-2xl z-50">
          {links.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setIsOpen(false)}
                className={`flex items-center px-4 py-3 rounded-xl font-semibold text-sm transition-all ${
                  item.match
                    ? 'bg-[var(--accent)]/10 text-[var(--accent)] border-l-4 border-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]/50'
                }`}
              >
                <Icon className="h-5 w-5 mr-3 shrink-0" />
                <span>{item.href === '/planes' && isSubscriber ? 'Mi plan' : item.label}</span>
                {item.href === '/planes' && isSubscriber && (
                  <Crown className="h-4 w-4 ml-2 text-amber-500 shrink-0" />
                )}
              </Link>
            );
          })}
          {isStaff && (
            <Link
              href="/admin"
              onClick={() => setIsOpen(false)}
              className="flex items-center px-4 py-3 rounded-xl font-bold text-sm text-[var(--accent)] bg-[var(--border)]"
            >
              <ShieldCheck className="h-5 w-5 mr-3 shrink-0" />
              Panel Admin
            </Link>
          )}
          <div className="border-t border-[var(--glass-border)] pt-3 flex flex-col gap-2">
            {user ? (
              <>
                <Link
                  href="/perfil"
                  onClick={() => setIsOpen(false)}
                  className={`flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold ${
                    isSubscriber
                      ? 'border border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200'
                      : 'text-[var(--text-primary)] bg-[var(--bg-secondary)]'
                  }`}
                >
                  <span className="flex items-center min-w-0 truncate">
                    {isSubscriber ? (
                      <Crown className="h-4 w-4 mr-2 text-amber-500 shrink-0" />
                    ) : (
                      <UserIcon className="h-4 w-4 mr-2 shrink-0" />
                    )}
                    <span className="truncate">
                      {user.firstName} ({user.email})
                    </span>
                  </span>
                  {isSubscriber && (
                    <span className="shrink-0 text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-amber-600 text-white">
                      PRO
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-rose-600 bg-rose-500/10"
                >
                  <LogOut className="h-4 w-4" />
                  Cerrar sesión
                </button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/login"
                  onClick={() => setIsOpen(false)}
                  className="text-center px-4 py-2.5 rounded-xl border border-[var(--glass-border)] text-sm font-bold"
                >
                  Ingresar
                </Link>
                <Link
                  href="/registro"
                  onClick={() => setIsOpen(false)}
                  className="text-center px-4 py-2.5 rounded-xl bg-[var(--accent)] text-white text-sm font-bold"
                >
                  Crear cuenta
                </Link>
              </div>
            )}
          </div>
        </div>
        </>
      )}
    </>
  );
}
