import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';

export type AnnouncementVariant = 'PROMO' | 'ACCENT' | 'SUCCESS' | 'INFO' | 'WARNING';

export interface ActiveAnnouncementDTO {
  id: string;
  message: string;
  badgeText: string;
  couponCode: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  variant: AnnouncementVariant;
  updatedAt: string;
}

const VALID_VARIANTS = new Set<AnnouncementVariant>([
  'PROMO',
  'ACCENT',
  'SUCCESS',
  'INFO',
  'WARNING',
]);

export function normalizeAnnouncementVariant(raw?: string | null): AnnouncementVariant {
  const upper = (raw || '').toUpperCase() as AnnouncementVariant;
  return VALID_VARIANTS.has(upper) ? upper : 'PROMO';
}

/**
 * Only allows safe relative paths (starting with `/` and not `//`) or http(s) URLs.
 */
export function sanitizeAnnouncementUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function isAnnouncementVisibleNow(
  ann: { isActive: boolean; startsAt: Date | null; endsAt: Date | null },
  now: Date = new Date()
): boolean {
  if (!ann.isActive) return false;
  const nowMs = now.getTime();
  if (ann.startsAt && ann.startsAt.getTime() > nowMs) return false;
  if (ann.endsAt && ann.endsAt.getTime() <= nowMs) return false;
  return true;
}

export function computeAnnouncementStatus(
  ann: { isActive: boolean; startsAt: Date | null; endsAt: Date | null },
  now: Date = new Date()
): 'VISIBLE' | 'SCHEDULED' | 'EXPIRED' | 'DISABLED' {
  if (!ann.isActive) return 'DISABLED';
  const nowMs = now.getTime();
  if (ann.startsAt && ann.startsAt.getTime() > nowMs) return 'SCHEDULED';
  if (ann.endsAt && ann.endsAt.getTime() <= nowMs) return 'EXPIRED';
  return 'VISIBLE';
}

export async function getActiveSiteAnnouncement(): Promise<ActiveAnnouncementDTO | null> {
  if (!isDatabaseConfigured()) {
    return null;
  }

  try {
    const now = new Date();
    const record = await prisma.siteAnnouncement.findFirst({
      where: {
        isActive: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        ],
      },
      orderBy: [{ priority: 'desc' }, { updatedAt: 'desc' }],
    });

    if (!record) return null;

    return {
      id: record.id,
      message: record.message,
      badgeText: record.badgeText || '',
      couponCode: record.couponCode || null,
      ctaLabel: record.ctaLabel || null,
      ctaUrl: sanitizeAnnouncementUrl(record.ctaUrl),
      variant: normalizeAnnouncementVariant(record.variant),
      updatedAt: record.updatedAt.toISOString(),
    };
  } catch (err) {
    console.warn('[announcements] Error loading active announcement:', err);
    return null;
  }
}
