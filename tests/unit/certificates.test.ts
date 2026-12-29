import { describe, it, expect } from 'vitest';
import {
  generateCertificateCode,
  toPdfWinAnsi,
  renderCertificatePdf,
} from '@/lib/learning/certificates';

describe('Course Certificates & PDF Generation', () => {
  it('generates verifiable certificate codes in EP-YYYY-XXXXXXXX format', () => {
    const code = generateCertificateCode(new Date('2026-12-29T12:00:00Z'));
    expect(code).toMatch(/^EP-2026-[0-9A-F]{8}$/);
  });

  it('normalizes Spanish text safely for WinAnsi standard PDF fonts', () => {
    expect(toPdfWinAnsi('Álgebra y Geometría — Año 2026 🎓')).toBe(
      'Álgebra y Geometría - Año 2026'
    );
    expect(toPdfWinAnsi('Demostración “rigurosa”…')).toBe('Demostración "rigurosa"...');
  });

  it('renders a valid PDF buffer starting with %PDF-', async () => {
    const pdfBytes = await renderCertificatePdf({
      code: 'EP-2026-AABBCCDD',
      studentName: 'María José Núñez',
      courseTitle: 'Estructuras Algebraicas y Teoría de Grupos',
      totalLessons: 18,
      studyTimeMinutes: 325,
      issuedAt: new Date('2026-12-29T12:00:00Z'),
      verifyUrl: 'https://emanuelpontoni.vercel.app/certificados/EP-2026-AABBCCDD',
    });

    expect(pdfBytes.byteLength).toBeGreaterThan(1000);
    const header = Buffer.from(pdfBytes.slice(0, 5)).toString('ascii');
    expect(header).toBe('%PDF-');
  });
});
