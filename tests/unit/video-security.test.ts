import { describe, it, expect } from 'vitest';
import { signVideoPlaybackToken, verifyVideoPlaybackToken } from '@/lib/media/video-token';
import {
  extractYouTubeId,
  buildYouTubeStorageKey,
  parseYouTubeIdFromStorageKey,
} from '@/lib/media/youtube';

describe('Protected Video HMAC Playback Tokens', () => {
  it('signs and verifies a valid token for the matching videoId', () => {
    const token = signVideoPlaybackToken({
      videoId: 'vid_abc123',
      userId: 'user_42',
      ttlSeconds: 600,
    });
    const payload = verifyVideoPlaybackToken(token, 'vid_abc123');
    expect(payload).not.toBeNull();
    expect(payload?.videoId).toBe('vid_abc123');
    expect(payload?.userId).toBe('user_42');
  });

  it('rejects a token used against a different videoId', () => {
    const token = signVideoPlaybackToken({
      videoId: 'vid_abc123',
      userId: 'user_42',
      ttlSeconds: 600,
    });
    expect(verifyVideoPlaybackToken(token, 'vid_other')).toBeNull();
  });

  it('rejects a tampered token signature or payload', () => {
    const token = signVideoPlaybackToken({
      videoId: 'vid_abc123',
      userId: 'user_42',
      ttlSeconds: 600,
    });
    const [payloadB64, sig] = token.split('.');
    const tamperedSig = `${payloadB64}.${sig.slice(0, -1)}${sig.endsWith('a') ? 'b' : 'a'}`;
    expect(verifyVideoPlaybackToken(tamperedSig, 'vid_abc123')).toBeNull();
    expect(verifyVideoPlaybackToken('invalid-token', 'vid_abc123')).toBeNull();
    expect(verifyVideoPlaybackToken(null, 'vid_abc123')).toBeNull();
  });

  it('rejects an expired token', () => {
    const expired = signVideoPlaybackToken({
      videoId: 'vid_abc123',
      userId: 'user_42',
      ttlSeconds: -10,
    });
    expect(verifyVideoPlaybackToken(expired, 'vid_abc123')).toBeNull();
  });
});

describe('YouTube Protected Reference Helpers', () => {
  const sampleId = 'dQw4w9WgXcQ';

  it('extracts valid 11-char YouTube IDs from standard URL formats', () => {
    expect(extractYouTubeId(`https://www.youtube.com/watch?v=${sampleId}`)).toBe(sampleId);
    expect(extractYouTubeId(`https://youtu.be/${sampleId}?t=30`)).toBe(sampleId);
    expect(extractYouTubeId(`https://www.youtube.com/embed/${sampleId}`)).toBe(sampleId);
    expect(extractYouTubeId(`https://www.youtube-nocookie.com/embed/${sampleId}`)).toBe(sampleId);
    expect(extractYouTubeId(`https://www.youtube.com/shorts/${sampleId}`)).toBe(sampleId);
    expect(extractYouTubeId(sampleId)).toBe(sampleId);
  });

  it('rejects invalid or non-YouTube URLs', () => {
    expect(extractYouTubeId('https://vimeo.com/123456789')).toBeNull();
    expect(extractYouTubeId('https://example.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(extractYouTubeId('short')).toBeNull();
    expect(extractYouTubeId('')).toBeNull();
  });

  it('round-trips unique storage keys containing the YouTube ID', () => {
    const key1 = buildYouTubeStorageKey(sampleId);
    const key2 = buildYouTubeStorageKey(sampleId);
    expect(key1).not.toBe(key2);
    expect(parseYouTubeIdFromStorageKey(key1)).toBe(sampleId);
    expect(parseYouTubeIdFromStorageKey('videos/c1/file.mp4')).toBeNull();
  });
});
