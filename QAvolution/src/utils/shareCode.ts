// Phase 11 Part 2 (Requirement 12): kode pengaman link bagikan.
// Fungsi murni: tanpa React, tanpa jaringan, tanpa paket baru, tanpa `crypto.subtle`
// (tidak tersedia di Hermes). Kode asli tidak pernah di-log; hanya hash berbumbu yang disimpan.
//
// Skema hash: hash = sha256Hex(`${salt}:${code}`), salt = 32 karakter hex (16 byte acak).
// Bentuk link bagikan: `<link SC tanpa fragmen>#QAV<6 digit>.<PN>`.

// ---------------------------------------------------------------------------
// SHA-256 (FIPS 180-4)
// ---------------------------------------------------------------------------

const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

/** Encode UTF-8 manual (tanpa TextEncoder). Surrogate yatim menjadi U+FFFD, sama dengan TextEncoder. */
function utf8Bytes(text: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let cp = text.charCodeAt(i);
    if (cp >= 0xd800 && cp <= 0xdbff) {
      const next = i + 1 < text.length ? text.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        cp = 0x10000 + ((cp - 0xd800) << 10) + (next - 0xdc00);
        i++;
      } else {
        cp = 0xfffd;
      }
    } else if (cp >= 0xdc00 && cp <= 0xdfff) {
      cp = 0xfffd;
    }
    if (cp < 0x80) {
      out.push(cp);
    } else if (cp < 0x800) {
      out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    } else if (cp < 0x10000) {
      out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else {
      out.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f),
      );
    }
  }
  return out;
}

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

function toHex32(n: number): string {
  return (n >>> 0).toString(16).padStart(8, '0');
}

/** SHA-256 dari teks (UTF-8), hasil 64 karakter hex huruf kecil. */
export function sha256Hex(text: string): string {
  const bytes = utf8Bytes(typeof text === 'string' ? text : String(text));
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  bytes.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff);
  bytes.push((lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Array<number>(64);
  for (let off = 0; off < bytes.length; off += 64) {
    for (let t = 0; t < 16; t++) {
      const j = off + t * 4;
      w[t] = ((bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3]) | 0;
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[t] + w[t]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) | 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
    h5 = (h5 + f) | 0;
    h6 = (h6 + g) | 0;
    h7 = (h7 + h) | 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map(toHex32).join('');
}

// ---------------------------------------------------------------------------
// Acak
// ---------------------------------------------------------------------------

type CryptoLike = { getRandomValues?: <T extends ArrayBufferView>(array: T) => T };

function getCrypto(): CryptoLike | undefined {
  const c = (globalThis as { crypto?: CryptoLike }).crypto;
  return c && typeof c.getRandomValues === 'function' ? c : undefined;
}

/** Satu bilangan bulat acak 32-bit tak bertanda. */
function randomUint32(): number {
  const c = getCrypto();
  if (c && c.getRandomValues) {
    const buf = new Uint32Array(1);
    c.getRandomValues(buf);
    return buf[0] >>> 0;
  }
  return Math.floor(Math.random() * 0x100000000) >>> 0;
}

const CODE_SPACE = 1000000;
// Kelipatan terbesar CODE_SPACE di bawah 2^32; nilai di atasnya ditolak agar tanpa bias modulo.
const CODE_LIMIT = Math.floor(0x100000000 / CODE_SPACE) * CODE_SPACE;

/** Kode bagikan acak: tepat 6 digit '000000'..'999999' (rejection sampling). */
export function generateShareCode(): string {
  let n = randomUint32();
  let guard = 0;
  while (n >= CODE_LIMIT && guard < 64) {
    n = randomUint32();
    guard++;
  }
  return String(n % CODE_SPACE).padStart(6, '0');
}

/** Salt acak: 16 byte = 32 karakter hex huruf kecil. */
export function generateSalt(): string {
  let out = '';
  for (let i = 0; i < 4; i++) out += toHex32(randomUint32());
  return out;
}

// ---------------------------------------------------------------------------
// Hash dan verifikasi
// ---------------------------------------------------------------------------

const CODE_RE = /^\d{6}$/;

export function isValidShareCode(code: string): boolean {
  return typeof code === 'string' && CODE_RE.test(code);
}

/** hash = sha256Hex(`${salt}:${code}`). Kode asli tidak bisa dibaca dari hasilnya. */
export function hashShareCode(code: string, salt: string): string {
  return sha256Hex(`${salt}:${code}`);
}

/** Perbandingan konstan-waktu sederhana (XOR seluruh karakter, tanpa keluar lebih awal). */
function constantTimeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/** True hanya bila `code` valid dan hashShareCode(code, salt) sama dengan `hash`. */
export function verifyShareCode(code: string, salt: string, hash: string): boolean {
  if (!isValidShareCode(code) || typeof salt !== 'string' || typeof hash !== 'string') return false;
  return constantTimeEqual(hashShareCode(code, salt), hash.trim().toLowerCase());
}

// ---------------------------------------------------------------------------
// Link bagikan
// ---------------------------------------------------------------------------

export type ParsedShareLink = {
  /** Link SC tanpa fragmen dan tanpa spasi di tepi. */
  link: string;
  code: string | null;
  pn: string | null;
};

// U+200B, U+200C, U+200D, U+FEFF (sering ikut saat menyalin dari chat atau web).
const ZERO_WIDTH = /[\u200B\u200C\u200D\uFEFF]/g;
const FRAGMENT_RE = /#QAV(\d{6})(?!\d)(?:\.([A-Za-z0-9]+))?/i;

/**
 * Susun `<scUrl tanpa fragmen>#QAV<kode>.<PN>`. PN hanya dipakai huruf dan angka ASCII
 * (karakter lain dibuang). Melempar Error bila kode tidak valid, link kosong, atau PN kosong.
 */
export function buildShareLink(scUrl: string, code: string, pn: string): string {
  if (!isValidShareCode(code)) throw new Error('Kode bagikan harus 6 digit angka');
  const base = (typeof scUrl === 'string' ? scUrl : '').replace(ZERO_WIDTH, '').split('#')[0].trim();
  if (base === '') throw new Error('Link SC tidak boleh kosong');
  const cleanPn = (typeof pn === 'string' ? pn : '').replace(/[^A-Za-z0-9]/g, '');
  if (cleanPn === '') throw new Error('PN pembuat tidak valid');
  return `${base}#QAV${code}.${cleanPn}`;
}

/** Urai teks tempel; tidak pernah melempar. Tanpa fragmen QAV yang valid, code dan pn bernilai null. */
export function parseShareLink(text: string): ParsedShareLink {
  if (typeof text !== 'string') return { link: '', code: null, pn: null };
  const cleaned = text.replace(ZERO_WIDTH, '').trim();
  const hash = cleaned.indexOf('#');
  const link = (hash === -1 ? cleaned : cleaned.slice(0, hash)).trim();
  const m = hash === -1 ? null : FRAGMENT_RE.exec(cleaned.slice(hash));
  if (!m) return { link, code: null, pn: null };
  return { link, code: m[1], pn: m[2] ?? null };
}
