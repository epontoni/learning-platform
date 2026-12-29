import { describe, it, expect } from 'vitest';
import {
  sanitizeAnnouncementUrl,
  isAnnouncementVisibleNow,
  computeAnnouncementStatus,
} from '@/lib/announcements';

describe('Site Announcements Helpers', () => {
  it('sanitizes internal and external URLs safely', () => {
    expect(sanitizeAnnouncementUrl('/planes')).toBe('/planes');
    expect(sanitizeAnnouncementUrl('/cursos/algebra?tab=1')).toBe('/cursos/algebra?tab=1');
    expect(sanitizeAnnouncementUrl('https://emanuelpontoni.vercel.app/planes')).toBe(
      'https://emanuelpontoni.vercel.app/planes'
    );
    expect(sanitizeAnnouncementUrl('//evil.example/phish')).toBeNull();
    expect(sanitizeAnnouncementUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeAnnouncementUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeAnnouncementUrl('   ')).toBeNull();
  });

  it('evaluates scheduling window and active status deterministically', () => {
    const now = new Date('2026-12-29T12:00:00.000Z');
    const past = new Date('2026-12-28T12:00:00.000Z');
    const future = new Date('2026-12-30T12:00:00.000Z');

    expect(
      isAnnouncementVisibleNow({ isActive: true, startsAt: null, endsAt: null }, now)
    ).toBe(true);
    expect(
      computeAnnouncementStatus({ isActive: true, startsAt: null, endsAt: null }, now)
    ).toBe('VISIBLE');

    expect(
      isAnnouncementVisibleNow({ isActive: false, startsAt: null, endsAt: null }, now)
    ).toBe(false);
    expect(
      computeAnnouncementStatus({ isActive: false, startsAt: null, endsAt: null }, now)
    ).toBe('DISABLED');

    expect(
      isAnnouncementVisibleNow({ isActive: true, startsAt: future, endsAt: null }, now)
    ).toBe(false);
    expect(
      computeAnnouncementStatus({ isActive: true, startsAt: future, endsAt: null }, now)
    ).toBe('SCHEDULED');

    expect(
      isAnnouncementVisibleNow({ isActive: true, startsAt: null, endsAt: past }, now)
    ).toBe(false);
    expect(
      computeAnnouncementStatus({ isActive: true, startsAt: null, endsAt: past }, now)
    ).toBe('EXPIRED');

    expect(
      isAnnouncementVisibleNow({ isActive: true, startsAt: past, endsAt: future }, now)
    ).toBe(true);
  });
});
