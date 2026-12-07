// Verifikasi login PN dan password ke Jira BRI (Phase 9, Requirement 83.2-83.4).
// Memanggil GET /rest/api/2/myself dengan Basic auth. Password hanya ada di header
// permintaan. Modul ini tidak menyimpan password dan tidak melempar error ke pemanggil.
//
// Base64 ditulis manual karena React Native tidak menyediakan Buffer.
// Tidak ada dependensi baru.

export type LoginFailReason = 'invalid' | 'network' | 'unknown';

export type LoginVerifyResult =
  | { ok: true; displayName?: string }
  | { ok: false; reason: LoginFailReason };

export interface VerifyFetchResponse {
  status: number;
  json?: () => Promise<unknown>;
}

export type VerifyFetch = (
  url: string,
  init: { method: string; headers: Record<string, string> },
) => Promise<VerifyFetchResponse>;

export const JIRA_MYSELF_URL = 'https://jira.bri.co.id/rest/api/2/myself';

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

// Encode teks ke UTF-8. Surrogate yang berdiri sendiri diganti U+FFFD, sama seperti TextEncoder.
function utf8Bytes(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    let cp = ch.codePointAt(0) ?? 0xfffd;
    if (cp >= 0xd800 && cp <= 0xdfff) cp = 0xfffd;
    if (cp < 0x80) {
      out.push(cp);
    } else if (cp < 0x800) {
      out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    } else if (cp < 0x10000) {
      out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    } else {
      out.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 63),
        0x80 | ((cp >> 6) & 63),
        0x80 | (cp & 63),
      );
    }
  }
  return out;
}

/** Base64 standar (dengan padding "=") dari teks UTF-8. Aman untuk karakter non-ASCII. */
export function base64Utf8(text: string): string {
  const bytes = utf8Bytes(text);
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const has1 = i + 1 < bytes.length;
    const has2 = i + 2 < bytes.length;
    const b0 = bytes[i];
    const b1 = has1 ? bytes[i + 1] : 0;
    const b2 = has2 ? bytes[i + 2] : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += BASE64_ALPHABET[(triple >> 18) & 63];
    out += BASE64_ALPHABET[(triple >> 12) & 63];
    out += has1 ? BASE64_ALPHABET[(triple >> 6) & 63] : '=';
    out += has2 ? BASE64_ALPHABET[triple & 63] : '=';
  }
  return out;
}

// Mengambil displayName dari body 200. Kegagalan membaca body tidak dianggap galat login.
async function readDisplayName(res: VerifyFetchResponse): Promise<string | undefined> {
  try {
    if (typeof res.json !== 'function') return undefined;
    const body = await res.json();
    if (body && typeof body === 'object') {
      const name = (body as { displayName?: unknown }).displayName;
      if (typeof name === 'string') return name;
    }
  } catch {
    /* body tidak bisa dibaca: login tetap sukses tanpa displayName */
  }
  return undefined;
}

/**
 * Memeriksa PN dan password dengan Basic auth ke Jira.
 * Tidak melempar. Semua kegagalan dikembalikan sebagai hasil terketik.
 */
export async function verifyCredentials(
  fetchFn: VerifyFetch,
  pn: string,
  password: string,
): Promise<LoginVerifyResult> {
  let res: VerifyFetchResponse;
  try {
    res = await fetchFn(JIRA_MYSELF_URL, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Basic ${base64Utf8(`${pn}:${password}`)}`,
      },
    });
  } catch {
    return { ok: false, reason: 'network' };
  }

  if (res.status === 200) {
    const displayName = await readDisplayName(res);
    return displayName !== undefined ? { ok: true, displayName } : { ok: true };
  }
  if (res.status === 401 || res.status === 403) {
    return { ok: false, reason: 'invalid' };
  }
  return { ok: false, reason: 'unknown' };
}
