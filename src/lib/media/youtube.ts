const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Extracts and validates an 11-character YouTube video ID from:
 * - https://www.youtube.com/watch?v=VIDEO_ID
 * - https://youtu.be/VIDEO_ID
 * - https://www.youtube.com/embed/VIDEO_ID
 * - https://www.youtube-nocookie.com/embed/VIDEO_ID
 * - https://www.youtube.com/shorts/VIDEO_ID
 * - VIDEO_ID (raw 11-char ID)
 */
export function extractYouTubeId(input: string): string | null {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  let candidate: string | null = null;

  if (host === 'youtu.be') {
    candidate = url.pathname.replace(/^\/+/, '').split('/')[0] || null;
  } else if (
    host === 'youtube.com' ||
    host === 'www.youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'youtube-nocookie.com' ||
    host === 'www.youtube-nocookie.com'
  ) {
    if (url.pathname === '/watch') {
      candidate = url.searchParams.get('v');
    } else if (url.pathname.startsWith('/embed/')) {
      candidate = url.pathname.slice('/embed/'.length).split('/')[0] || null;
    } else if (url.pathname.startsWith('/shorts/')) {
      candidate = url.pathname.slice('/shorts/'.length).split('/')[0] || null;
    } else if (url.pathname.startsWith('/live/')) {
      candidate = url.pathname.slice('/live/'.length).split('/')[0] || null;
    }
  }

  if (candidate && YOUTUBE_ID_REGEX.test(candidate)) {
    return candidate;
  }
  return null;
}

export function buildYouTubeStorageKey(youtubeId: string): string {
  return `yt:${globalThis.crypto.randomUUID()}:${youtubeId}`;
}

export function parseYouTubeIdFromStorageKey(storageKey: string): string | null {
  if (!storageKey || !storageKey.startsWith('yt:')) return null;
  const parts = storageKey.split(':');
  const candidate = parts[parts.length - 1] || '';
  return YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
}
