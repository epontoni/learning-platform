import type { Metadata } from 'next';
import './globals.css';
import { Providers } from './providers';
import { ThemeToggle } from '@/components/ThemeToggle';
import { HeaderNav } from '@/components/HeaderNav';
import { UserMenuClient } from '@/components/UserMenuClient';
import { AnnouncementBar } from '@/components/AnnouncementBar';
import { getCurrentUser } from '@/lib/auth/session';
import { isDatabaseConfigured } from '@/lib/db/prisma';
import { getUserActiveSubscriptionSummary } from '@/lib/payments/access';
import { getActiveSiteAnnouncement } from '@/lib/announcements';
import Link from 'next/link';
import { Heart } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Emanuel.P | Plataforma Inteligente de Aprendizaje Matemático Universitario',
  description:
    'Aprende matemáticas universitarias con rigor lógico, laboratorios interactivos, seguimiento por competencias y un tutor IA socrático.',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [user, activeAnnouncement] = await Promise.all([
    getCurrentUser(),
    getActiveSiteAnnouncement(),
  ]);
  const activeSub =
    user && isDatabaseConfigured()
      ? await getUserActiveSubscriptionSummary(user.id)
      : null;
  const navSub = activeSub
    ? {
        planName: activeSub.planName,
        billingInterval: activeSub.billingInterval,
        isCancelledGrace: activeSub.isCancelledGrace,
      }
    : null;
  const navUser = user
    ? {
        firstName: user.firstName,
        email: user.email,
        role: user.role,
        subscription: navSub,
      }
    : null;

  return (
    <html lang="es" suppressHydrationWarning className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)] transition-colors duration-300">
        <Providers>
          {activeAnnouncement && <AnnouncementBar announcement={activeAnnouncement} />}
          <header className="sticky top-0 z-40 w-full bg-[var(--glass-bg)] border-b border-[var(--glass-border)] backdrop-blur-md">
            <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
              <div className="flex items-center space-x-2.5 sm:space-x-6 lg:space-x-8 min-w-0">
                <Link href="/" className="logo text-lg sm:text-xl font-extrabold tracking-tight shrink-0">
                  Emanuel<span className="text-[var(--accent)]">.P</span>
                </Link>
                <HeaderNav user={navUser} />
              </div>
              <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
                <ThemeToggle />
                <UserMenuClient user={navUser} />
                <a
                  href="https://link.mercadopago.com.ar/emanuelpontoni"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="relative group inline-flex items-center space-x-2 px-2.5 sm:px-3.5 py-2 bg-gradient-to-r from-[var(--accent)] to-[#009EE3] text-white text-xs font-extrabold rounded-xl border border-[var(--glass-border)] shadow-md hover:shadow-lg transition-all duration-300"
                >
                  <Heart className="h-3.5 w-3.5 fill-white text-white group-hover:animate-heartbeat shrink-0" />
                  <span className="hidden sm:inline">Apoyar</span>
                </a>
              </div>
            </div>
          </header>

          <main className="flex-1 flex flex-col">{children}</main>

          <footer className="border-t border-[var(--glass-border)] bg-[var(--bg-secondary)]/50 py-8 text-center text-xs text-[var(--text-muted)]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
              <p>© {new Date().getFullYear()} Emanuel.P. Plataforma de Aprendizaje Matemático.</p>
              <div className="flex flex-wrap justify-center items-center gap-3">
                <Link href="/privacidad" className="hover:underline hover:text-[var(--accent)]">
                  Privacidad (Ley 25.326)
                </Link>
                <span>•</span>
                <a
                  href="https://epontoni.github.io"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline hover:text-[var(--accent)]"
                >
                  Portafolio
                </a>
                <span>•</span>
                <span className="font-semibold text-[var(--text-secondary)]">
                  Profesor de Matemática &amp; Desarrollador Full-Stack
                </span>
              </div>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
