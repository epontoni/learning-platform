import crypto from 'crypto';
import { PDFDocument, StandardFonts, rgb, type PDFImage } from 'pdf-lib';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';

const MAX_SIGNATURE_BYTES = 512 * 1024; // 512 KB

export function generateCertificateCode(now: Date = new Date()): string {
  const randomHex = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `CERT-${now.getFullYear()}-${randomHex}`;
}

/**
 * Validates that a signature data URL is a genuine PNG or JPEG image <= 512 KB.
 */
export function validateSignatureDataUrl(
  raw: string | null | undefined
): { ok: true; dataUrl: string | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw.trim() === '') {
    return { ok: true, dataUrl: null };
  }
  const trimmed = raw.trim();
  const isPng = trimmed.startsWith('data:image/png;base64,');
  const isJpg = trimmed.startsWith('data:image/jpeg;base64,');
  if (!isPng && !isJpg) {
    return {
      ok: false,
      error: 'Solo se admiten imágenes PNG o JPG (máx. 500 KB).',
    };
  }
  const base64 = trimmed.slice(trimmed.indexOf(',') + 1);
  let bytes: Buffer;
  try {
    bytes = Buffer.from(base64, 'base64');
  } catch {
    return { ok: false, error: 'Imagen de firma inválida.' };
  }
  if (bytes.length === 0 || bytes.length > MAX_SIGNATURE_BYTES) {
    return {
      ok: false,
      error: 'La imagen de la firma supera el tamaño máximo permitido (500 KB).',
    };
  }
  if (isPng) {
    const validMagic =
      bytes.length >= 4 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47;
    if (!validMagic) {
      return { ok: false, error: 'El archivo no es un PNG válido.' };
    }
  } else {
    const validMagic =
      bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if (!validMagic) {
      return { ok: false, error: 'El archivo no es un JPG válido.' };
    }
  }
  return { ok: true, dataUrl: trimmed };
}

async function embedSignatureImage(
  pdfDoc: PDFDocument,
  dataUrl?: string | null
): Promise<PDFImage | null> {
  if (!dataUrl) return null;
  const check = validateSignatureDataUrl(dataUrl);
  if (!check.ok || !check.dataUrl) return null;
  const base64 = check.dataUrl.slice(check.dataUrl.indexOf(',') + 1);
  const bytes = Buffer.from(base64, 'base64');
  try {
    if (check.dataUrl.startsWith('data:image/png;base64,')) {
      return await pdfDoc.embedPng(bytes);
    }
    return await pdfDoc.embedJpg(bytes);
  } catch {
    return null;
  }
}

/**
 * Normalizes text to safe WinAnsi / Latin-1 characters supported by pdf-lib's
 * standard built-in fonts (Helvetica, TimesRoman). Preserves Spanish accents and ñ.
 */
export function toPdfWinAnsi(input: string): string {
  return input
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!word) continue;
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

export async function ensureCourseCertificateIfCompleted(userId: string, courseId: string) {
  if (!isDatabaseConfigured()) return null;

  const [existing, course, user] = await Promise.all([
    prisma.certificate.findUnique({
      where: { userId_courseId: { userId, courseId } },
      include: { course: { select: { slug: true, title: true } } },
    }),
    prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        slug: true,
        title: true,
        units: {
          select: {
            lessons: {
              where: { status: 'PUBLISHED' },
              select: { id: true },
            },
          },
        },
      },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, firstName: true, lastName: true, email: true },
    }),
  ]);

  if (existing) return existing;
  if (!course || !user) return null;

  const publishedLessonIds = course.units.flatMap((u) => u.lessons.map((l) => l.id));
  if (publishedLessonIds.length === 0) return null;

  const completedRecords = await prisma.lessonProgress.findMany({
    where: {
      userId,
      lessonId: { in: publishedLessonIds },
      isCompleted: true,
    },
    select: { lessonId: true, studyTimeSeconds: true },
  });

  if (completedRecords.length < publishedLessonIds.length) {
    return null;
  }

  const totalStudySeconds = completedRecords.reduce((acc, r) => acc + r.studyTimeSeconds, 0);
  const studyTimeMinutes = Math.round(totalStudySeconds / 60);
  const studentName = `${user.firstName} ${user.lastName}`.trim() || user.email;

  return prisma.certificate.upsert({
    where: { userId_courseId: { userId, courseId } },
    update: {},
    create: {
      code: generateCertificateCode(),
      userId,
      courseId,
      studentName,
      courseTitle: course.title,
      totalLessons: publishedLessonIds.length,
      studyTimeMinutes,
    },
    include: { course: { select: { slug: true, title: true } } },
  });
}

export async function syncUserCertificates(userId: string) {
  if (!isDatabaseConfigured()) return [];

  try {
    const completedLessons = await prisma.lessonProgress.findMany({
      where: { userId, isCompleted: true },
      select: {
        lesson: {
          select: {
            unit: { select: { courseId: true } },
          },
        },
      },
    });

    const courseIds = Array.from(new Set(completedLessons.map((p) => p.lesson.unit.courseId)));
    const existingCerts = await prisma.certificate.findMany({
      where: { userId },
      select: { courseId: true },
    });
    const issuedSet = new Set(existingCerts.map((c) => c.courseId));

    const missingCourseIds = courseIds.filter((cid) => !issuedSet.has(cid));
    if (missingCourseIds.length > 0) {
      await Promise.all(
        missingCourseIds.map((cid) => ensureCourseCertificateIfCompleted(userId, cid))
      );
    }

    return prisma.certificate.findMany({
      where: { userId },
      orderBy: { issuedAt: 'desc' },
      include: { course: { select: { slug: true, title: true } } },
    });
  } catch (err) {
    console.warn('[certificates] syncUserCertificates fallback:', err);
    return [];
  }
}

export async function renderCertificatePdf(input: {
  code: string;
  studentName: string;
  courseTitle: string;
  totalLessons: number;
  studyTimeMinutes: number;
  issuedAt: Date;
  verifyUrl: string;
  directorName?: string;
  directorTitle?: string;
  directorSignatureUrl?: string | null;
  authorName?: string | null;
  authorTitle?: string | null;
  authorSignatureUrl?: string | null;
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([841.89, 595.28]); // A4 landscape
  const { width, height } = page.getSize();

  const fontSans = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontSansBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontSerif = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const fontSerifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const fontSerifItalic = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);

  const navy = rgb(0.08, 0.16, 0.32);
  const accentBlue = rgb(0.14, 0.35, 0.68);
  const gold = rgb(0.76, 0.58, 0.22);
  const goldSoft = rgb(0.92, 0.85, 0.67);
  const ink = rgb(0.14, 0.16, 0.22);
  const muted = rgb(0.42, 0.46, 0.54);
  const ivory = rgb(0.992, 0.985, 0.965);

  // Background
  page.drawRectangle({ x: 0, y: 0, width, height, color: ivory });

  // Double decorative frame
  page.drawRectangle({
    x: 24,
    y: 24,
    width: width - 48,
    height: height - 48,
    borderColor: navy,
    borderWidth: 3.5,
  });
  page.drawRectangle({
    x: 34,
    y: 34,
    width: width - 68,
    height: height - 68,
    borderColor: gold,
    borderWidth: 1.5,
  });

  // Subtle corner accents
  const cornerSize = 18;
  const corners = [
    [34, 34],
    [width - 34 - cornerSize, 34],
    [34, height - 34 - cornerSize],
    [width - 34 - cornerSize, height - 34 - cornerSize],
  ];
  for (const [cx, cy] of corners) {
    page.drawRectangle({
      x: cx,
      y: cy,
      width: cornerSize,
      height: cornerSize,
      borderColor: gold,
      borderWidth: 1.5,
      color: goldSoft,
      opacity: 0.4,
    });
  }

  const drawCentered = (
    rawText: string,
    y: number,
    font: typeof fontSans,
    size: number,
    color = ink
  ) => {
    const safe = toPdfWinAnsi(rawText);
    const textWidth = font.widthOfTextAtSize(safe, size);
    page.drawText(safe, {
      x: (width - textWidth) / 2,
      y,
      size,
      font,
      color,
    });
  };

  // Header brand
  drawCentered('EMANUEL.P', height - 86, fontSansBold, 22, navy);
  drawCentered(
    'PLATAFORMA DE APRENDIZAJE',
    height - 106,
    fontSansBold,
    9,
    gold
  );

  // Decorative divider
  page.drawLine({
    start: { x: width / 2 - 140, y: height - 122 },
    end: { x: width / 2 + 140, y: height - 122 },
    thickness: 1,
    color: goldSoft,
  });

  // Main title
  drawCentered('CERTIFICADO DE FINALIZACIÓN', height - 166, fontSerifBold, 31, navy);
  drawCentered('Se otorga el presente reconocimiento a:', height - 202, fontSerifItalic, 15, muted);

  // Student name
  const safeStudent = toPdfWinAnsi(input.studentName);
  const nameSize = safeStudent.length > 32 ? 28 : safeStudent.length > 24 ? 34 : 40;
  drawCentered(safeStudent, height - 254, fontSerifBold, nameSize, accentBlue);

  // Underline under name
  page.drawLine({
    start: { x: 165, y: height - 266 },
    end: { x: width - 165, y: height - 266 },
    thickness: 1.2,
    color: gold,
  });

  drawCentered(
    'por haber completado satisfactoriamente el 100% de las lecciones del curso:',
    height - 296,
    fontSerif,
    13.5,
    ink
  );

  // Course title (wrapped cleanly if long)
  const safeCourse = toPdfWinAnsi(input.courseTitle);
  const courseLines = wrapText(safeCourse, 48).slice(0, 2);
  let courseY = height - 332;
  for (const line of courseLines) {
    drawCentered(line, courseY, fontSerifBold, courseLines.length > 1 ? 21 : 24, navy);
    courseY -= 26;
  }

  // Details line
  const issuedDateStr = input.issuedAt.toLocaleDateString('es-AR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const studySuffix =
    input.studyTimeMinutes > 0
      ? `  •  Tiempo registrado: ${
          input.studyTimeMinutes >= 60
            ? `${Math.floor(input.studyTimeMinutes / 60)} h ${input.studyTimeMinutes % 60} min`
            : `${input.studyTimeMinutes} min`
        }`
      : '';
  drawCentered(
    `${input.totalLessons} ${input.totalLessons === 1 ? 'lección completada' : 'lecciones completadas'}${studySuffix}`,
    courseY - 8,
    fontSans,
    10.5,
    muted
  );
  drawCentered(`Emitido el ${issuedDateStr}`, courseY - 24, fontSans, 10.5, muted);

  // Embed optional signature images
  const [directorImg, authorImg] = await Promise.all([
    embedSignatureImage(pdfDoc, input.directorSignatureUrl),
    embedSignatureImage(pdfDoc, input.authorSignatureUrl),
  ]);

  const drawSignatureBlock = (
    centerX: number,
    lineY: number,
    img: PDFImage | null,
    name: string,
    roleTitle: string
  ) => {
    const lineHalf = 102;
    if (img) {
      const maxW = 150;
      const maxH = 44;
      const scale = Math.min(maxW / img.width, maxH / img.height, 1);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      page.drawImage(img, {
        x: centerX - drawW / 2,
        y: lineY + 4,
        width: drawW,
        height: drawH,
      });
    }
    page.drawLine({
      start: { x: centerX - lineHalf, y: lineY },
      end: { x: centerX + lineHalf, y: lineY },
      thickness: 1,
      color: navy,
    });
    const safeName = toPdfWinAnsi(name);
    const nameFontSize = safeName.length > 28 ? 10.5 : 12;
    page.drawText(safeName, {
      x: centerX - fontSerifBold.widthOfTextAtSize(safeName, nameFontSize) / 2,
      y: lineY - 16,
      size: nameFontSize,
      font: fontSerifBold,
      color: navy,
    });
    const safeRole = toPdfWinAnsi(roleTitle);
    const roleFontSize = safeRole.length > 36 ? 7.8 : 8.8;
    page.drawText(safeRole, {
      x: centerX - fontSans.widthOfTextAtSize(safeRole, roleFontSize) / 2,
      y: lineY - 29,
      size: roleFontSize,
      font: fontSans,
      color: muted,
    });
  };

  const footerLineY = 118;
  const directorName = input.directorName?.trim() || 'Prof. Emanuel Pontoni';
  const directorTitle = input.directorTitle?.trim() || 'Dirección Académica · Emanuel.P';
  const hasAuthorSignature = Boolean(
    (input.authorName && input.authorName.trim().length > 0) || authorImg
  );

  if (hasAuthorSignature) {
    // Left: Course author signature
    drawSignatureBlock(
      196,
      footerLineY,
      authorImg,
      input.authorName?.trim() || 'Autor del curso',
      input.authorTitle?.trim() || 'Autor del curso'
    );
    // Right: Academic Director signature
    drawSignatureBlock(width - 196, footerLineY, directorImg, directorName, directorTitle);
  } else {
    // Left: Academic Director signature
    drawSignatureBlock(196, footerLineY, directorImg, directorName, directorTitle);
    // Right: Official code summary
    const verCenterX = width - 196;
    page.drawLine({
      start: { x: verCenterX - 102, y: footerLineY },
      end: { x: verCenterX + 102, y: footerLineY },
      thickness: 1,
      color: navy,
    });
    const codeLabel = toPdfWinAnsi(`Código: ${input.code}`);
    page.drawText(codeLabel, {
      x: verCenterX - fontSansBold.widthOfTextAtSize(codeLabel, 11) / 2,
      y: footerLineY - 16,
      size: 11,
      font: fontSansBold,
      color: navy,
    });
    const statusLabel = toPdfWinAnsi('Certificado oficial verificable');
    page.drawText(statusLabel, {
      x: verCenterX - fontSans.widthOfTextAtSize(statusLabel, 8.8) / 2,
      y: footerLineY - 29,
      size: 8.8,
      font: fontSans,
      color: muted,
    });
  }

  // Vector seal (center)
  const sealX = width / 2;
  const sealY = 114;
  page.drawCircle({
    x: sealX,
    y: sealY,
    size: 35,
    color: goldSoft,
    borderColor: gold,
    borderWidth: 2,
  });
  page.drawCircle({
    x: sealX,
    y: sealY,
    size: 28,
    borderColor: navy,
    borderWidth: 1,
  });
  const sealTop = 'VERIFICADO';
  page.drawText(sealTop, {
    x: sealX - fontSansBold.widthOfTextAtSize(sealTop, 6.6) / 2,
    y: sealY + 7,
    size: 6.6,
    font: fontSansBold,
    color: navy,
  });
  const sealMain = 'E.P';
  page.drawText(sealMain, {
    x: sealX - fontSerifBold.widthOfTextAtSize(sealMain, 14) / 2,
    y: sealY - 8,
    size: 14,
    font: fontSerifBold,
    color: navy,
  });
  const sealYear = String(input.issuedAt.getFullYear());
  page.drawText(sealYear, {
    x: sealX - fontSansBold.widthOfTextAtSize(sealYear, 7) / 2,
    y: sealY - 19,
    size: 7,
    font: fontSansBold,
    color: gold,
  });

  // Bottom full-width verification strip (NEVER truncates URL or code!)
  const footerVerifyText = toPdfWinAnsi(
    `Código: ${input.code}  •  Verificar autenticidad en: ${input.verifyUrl}`
  );
  let verifyFontSize = 8.6;
  while (
    verifyFontSize > 6.5 &&
    fontSans.widthOfTextAtSize(footerVerifyText, verifyFontSize) > width - 104
  ) {
    verifyFontSize -= 0.3;
  }
  const verifyTextWidth = fontSans.widthOfTextAtSize(footerVerifyText, verifyFontSize);
  page.drawText(footerVerifyText, {
    x: (width - verifyTextWidth) / 2,
    y: 48,
    size: verifyFontSize,
    font: fontSans,
    color: muted,
  });

  return pdfDoc.save();
}
