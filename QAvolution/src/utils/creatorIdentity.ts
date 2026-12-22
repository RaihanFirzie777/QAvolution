// Phase 11 Part 3 (task 27.1, Requirement 19.2, 19.3, 19.7): identitas pembuat SC Page dan pencocokannya
// dengan user yang login. Fungsi murni, tanpa I/O.

/** Identitas kandidat pembuat. Field yang tidak diketahui boleh tidak ada atau null. */
export type CreatorCandidate = {
  pn?: string | null;
  username?: string | null;
  displayName?: string | null;
  userKey?: string | null;
};

export type CreatorUser = { pn: string; name: string | null };

export type ResolvedCreator = {
  /** share: `qav.share`; history: riwayat pembuatan halaman Confluence; unknown: tidak dapat ditentukan. */
  source: 'share' | 'history' | 'unknown';
  pn: string | null;
  name: string | null;
  candidate: CreatorCandidate;
};

export type ResolveCreatorInput = {
  shareCreator: { pn: string; name: string } | null;
  historyCreator: { displayName: string | null; username: string | null; userKey: string | null } | null;
};

// Cadangan bila String.prototype.normalize tidak tersedia: huruf Latin beraksen yang umum.
const ACCENT_FALLBACK: ReadonlyArray<[RegExp, string]> = [
  [/[àáâãäåāăą]/g, 'a'],
  [/[çćĉċč]/g, 'c'],
  [/[ďđ]/g, 'd'],
  [/[èéêëēĕėęě]/g, 'e'],
  [/[ĝğġģ]/g, 'g'],
  [/[ìíîïĩīĭįı]/g, 'i'],
  [/[ñńņňŉ]/g, 'n'],
  [/[òóôõöøōŏő]/g, 'o'],
  [/[ŕŗř]/g, 'r'],
  [/[śŝşš]/g, 's'],
  [/[ţťŧ]/g, 't'],
  [/[ùúûüũūŭůűų]/g, 'u'],
  [/[ýÿŷ]/g, 'y'],
  [/[źżž]/g, 'z'],
];

function stripAccents(s: string): string {
  if (typeof s.normalize === 'function') {
    try {
      return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    } catch {
      // jatuh ke cadangan
    }
  }
  let out = s;
  for (const [re, to] of ACCENT_FALLBACK) out = out.replace(re, to);
  return out.replace(/[\u0300-\u036f]/g, '');
}

function normalizeOnce(s: string): string {
  let out = stripAccents(s.toLowerCase()).toLowerCase();
  out = out.replace(/\s+/g, ' ').trim();
  // PN numerik: nol di depan tidak berarti ("00123" sama dengan "123").
  if (/^\d+$/.test(out)) out = out.replace(/^0+(?=\d)/, '');
  return out;
}

/**
 * Bentuk pembanding identitas: tanpa spasi tepi, huruf kecil, tanpa aksen, spasi dilipat, dan tanpa nol di depan
 * untuk PN numerik. Nilai bukan string menjadi ''. Idempoten.
 */
export function normalizeIdentity(text: unknown): string {
  if (typeof text !== 'string') return '';
  // Huruf kecil dan dekomposisi beberapa karakter Unicode langka menghasilkan tanda aksen baru, jadi diulang
  // sampai stabil (biasanya satu atau dua putaran).
  let cur = normalizeOnce(text);
  for (let i = 0; i < 4; i++) {
    const next = normalizeOnce(cur);
    if (next === cur) break;
    cur = next;
  }
  return cur;
}

/**
 * true bila PN user sama dengan candidate.pn, username, atau userKey, ATAU nama tampilan user sama dengan
 * candidate.displayName (setelah normalisasi). PN atau nama kosong tidak pernah cocok.
 */
export function matchesUser(user: CreatorUser, candidate: CreatorCandidate): boolean {
  const pn = normalizeIdentity(user.pn);
  if (pn !== '') {
    for (const v of [candidate.pn, candidate.username, candidate.userKey]) {
      if (normalizeIdentity(v) === pn) return true;
    }
  }
  const name = normalizeIdentity(user.name);
  return name !== '' && normalizeIdentity(candidate.displayName) === name;
}

function text(v: unknown): string | null {
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
}

/** Pembuat dengan prioritas `qav.share` (creatorPn) lalu riwayat pembuatan halaman. */
export function resolveCreator(input: ResolveCreatorInput): ResolvedCreator {
  const share = input.shareCreator;
  const sharePn = text(share?.pn);
  if (share && sharePn) {
    const name = text(share.name);
    return { source: 'share', pn: sharePn, name, candidate: { pn: sharePn, displayName: name } };
  }
  const h = input.historyCreator;
  const displayName = text(h?.displayName);
  const username = text(h?.username);
  const userKey = text(h?.userKey);
  if (displayName || username || userKey) {
    return { source: 'history', pn: username, name: displayName, candidate: { username, displayName, userKey } };
  }
  return { source: 'unknown', pn: null, name: null, candidate: {} };
}

/** true bila pembuat diketahui dan cocok dengan user. */
export function isCreatorOf(user: CreatorUser, resolved: ResolvedCreator): boolean {
  return resolved.source !== 'unknown' && matchesUser(user, resolved.candidate);
}
