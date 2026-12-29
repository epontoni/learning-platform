import crypto from 'node:crypto';

export interface VideoPlaybackPayload {
  videoId: string;
  userId: string;
  exp: number;
}

const FALLBACK_DEV_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env.AUTH_SECRET || process.env.VIDEO_SIGNING_SECRET || FALLBACK_DEV_SECRET;
}

export function signVideoPlaybackToken(params: {
  videoId: string;
  userId: string;
  ttlSeconds?: number;
}): string {
  const ttl = params.ttlSeconds ?? 600;
  const payload: VideoPlaybackPayload = {
    videoId: params.videoId,
    userId: params.userId,
    exp: Date.now() + ttl * 1000,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

export function verifyVideoPlaybackToken(
  token: string | null | undefined,
  expectedVideoId: string
): VideoPlaybackPayload | null {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<VideoPlaybackPayload>;

    if (
      typeof parsed.videoId !== 'string' ||
      typeof parsed.userId !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }

    if (parsed.videoId !== expectedVideoId) {
      return null;
    }

    if (parsed.exp <= Date.now()) {
      return null;
    }

    return parsed as VideoPlaybackPayload;
  } catch {
    return null;
  }
}
