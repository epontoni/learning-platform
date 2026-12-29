import crypto from 'crypto';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';

export function generateCertificateCode(now: Date = new Date()): string {
  const randomHex = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `EP-${now.getFullYear()}-${randomHex}`;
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
  drawCentered('EMANUEL.P', height - 88, fontSansBold, 22, navy);
  drawCentered(
    'PLATAFORMA UNIVERSITARIA DE APRENDIZAJE MATEMÁTICO',
    height - 108,
    fontSansBold,
    9,
    gold
  );

  // Decorative divider
  page.drawLine({
    start: { x: width / 2 - 140, y: height - 124 },
    end: { x: width / 2 + 140, y: height - 124 },
    thickness: 1,
    color: goldSoft,
  });

  // Main title
  drawCentered('CERTIFICADO DE FINALIZACIÓN', height - 170, fontSerifBold, 31, navy);
  drawCentered('Se otorga el presente reconocimiento a:', height - 208, fontSerifItalic, 15, muted);

  // Student name
  const safeStudent = toPdfWinAnsi(input.studentName);
  const nameSize = safeStudent.length > 32 ? 28 : safeStudent.length > 24 ? 34 : 40;
  drawCentered(safeStudent, height - 262, fontSerifBold, nameSize, accentBlue);

  // Underline under name
  page.drawLine({
    start: { x: 165, y: height - 274 },
    end: { x: width - 165, y: height - 274 },
    thickness: 1.2,
    color: gold,
  });

  drawCentered(
    'por haber completado satisfactoriamente el 100% de las lecciones del curso universitario:',
    height - 306,
    fontSerif,
    13.5,
    ink
  );

  // Course title (wrapped cleanly if long)
  const safeCourse = toPdfWinAnsi(input.courseTitle);
  const courseLines = wrapText(safeCourse, 48).slice(0, 2);
  let courseY = height - 344;
  for (const line of courseLines) {
    drawCentered(line, courseY, fontSerifBold, courseLines.length > 1 ? 21 : 24, navy);
    courseY -= 28;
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
    courseY - 10,
    fontSans,
    11,
    muted
  );
  drawCentered(`Emitido el ${issuedDateStr}`, courseY - 28, fontSans, 11, muted);

  // Footer: Signature (left), Seal (center), Verification (right)
  const footerLineY = 104;

  // Signature block
  page.drawLine({
    start: { x: 96, y: footerLineY },
    end: { x: 296, y: footerLineY },
    thickness: 1,
    color: navy,
  });
  const sigName = toPdfWinAnsi('Prof. Emanuel Pontoni');
  page.drawText(sigName, {
    x: 196 - fontSerifBold.widthOfTextAtSize(sigName, 12.5) / 2,
    y: footerLineY - 18,
    size: 12.5,
    font: fontSerifBold,
    color: navy,
  });
  const sigRole = toPdfWinAnsi('Dirección Académica · Emanuel.P');
  page.drawText(sigRole, {
    x: 196 - fontSans.widthOfTextAtSize(sigRole, 9) / 2,
    y: footerLineY - 32,
    size: 9,
    font: fontSans,
    color: muted,
  });

  // Vector seal
  const sealX = width / 2;
  const sealY = 98;
  page.drawCircle({
    x: sealX,
    y: sealY,
    size: 36,
    color: goldSoft,
    borderColor: gold,
    borderWidth: 2,
  });
  page.drawCircle({
    x: sealX,
    y: sealY,
    size: 29,
    borderColor: navy,
    borderWidth: 1,
  });
  const sealTop = 'VERIFICADO';
  page.drawText(sealTop, {
    x: sealX - fontSansBold.widthOfTextAtSize(sealTop, 6.8) / 2,
    y: sealY + 7,
    size: 6.8,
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

  // Verification block
  const verX = width - 296;
  page.drawLine({
    start: { x: verX, y: footerLineY },
    end: { x: verX + 200, y: footerLineY },
    thickness: 1,
    color: navy,
  });
  const codeText = toPdfWinAnsi(`Código: ${input.code}`);
  page.drawText(codeText, {
    x: verX + 100 - fontSansBold.widthOfTextAtSize(codeText, 10) / 2,
    y: footerLineY - 18,
    size: 10,
    font: fontSansBold,
    color: navy,
  });
  const safeUrl = toPdfWinAnsi(input.verifyUrl);
  const urlDisplay = safeUrl.length > 42 ? `${safeUrl.slice(0, 42)}...` : safeUrl;
  page.drawText(urlDisplay, {
    x: verX + 100 - fontSans.widthOfTextAtSize(urlDisplay, 7.5) / 2,
    y: footerLineY - 32,
    size: 7.5,
    font: fontSans,
    color: muted,
  });

  return pdfDoc.save();
}
