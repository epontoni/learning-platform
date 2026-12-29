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

  return (
    <div
      role="region"
      aria-label="Anuncio de la plataforma"
      className={`relative w-full ${barClass} px-4 py-2 text-xs shadow-sm`}
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 pr-7 text-center">
        {announcement.badgeText ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider backdrop-blur-sm">
            <Megaphone className="h-3 w-3 shrink-0" />
            {announcement.badgeText}
          </span>
        ) : (
          <Megaphone className="h-3.5 w-3.5 shrink-0 opacity-90 hidden sm:inline" />
        )}

        <span className="font-semibold leading-snug">{announcement.message}</span>

        {announcement.couponCode && (
          <button
            type="button"
            onClick={() => void handleCopyCoupon()}
            title="Copiar código de descuento"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/40 bg-black/20 hover:bg-black/30 px-2.5 py-0.5 font-mono text-[11px] font-extrabold tracking-wide transition-colors"
          >
            <span>{announcement.couponCode}</span>
            {copied ? (
              <Check className="h-3 w-3 text-emerald-200" />
            ) : (
              <Copy className="h-3 w-3 opacity-85" />
            )}
          </button>
        )}

        {hasCta && announcement.ctaUrl && (
          isInternalUrl ? (
            <Link
              href={announcement.ctaUrl}
              className="inline-flex items-center gap-1 rounded-full bg-white text-slate-900 hover:bg-white/90 px-3 py-0.5 text-[11px] font-extrabold transition-colors"
            >
              <span>{announcement.ctaLabel}</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          ) : (
            <a
              href={announcement.ctaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full bg-white text-slate-900 hover:bg-white/90 px-3 py-0.5 text-[11px] font-extrabold transition-colors"
            >
              <span>{announcement.ctaLabel}</span>
              <ArrowRight className="h-3 w-3" />
            </a>
          )
        )}
      </div>

      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Cerrar notificación"
        title={previewMode ? 'En la web real el usuario podrá cerrar este anuncio' : 'Cerrar notificación'}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 hover:bg-white/20 transition-colors"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
