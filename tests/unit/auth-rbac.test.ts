import { describe, it, expect } from 'vitest';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import {
  canAccessAdmin,
  canManagePayments,
  canManageUsers,
  canEditContent,
} from '@/lib/auth/permissions';
import { escapeHtml, sanitizeRedirectPath, sanitizeUrl } from '@/lib/security/sanitize';
import { checkRateLimit, resetRateLimitBuckets } from '@/lib/security/rate-limit';

describe('Auth, Password & RBAC', () => {
  it('hashes and verifies passwords securely with bcrypt', async () => {
    const hash = await hashPassword('Matematica2026!');
    expect(hash).not.toBe('Matematica2026!');
    expect(await verifyPassword('Matematica2026!', hash)).toBe(true);
    expect(await verifyPassword('incorrecta', hash)).toBe(false);
  });

  it('enforces RBAC permissions correctly per role', () => {
    const admin = { role: 'ADMIN' as const };
    const teacher = { role: 'TEACHER' as const };
    const student = { role: 'STUDENT' as const };

    expect(canAccessAdmin(admin)).toBe(true);
    expect(canAccessAdmin(teacher)).toBe(true);
    expect(canAccessAdmin(student)).toBe(false);

    expect(canManageUsers(admin)).toBe(true);
    expect(canManageUsers(teacher)).toBe(false);
    expect(canManagePayments(admin)).toBe(true);
    expect(canManagePayments(teacher)).toBe(false);
    expect(canEditContent(teacher)).toBe(true);
    expect(canEditContent(student)).toBe(false);
  });

  it('sanitizes HTML, URLs and post-login redirects', () => {
    expect(escapeHtml('<script>alert("x")</script>')).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;'
    );
    expect(sanitizeUrl('javascript:alert(1)')).toBe('/');
    expect(sanitizeUrl('https://emanuelpontoni.vercel.app/')).toBe(
      'https://emanuelpontoni.vercel.app/'
    );
    expect(sanitizeRedirectPath('//evil.com')).toBe('/dashboard');
    expect(sanitizeRedirectPath('/cursos/estructuras-algebraicas')).toBe(
      '/cursos/estructuras-algebraicas'
    );
  });

  it('enforces sliding window rate limits', () => {
    resetRateLimitBuckets();
    const r1 = checkRateLimit('ip:1', 2, 1000, 100);
    const r2 = checkRateLimit('ip:1', 2, 1000, 200);
    const r3 = checkRateLimit('ip:1', 2, 1000, 300);
    const r4 = checkRateLimit('ip:1', 2, 1000, 1200);

    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(false);
    expect(r4.allowed).toBe(true);
  });
});
