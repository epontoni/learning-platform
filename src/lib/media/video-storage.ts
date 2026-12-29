import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { put, get, del } from '@vercel/blob';

export type VideoStorageProvider = 'R2' | 'VERCEL_BLOB' | 'LOCAL';

export const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/ogg']);
export const MAX_VIDEO_BYTES = 500 * 1024 * 1024; // 500 MB (R2/LOCAL presigned/stream)
export const MAX_MULTIPART_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB (FormData upload)

const LOCAL_VIDEO_ROOT = path.resolve(process.cwd(), '.private-uploads');

function getR2Config() {
  const accountId = process.env.R2_ACCOUNT_ID?.trim() || '';
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() || '';
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() || '';
  const bucket = process.env.R2_BUCKET_NAME?.trim() || '';
  if (accountId && accessKeyId && secretAccessKey && bucket) {
    return { accountId, accessKeyId, secretAccessKey, bucket };
  }
  return null;
}

export function getActiveVideoProvider(): VideoStorageProvider {
  if (getR2Config()) return 'R2';
  if (process.env.BLOB_READ_WRITE_TOKEN?.trim()) return 'VERCEL_BLOB';
  return 'LOCAL';
}

export function getVideoExtension(mimeType: string, filename = ''): string {
  const fromName = path.extname(filename).toLowerCase().replace('.', '');
  if (fromName === 'mp4' || fromName === 'webm' || fromName === 'ogg' || fromName === 'ogv') {
    return fromName === 'ogv' ? 'ogg' : fromName;
  }
  if (mimeType === 'video/webm') return 'webm';
  if (mimeType === 'video/ogg') return 'ogg';
  return 'mp4';
}

export function buildVideoStorageKey(courseId: string, mimeType: string, filename = ''): string {
  const safeCourseId = courseId.replace(/[^a-zA-Z0-9_-]/g, '');
  const ext = getVideoExtension(mimeType, filename);
  return `videos/${safeCourseId}/${crypto.randomUUID()}.${ext}`;
}

// ---------------------------------------------------------------------------
// Cloudflare R2 (AWS SigV4 pure node:crypto - zero extra dependencies)
// ---------------------------------------------------------------------------

function rfc3986Encode(str: string): string {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function hmacSha256(key: string | Buffer, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(data: string): string {
  return crypto.createHash('sha256').update(data, 'utf8').digest('hex');
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

export function createR2PresignedUrl(params: {
  method: 'PUT' | 'GET' | 'DELETE';
  key: string;
  expiresSeconds?: number;
  responseContentDisposition?: string;
}): string {
  const cfg = getR2Config();
  if (!cfg) {
    throw new Error('Cloudflare R2 no está configurado en las variables de entorno.');
  }

  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const region = 'auto';
  const service = 's3';
  const { amzDate, dateStamp } = formatAmzDate(new Date());
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const expires = Math.max(60, Math.min(3600, params.expiresSeconds ?? 600));

  const encodedKey = params.key
    .split('/')
    .map((segment) => rfc3986Encode(segment))
    .join('/');
  const canonicalUri = `/${rfc3986Encode(cfg.bucket)}/${encodedKey}`;

  const queryParams: Array<[string, string]> = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${cfg.accessKeyId}/${credentialScope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(expires)],
    ['X-Amz-SignedHeaders', 'host'],
  ];

  if (params.responseContentDisposition && params.method === 'GET') {
    queryParams.push(['response-content-disposition', params.responseContentDisposition]);
  }

  queryParams.sort(([a], [b]) => a.localeCompare(b));
  const canonicalQuery = queryParams
    .map(([k, v]) => `${rfc3986Encode(k)}=${rfc3986Encode(v)}`)
    .join('&');

  const canonicalHeaders = `host:${host}\n`;
  const canonicalRequest = [
    params.method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');

  return `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

export async function uploadToR2(key: string, buffer: Buffer, mimeType: string): Promise<void> {
  const url = createR2PresignedUrl({ method: 'PUT', key, expiresSeconds: 300 });
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': mimeType },
    body: new Uint8Array(buffer),
  });
  if (!res.ok) {
    throw new Error(`Error al subir el video a Cloudflare R2 (${res.status}).`);
  }
}

export async function deleteR2Object(key: string): Promise<void> {
  const url = createR2PresignedUrl({ method: 'DELETE', key, expiresSeconds: 120 });
  await fetch(url, { method: 'DELETE' });
}

// ---------------------------------------------------------------------------
// Vercel Blob (Private store)
// ---------------------------------------------------------------------------

export async function saveVercelBlobVideo(
  key: string,
  buffer: Buffer,
  mimeType: string
): Promise<void> {
  await put(key, buffer, {
    access: 'private',
    contentType: mimeType,
    addRandomSuffix: false,
  });
}

export async function getVercelBlobVideo(key: string) {
  return get(key, { access: 'private' });
}

export async function deleteVercelBlobVideo(key: string): Promise<void> {
  await del(key);
}

// ---------------------------------------------------------------------------
// LOCAL private disk storage (.private-uploads/ — outside public/)
// ---------------------------------------------------------------------------

function resolveSafeLocalPath(key: string): string {
  const cleaned = key.replace(/^\/+/, '');
  const resolved = path.resolve(LOCAL_VIDEO_ROOT, cleaned);
  if (!resolved.startsWith(LOCAL_VIDEO_ROOT + path.sep)) {
    throw new Error('Ruta de video inválida.');
  }
  return resolved;
}

export async function saveLocalVideo(key: string, buffer: Buffer): Promise<void> {
  const filePath = resolveSafeLocalPath(key);
  await fsp.mkdir(path.dirname(filePath), { recursive: true });
  await fsp.writeFile(filePath, buffer);
}

export async function statLocalVideo(key: string): Promise<{ size: number; filePath: string } | null> {
  try {
    const filePath = resolveSafeLocalPath(key);
    const stat = await fsp.stat(filePath);
    if (!stat.isFile()) return null;
    return { size: stat.size, filePath };
  } catch {
    return null;
  }
}

export function openLocalVideoStream(
  filePath: string,
  start: number,
  end: number
): ReadableStream<Uint8Array> {
  const nodeStream = fs.createReadStream(filePath, { start, end });
  return Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
}

export async function deleteLocalVideo(key: string): Promise<void> {
  try {
    const filePath = resolveSafeLocalPath(key);
    await fsp.unlink(filePath);
  } catch {
    // ignore missing file on delete
  }
}

// ---------------------------------------------------------------------------
// Unified delete helper
// ---------------------------------------------------------------------------

export async function deleteStoredVideo(provider: string, key: string): Promise<void> {
  if (provider === 'R2') {
    await deleteR2Object(key);
    return;
  }
  if (provider === 'VERCEL_BLOB') {
    await deleteVercelBlobVideo(key);
    return;
  }
  await deleteLocalVideo(key);
}
