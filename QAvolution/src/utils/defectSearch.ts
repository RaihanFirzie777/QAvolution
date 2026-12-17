// Phase 10 Part 3 (task 47.2): klausa JQL untuk pencarian di atas tabel tiket (Requirement 47.2 sampai 47.5, A41).
// Murni: tanpa jaringan. Nama assignee dikenali lewat `client.searchUsers` di pemanggil, hasilnya diberikan
// ke sini sebagai daftar username.
import { escapeJqlString } from './defectFilters';

/** Panjang maksimum teks pencarian (Requirement 47.3). */
export const SEARCH_MAX_LENGTH = 100;

/** Pola nomor tiket Jira, mis. BRIMO25-1234. */
const TICKET_KEY = /^[A-Za-z][A-Za-z0-9]*-\d+$/;
const DIGITS_ONLY = /^\d+$/;

/** Memotong ke 100 karakter (per code point), lalu membuang spasi di tepi. Bukan string: ''. */
export function normalizeSearchTerm(term: unknown): string {
  if (typeof term !== 'string') return '';
  return Array.from(term.trim()).slice(0, SEARCH_MAX_LENGTH).join('').trim();
}

/** True bila teks (sudah dinormalisasi) berpola nomor tiket. */
export function isTicketKeyTerm(term: string): boolean {
  return TICKET_KEY.test(term);
}

/**
 * Klausa pencarian JQL, satu kurung berisi bagian yang digabung ' OR '. Kosong ('') bila teks kosong atau
 * hanya spasi (tanpa pencarian).
 * - pola nomor tiket: `key = "<KEY huruf besar>"`
 * - teks lain: `summary ~ "<teks ter-escape>"`
 * - teks angka saja (PN): ditambah `assignee = "<PN>"`
 * - username dari pencarian pengguna Jira: `assignee in ("u1","u2")` (kosong atau tidak valid dilewati)
 */
export function buildSearchClause(term: string, assigneeUsernames: readonly string[] = []): string {
  const text = normalizeSearchTerm(term);
  if (text === '') return '';
  const parts: string[] = [];
  if (isTicketKeyTerm(text)) {
    parts.push(`key = "${text.toUpperCase()}"`);
  } else {
    parts.push(`summary ~ "${escapeJqlString(text)}"`);
    if (DIGITS_ONLY.test(text)) parts.push(`assignee = "${text}"`);
  }
  const names: string[] = [];
  for (const u of Array.isArray(assigneeUsernames) ? assigneeUsernames : []) {
    if (typeof u !== 'string') continue;
    const escaped = escapeJqlString(u.trim());
    if (escaped !== '' && !names.includes(escaped)) names.push(escaped);
  }
  if (names.length > 0) parts.push(`assignee in (${names.map((n) => `"${n}"`).join(',')})`);
  return `(${parts.join(' OR ')})`;
}
