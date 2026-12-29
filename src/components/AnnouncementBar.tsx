'use client';

import * as React from 'react';
import Link from 'next/link';
import { X, Copy, Check, Megaphone, ArrowRight } from 'lucide-react';
import type { ActiveAnnouncementDTO, AnnouncementVariant } from '@/lib/announcements';

const VARIANT_CLASSES: Record<AnnouncementVariant, string> = {
  PROMO: 'bg-gradient-to-r from-amber-500 via-amber-600 to-orange-500 text-white',
  ACCENT: 'bg-[var(--accent)] text-white',
  SUCCESS: 'bg-emerald-600 text-white',
  INFO: 'bg-sky-600 text-white',
  WARNING: 'bg-rose-600 text-white',
};

const listeners = new Set<() => void>();
function subscribe(callback: () => void) {
  listeners.add(callback);
  const onStorage = () => callback();
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener('storage', onStorage);
  };
}

function notifyDismissChange() {
  for (const listener of listeners) {
    listener();
  }
}

export function AnnouncementBar({
  announcement,
  previewMode = false,
}: {
  announcement: ActiveAnnouncementDTO;
  previewMode?: boolean;
}) {
  const dismissKey = `emanuelp_announcement_dismissed_${announcement.id}_${announcement.updatedAt}`;
  const [copied, setCopied] = React.useState(false);

  const isDismissed = React.useSyncExternalStore(
    subscribe,
    () => {
      if (previewMode) return false;
      try {
        return window.localStorage.getItem(dismissKey) === '1';
      } catch {
        return false;
      }
    },
    () => false
  );

  if (!previewMode && isDismissed) {
    return null;
  }

  const handleDismiss = () => {
    if (previewMode) return;
    try {
      window.localStorage.setItem(dismissKey, '1');
    } catch {
      // Ignore storage quota errors
    }
    notifyDismissChange();
  };

  const handleCopyCoupon = async () => {
    if (!announcement.couponCode) return;
    try {
      await navigator.clipboard.writeText(announcement.couponCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const barClass = VARIANT_CLASSES[announcement.variant] ?? VARIANT_CLASSES.PROMO;
  const hasCta = Boolean(announcement.ctaLabel && announcement.ctaUrl);
  const isInternalUrl = Boolean(
    announcement.ctaUrl && announcement.ctaUrl.startsWith('/') && !announcement.ctaUrl.startsWith('//')
  );

  const totalChars =
    (announcement.badgeText?.length ?? 0) +
    announcement.message.length +
    (announcement.couponCode?.length ?? 0) +
    (announcement.ctaLabel?.length ?? 0);
  const marqueeDurationSec = Math.max(14, Math.min(34, Math.round(totalChars * 0.24)));

  const renderBadge = () =>
    announcement.badgeText ? (
      <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider backdrop-blur-sm shrink-0">
        <Megaphone className="h-3 w-3 shrink-0" />
        {announcement.badgeText}
      </span>
    ) : (
      <Megaphone className="h-3.5 w-3.5 shrink-0 opacity-90" />
    );

  const renderCoupon = (isClone = false) =>
    announcement.couponCode ? (
      <button
        type="button"
        onClick={() => void handleCopyCoupon()}
        tabIndex={isClone ? -1 : undefined}
        title="Copiar código de descuento"
        className="inline-flex items-center gap-1.5 rounded-lg border border-white/40 bg-black/20 hover:bg-black/30 px-2.5 py-0.5 font-mono text-[11px] font-extrabold tracking-wide transition-colors shrink-0"
      >
        <span>{announcement.couponCode}</span>
        {copied ? (
          <Check className="h-3 w-3 text-emerald-200" />
        ) : (
          <Copy className="h-3 w-3 opacity-85" />
        )}
      </button>
    ) : null;

  const renderCta = (isClone = false) => {
    if (!hasCta || !announcement.ctaUrl) return null;
    const className =
      'inline-flex items-center gap-1 rounded-full bg-white text-slate-900 hover:bg-white/90 px-3 py-0.5 text-[11px] font-extrabold transition-colors shrink-0';
    return isInternalUrl ? (
      <Link href={announcement.ctaUrl} tabIndex={isClone ? -1 : undefined} className={className}>
        <span>{announcement.ctaLabel}</span>
        <ArrowRight className="h-3 w-3" />
      </Link>
    ) : (
      <a
        href={announcement.ctaUrl}
        target="_blank"
        rel="noopener noreferrer"
        tabIndex={isClone ? -1 : undefined}
        className={className}
      >
        <span>{announcement.ctaLabel}</span>
        <ArrowRight className="h-3 w-3" />
      </a>
    );
  };

  const renderMarqueeItem = (isClone: boolean) => (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap pr-8 shrink-0">
      {renderBadge()}
      <span className="font-semibold leading-none">{announcement.message}</span>
      {renderCoupon(isClone)}
      {renderCta(isClone)}
      <span aria-hidden="true" className="opacity-50 font-bold pl-2">
        •
      </span>
    </span>
  );

  return (
    <div
      role="region"
      aria-label="Anuncio de la plataforma"
      className={`relative w-full ${barClass} text-xs shadow-sm overflow-hidden`}
    >
      {/* Mobile compact single-line LED marquee */}
      <div className="relative flex md:hidden items-center h-9 pl-2 pr-9 overflow-hidden">
        <div className="announcement-marquee-wrapper announcement-marquee-mask w-full overflow-hidden">
          <div
            className="announcement-marquee-track"
            style={{ ['--marquee-duration' as string]: `${marqueeDurationSec}s` } as React.CSSProperties}
          >
            {renderMarqueeItem(false)}
            <span className="announcement-marquee-clone inline-flex items-center" aria-hidden="true">
              {renderMarqueeItem(true)}
            </span>
          </div>
        </div>
      </div>

      {/* Desktop centered banner */}
      <div className="hidden md:flex max-w-7xl mx-auto px-4 py-2 flex-wrap items-center justify-center gap-x-3 gap-y-1.5 pr-10 text-center">
        {renderBadge()}
        <span className="font-semibold leading-snug">{announcement.message}</span>
        {renderCoupon(false)}
        {renderCta(false)}
      </div>

      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Cerrar notificación"
        title={previewMode ? 'En la web real el usuario podrá cerrar este anuncio' : 'Cerrar notificación'}
        className="absolute right-1.5 md:right-2.5 top-1/2 -translate-y-1/2 z-10 rounded-full p-1 bg-black/15 hover:bg-black/25 backdrop-blur-sm transition-colors"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
