// Klien log galat FE -> BE (Phase 5, tahap 1).
// Tidak ada dependensi baru: ID dibuat dengan crypto.getRandomValues bila tersedia,
// dan base64url ditulis manual karena React Native tidak menyediakan Buffer.

export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ status: number; ok: boolean }>;

export interface ReportErrorInput {
  event: string;
  message?: string;
  screen?: string;
  requestId?: string;
}

export interface ReportErrorDeps {
  baseUrl: string;
  fetchImpl: FetchLike;
}

interface LogEntry {
  level: 'error';
  event: string;
  message?: string;
  screen?: string;
  requestId: string;
  ts: string;
}

const MAX_QUEUE = 50;
const MAX_BATCH = 20;
const MAX_MESSAGE = 500;
const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

const queue: LogEntry[] = [];

function randomBytes(length: number): Uint8Array {
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } })
    .crypto;
  const bytes = new Uint8Array(length);
  if (c?.getRandomValues) {
    return c.getRandomValues(bytes);
  }
  // Fallback tanpa crypto. Math.random tidak kriptografis; hanya dipakai bila API crypto tidak ada.
  for (let i = 0; i < length; i++) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

const BASE64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function toBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += BASE64URL_ALPHABET[(triple >> 18) & 63];
    out += BASE64URL_ALPHABET[(triple >> 12) & 63];
    if (i + 1 < bytes.length) out += BASE64URL_ALPHABET[(triple >> 6) & 63];
    if (i + 2 < bytes.length) out += BASE64URL_ALPHABET[triple & 63];
  }
  return out;
}

/** 16 byte acak dalam base64url tanpa padding (22 karakter). */
export function newRequestId(): string {
  return toBase64Url(randomBytes(16));
}

// Pola nilai rahasia. Urutan: JWT, Bearer, pasangan kunci=nilai, lalu token panjang.
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/g;
const BEARER_PATTERN = /\bBearer\s+[^\s"',;]+/gi;
const KEY_VALUE_PATTERN =
  /((?:password|passwd|pwd|otp|token|tokenid|access_token|refresh_token|authorization|cookie|iplanetdirectorypro|secret)["']?\s*[:=]\s*["']?)[^"'\s,;&}]+/gi;
const LONG_TOKEN_PATTERN = /[A-Za-z0-9_+/=-]{32,}/g;
// Karakter kontrol C0 dan DEL serta C1. Diganti spasi agar kata tetap terpisah.
const CONTROL_PATTERN = /[\u0000-\u001F\u007F-\u009F]/g;

/**
 * Membersihkan teks sebelum dikirim ke log:
 * buang karakter kontrol (termasuk \r dan \n), sensor password/OTP/token, lalu potong 500 karakter.
 */
export function sanitizeForLog(message: string): string {
  const text = String(message ?? '')
    .replace(CONTROL_PATTERN, ' ')
    .replace(JWT_PATTERN, '[redacted]')
    .replace(BEARER_PATTERN, 'Bearer [redacted]')
    .replace(KEY_VALUE_PATTERN, '$1[redacted]')
    .replace(LONG_TOKEN_PATTERN, '[redacted]')
    .trim();
  return [...text].slice(0, MAX_MESSAGE).join('');
}

/**
 * Mengantre galat di memori lalu mengirimnya ke POST {baseUrl}/api/logs.
 * Entri yang gagal terkirim (jaringan atau 5xx) tetap di antrean dan ikut pada pengiriman berikutnya.
 * Fungsi ini tidak pernah melempar galat.
 */
export async function reportError(
  input: ReportErrorInput,
  deps: ReportErrorDeps,
): Promise<void> {
  try {
    const requestId =
      input.requestId && REQUEST_ID_PATTERN.test(input.requestId)
        ? input.requestId
        : newRequestId();

    const entry: LogEntry = {
      level: 'error',
      event: sanitizeForLog(input.event),
      requestId,
      ts: new Date().toISOString(),
    };
    if (input.message !== undefined) entry.message = sanitizeForLog(input.message);
    if (input.screen !== undefined) entry.screen = sanitizeForLog(input.screen);

    queue.push(entry);
    if (queue.length > MAX_QUEUE) {
      queue.splice(0, queue.length - MAX_QUEUE);
    }

    const pending = queue.filter((item) => item !== entry).slice(-(MAX_BATCH - 1));
    const batch = [...pending, entry];
    const baseUrl = deps.baseUrl.replace(/\/+$/, '');

    const res = await deps.fetchImpl(`${baseUrl}/api/logs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Request-Id': requestId,
      },
      body: JSON.stringify({ entries: batch }),
    });

    // Diterima (2xx) atau ditolak karena format (4xx) berarti batch tidak perlu dikirim ulang.
    if (res.status < 500 && res.status !== 429) {
      for (const sent of batch) {
        const index = queue.indexOf(sent);
        if (index !== -1) queue.splice(index, 1);
      }
    }
  } catch {
    // Gagal diam-diam: pelaporan galat tidak boleh mengganggu alur pengguna.
  }
}
