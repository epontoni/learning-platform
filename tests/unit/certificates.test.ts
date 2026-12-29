import { describe, it, expect } from 'vitest';
import {
  generateCertificateCode,
  toPdfWinAnsi,
  validateSignatureDataUrl,
  renderCertificatePdf,
} from '@/lib/learning/certificates';

const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('Course Certificates & PDF Generation', () => {
  it('generates verifiable certificate codes in CERT-YYYY-XXXXXXXX format', () => {
    const code = generateCertificateCode(new Date('2026-12-29T12:00:00Z'));
    expect(code).toMatch(/^CERT-2026-[0-9A-F]{8}$/);
  });

  it('normalizes Spanish text safely for WinAnsi standard PDF fonts', () => {
    expect(toPdfWinAnsi('Álgebra y Geometría — Año 2026 🎓')).toBe(
      'Álgebra y Geometría - Año 2026'
    );
    expect(toPdfWinAnsi('Demostración “rigurosa”…')).toBe('Demostración "rigurosa"...');
  });

  it('validates signature image data URLs strictly (PNG/JPG only)', () => {
    expect(validateSignatureDataUrl(null)).toEqual({ ok: true, dataUrl: null });
    expect(validateSignatureDataUrl('')).toEqual({ ok: true, dataUrl: null });
    expect(validateSignatureDataUrl(TINY_PNG_DATA_URL).ok).toBe(true);
    expect(validateSignatureDataUrl('data:image/svg+xml;base64,PHN2Zz4=').ok).toBe(false);
    expect(validateSignatureDataUrl('data:image/png;base64,NOTAPNG').ok).toBe(false);
  });

  it('renders a valid PDF buffer with dual signatures and full verification URL', async () => {
    const pdfBytes = await renderCertificatePdf({
      code: 'CERT-2026-46038851',
      studentName: 'María José Núñez',
      courseTitle: 'Estructuras Algebraicas y Teoría de Grupos',
      totalLessons: 18,
      studyTimeMinutes: 325,
      issuedAt: new Date('2026-12-29T12:00:00Z'),
      verifyUrl: 'https://emanuelpontoni.vercel.app/certificados/CERT-2026-46038851',
      directorName: 'Prof. Emanuel Pontoni',
      directorTitle: 'Dirección Académica · Emanuel.P',
      directorSignatureUrl: TINY_PNG_DATA_URL,
      authorName: 'Prof. Juan Pérez',
      authorTitle: 'Autor del curso',
      authorSignatureUrl: TINY_PNG_DATA_URL,
    });

    expect(pdfBytes.byteLength).toBeGreaterThan(1500);
    const header = Buffer.from(pdfBytes.slice(0, 5)).toString('ascii');
    expect(header).toBe('%PDF-');
  });
});
