import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { verifyVideoPlaybackToken } from '@/lib/media/video-token';
import {
  getVercelBlobVideo,
  openLocalVideoStream,
  statLocalVideo,
} from '@/lib/media/video-storage';

function buildProtectedHeaders(mimeType: string, extra?: Record<string, string>): Headers {
  const headers = new Headers({
    'Content-Type': mimeType,
    'Content-Disposition': 'inline',
    'Cache-Control': 'private, no-store, max-age=0',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
  });
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      headers.set(k, v);
    }
  }
  return headers;
}

function isAllowedOriginRequest(req: Request): boolean {
  const fetchSite = req.headers.get('sec-fetch-site');
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return false;
  }

  const referer = req.headers.get('referer');
  if (referer) {
    try {
      const refHost = new URL(referer).host.toLowerCase();
      const reqHost = (req.headers.get('host') || new URL(req.url).host).toLowerCase();
      if (refHost && reqHost && refHost !== reqHost) {
        return false;
      }
    } catch {
      return false;
    }
  }

  return true;
}

export async function GET(
  req: Request,
  context: { params: Promise<{ videoId: string }> }
) {
  if (!isAllowedOriginRequest(req)) {
    return NextResponse.json(
      { error: 'Reproducción no permitida fuera de la plataforma.' },
      { status: 403 }
    );
  }

  const { videoId } = await context.params;
  const { searchParams } = new URL(req.url);
  const token = searchParams.get('token');

  const payload = verifyVideoPlaybackToken(token, videoId);
  if (!payload) {
    return NextResponse.json(
      { error: 'Enlace de reproducción inválido o vencido.' },
      { status: 403 }
    );
  }

  const video = await prisma.lessonVideo.findUnique({
    where: { id: videoId },
    select: { id: true, storageProvider: true, storageKey: true, mimeType: true },
  });

  if (!video) {
    return NextResponse.json({ error: 'Video no encontrado.' }, { status: 404 });
  }

  if (video.storageProvider === 'VERCEL_BLOB') {
    const blobResult = await getVercelBlobVideo(video.storageKey);
    if (!blobResult || blobResult.statusCode !== 200 || !blobResult.stream) {
      return NextResponse.json({ error: 'Archivo de video no disponible.' }, { status: 404 });
    }
    return new Response(blobResult.stream, {
      status: 200,
      headers: buildProtectedHeaders(video.mimeType || 'video/mp4'),
    });
  }

  const stat = await statLocalVideo(video.storageKey);
  if (!stat) {
    return NextResponse.json({ error: 'Archivo de video no disponible.' }, { status: 404 });
  }

  const fileSize = stat.size;
  const rangeHeader = req.headers.get('range');

  if (rangeHeader) {
    const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
    if (match) {
      const start = match[1] ? Number.parseInt(match[1], 10) : 0;
      const requestedEnd = match[2] ? Number.parseInt(match[2], 10) : fileSize - 1;
      const end = Math.min(requestedEnd, fileSize - 1);

      if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || start > end || start >= fileSize) {
        return new Response(null, {
          status: 416,
          headers: buildProtectedHeaders(video.mimeType, {
            'Content-Range': `bytes */${fileSize}`,
          }),
        });
      }

      const chunkSize = end - start + 1;
      const stream = openLocalVideoStream(stat.filePath, start, end);
      return new Response(stream, {
        status: 206,
        headers: buildProtectedHeaders(video.mimeType, {
          'Content-Range': `bytes ${start}-${end}/${fileSize}`,
          'Content-Length': String(chunkSize),
        }),
      });
    }
  }

  const fullStream = openLocalVideoStream(stat.filePath, 0, Math.max(0, fileSize - 1));
  return new Response(fullStream, {
    status: 200,
    headers: buildProtectedHeaders(video.mimeType, {
      'Content-Length': String(fileSize),
    }),
  });
}
