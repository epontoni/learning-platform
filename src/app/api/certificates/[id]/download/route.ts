import { NextResponse } from 'next/server';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';
import { getCurrentUser } from '@/lib/auth/session';
import { getAppBaseUrl } from '@/lib/auth/email';
import { renderCertificatePdf } from '@/lib/learning/certificates';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Base de datos no configurada.' }, { status: 503 });
  }

  const { id } = await context.params;
  const [cert, settings] = await Promise.all([
    prisma.certificate.findUnique({
      where: { id },
      include: {
        course: {
          select: {
            slug: true,
            authorSignatureName: true,
            authorSignatureTitle: true,
            authorSignatureUrl: true,
            authors: {
              orderBy: [{ role: 'desc' }, { createdAt: 'asc' }],
              take: 1,
              include: {
                user: { select: { firstName: true, lastName: true } },
              },
            },
          },
        },
      },
    }),
    prisma.certificateSettings.findUnique({ where: { id: 'default' } }),
  ]);

  if (!cert) {
    return NextResponse.json({ error: 'Certificado no encontrado.' }, { status: 404 });
  }

  if (cert.userId !== user.id && user.role !== 'ADMIN') {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 403 });
  }

  try {
    const baseUrl = getAppBaseUrl().replace(/\/+$/, '');
    const verifyUrl = `${baseUrl}/certificados/${cert.code}`;
    const ownerAuthor = cert.course.authors[0]?.user;
    const ownerFallbackName = ownerAuthor
      ? `${ownerAuthor.firstName} ${ownerAuthor.lastName}`.trim()
      : null;

    const pdfBytes = await renderCertificatePdf({
      code: cert.code,
      studentName: cert.studentName,
      courseTitle: cert.courseTitle,
      totalLessons: cert.totalLessons,
      studyTimeMinutes: cert.studyTimeMinutes,
      issuedAt: cert.issuedAt,
      verifyUrl,
      directorName: settings?.directorName ?? 'Prof. Emanuel Pontoni',
      directorTitle: settings?.directorTitle ?? 'Dirección Académica · Emanuel.P',
      directorSignatureUrl: settings?.directorSignatureUrl ?? null,
      authorName:
        cert.course.authorSignatureName ||
        (cert.course.authorSignatureUrl ? ownerFallbackName : null),
      authorTitle: cert.course.authorSignatureTitle ?? null,
      authorSignatureUrl: cert.course.authorSignatureUrl ?? null,
    });

    const safeSlug = cert.course.slug.replace(/[^a-z0-9-_]/gi, '-');
    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="Certificado-EmanuelP-${safeSlug}.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    console.error('[api/certificates/download]', err);
    return NextResponse.json(
      { error: 'No se pudo generar el PDF del certificado.' },
      { status: 500 }
    );
  }
}
