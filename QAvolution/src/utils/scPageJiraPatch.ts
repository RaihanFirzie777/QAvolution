// src/utils/scPageJiraPatch.ts
// Phase 9 Requirement 100: menyisipkan macro Jira ke sel "No. Test Case" di body storage SC Page
// yang sudah ada. Fungsi murni, tanpa React dan tanpa jaringan.
// Hanya isi sel kedua pada baris "No. Test Case" yang disentuh. Bagian lain (hasil, evidence) tetap utuh.
import { jiraKeyFromValue, jiraMacro, tcNumber, unescapeXml } from './confluenceBody';

export type JiraPatchResult = {
  body: string;
  /** true bila body berbeda dari masukan. */
  changed: boolean;
  /** Nomor TC (mulai 1) yang punya key tetapi selnya tidak ditemukan di body. */
  missing: number[];
};

const ROW = /<tr\b[^>]*>[\s\S]*?<\/tr>/g;
// Dua sel pertama pada baris: label, lalu isi. Bagian isi dipecah jadi pembuka, isi, dan penutup.
const TWO_CELLS = /^(<tr\b[^>]*>\s*<t[dh]\b[^>]*>[\s\S]*?<\/t[dh]>\s*<t[dh]\b[^>]*>)([\s\S]*?)(<\/t[dh]>)/;
const FIRST_CELL = /^<tr\b[^>]*>\s*<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/;
const JIRA_MACRO = /<ac:structured-macro\b[^>]*\bac:name="jira"[^>]*>[\s\S]*?<\/ac:structured-macro>/;
const MACRO_KEY = /<ac:parameter\b[^>]*\bac:name="key"[^>]*>([\s\S]*?)<\/ac:parameter>/;
const LABEL_NO_TC = /^no\.?\s*test\s*case$/;
const TC_NUMBER = /^tc\s*0*(\d+)\b/i;

function plainText(html: string): string {
  const stripped = html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
  return unescapeXml(stripped).replace(/\s+/g, ' ').trim();
}

/** Isi sel dengan macro untuk `key`. Mengembalikan isi yang sama bila macro dengan key itu sudah ada. */
function patchCell(content: string, key: string, no: number): string {
  const existing = JIRA_MACRO.exec(content);
  if (existing) {
    const current = MACRO_KEY.exec(existing[0]);
    const currentKey = current ? unescapeXml(current[1]).trim() : '';
    if (currentKey === key) return content;
    return content.slice(0, existing.index) + jiraMacro(key) + content.slice(existing.index + existing[0].length);
  }
  const macro = jiraMacro(key);
  if (content.trim() === '') return `${tcNumber(no)} : ${macro}`;
  // Sel yang sudah dibungkus <p> (hasil edit di Confluence): sisipkan sebelum penutup paragraf terakhir.
  const close = content.lastIndexOf('</p>');
  if (close >= 0 && content.slice(close + 4).trim() === '') {
    return content.slice(0, close) + macro + content.slice(close);
  }
  return content + macro;
}

/**
 * Menyisipkan macro Jira ke sel No. Test Case tiap TC yang punya key.
 * `testCaseIds` berurutan sesuai nomor TC: indeks 0 adalah TC01. `jiraTestKeys` memetakan tcId ke key
 * (nilai boleh berupa link /browse/KEY, sama seperti di buildConfluenceStorageBody).
 * Nomor TC dibaca dari teks sel ("TC03 : ..."); bila tidak terbaca, urutan baris "No. Test Case" dipakai.
 * Idempotent: key yang sama tidak mengubah apa pun, key berbeda diganti. TC tanpa key dilewati.
 */
export function patchJiraMacrosInScBody(
  body: string,
  jiraTestKeys: Readonly<Record<string, string>> | undefined,
  testCaseIds: readonly string[],
): JiraPatchResult {
  const source = typeof body === 'string' ? body : '';
  const keyByNo = new Map<number, string>();
  testCaseIds.forEach((id, i) => {
    const key = jiraKeyFromValue(jiraTestKeys?.[id]);
    if (key !== '') keyByNo.set(i + 1, key);
  });

  const found = new Set<number>();
  let position = 0;
  const next = source.replace(ROW, (row) => {
    const first = FIRST_CELL.exec(row);
    if (!first || !LABEL_NO_TC.test(plainText(first[1]).toLowerCase())) return row;
    position += 1;
    const cells = TWO_CELLS.exec(row);
    if (!cells) return row;
    const fromText = TC_NUMBER.exec(plainText(cells[2]));
    const no = fromText ? Number(fromText[1]) : position;
    const key = keyByNo.get(no);
    if (key === undefined || found.has(no)) return row;
    found.add(no);
    const patched = patchCell(cells[2], key, no);
    if (patched === cells[2]) return row;
    return cells[1] + patched + cells[3] + row.slice(cells[0].length);
  });

  const missing = [...keyByNo.keys()].filter((no) => !found.has(no)).sort((a, b) => a - b);
  return { body: next, changed: next !== source, missing };
}
