// Phase 9 Requirement 15: pencarian SC di folder tujuan dan pencocokan TC di halaman SC.
// Tanpa throw: kegagalan dikembalikan sebagai ClientResult. Fungsi ini tidak pernah memanggil
// endpoint tulis. Pembuatan SC tetap di confluencePublish.ts dan tidak dijalankan bila pencarian gagal.
import type { ConfluenceAuth } from '../types/confluence';
import { unescapeXml } from '../utils/confluenceBody';
import { normalizeScTitle } from '../utils/scTitle';
import { CONFLUENCE_MESSAGES } from './confluence';
import type { ClientResult, ConfluenceClient } from './confluence';

export type ScPageLookup = { found: true; pageId: string; url: string } | { found: false };

export type TcExpectation = { testCaseNo: number; title: string };
export type TcSection = { position: number; heading: string };
export type TcMatchResult = {
  /** testCaseNo yang cocok (kunci dari daftar yang diminta) ke posisi bagian TC di halaman, mulai dari 1. */
  sections: Map<number, TcSection>;
  /** testCaseNo yang tidak ditemukan di halaman, sesuai urutan daftar yang diminta. */
  missing: number[];
};

export const SEARCH_MESSAGES = {
  emptyTitle: 'Judul SC kosong, pencarian dibatalkan',
} as const;

function collapseSpaces(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function pageUrl(baseUrl: string, pageId: string): string {
  return `${baseUrl.trim().replace(/\/+$/, '')}/pages/viewpage.action?pageId=${encodeURIComponent(pageId)}`;
}

/**
 * Mencari halaman SC dengan judul persis `title` di space milik folder induk `parentPageId`.
 * Confluence menjaga judul unik per space, jadi kecocokan judul di space itu adalah duplikat
 * yang akan menggagalkan pembuatan SC. Klien tidak mengembalikan induk halaman, sehingga
 * pemeriksaan induk langsung tidak dilakukan.
 *
 * Hasil `ok: false` (jaringan, 401, 404, atau judul kosong) berarti pencarian gagal.
 * Pemanggil tidak boleh membuat SC dalam kondisi itu (Requirement 15.3).
 */
export async function findScPageInFolder(
  client: ConfluenceClient,
  baseUrl: string,
  auth: ConfluenceAuth,
  parentPageId: string,
  title: string,
): Promise<ClientResult<ScPageLookup>> {
  try {
    const wanted = collapseSpaces(title);
    if (wanted === '') {
      return { ok: false, error: { kind: 'bad_response' }, message: SEARCH_MESSAGES.emptyTitle };
    }
    const folder = await client.getPage(baseUrl, auth, parentPageId);
    if (!folder.ok) return folder;

    const found = await client.findPageByTitle(baseUrl, auth, folder.value.spaceKey, wanted);
    if (!found.ok) return found;
    if (found.value === null) return { ok: true, value: { found: false } };
    return {
      ok: true,
      value: { found: true, pageId: found.value.id, url: pageUrl(baseUrl, found.value.id) },
    };
  } catch {
    return { ok: false, error: { kind: 'bad_response' }, message: CONFLUENCE_MESSAGES.badResponse };
  }
}

// ---------- Pencocokan TC di storage body ----------

const TC_ROW = /<tr[^>]*>([\s\S]*?)<\/tr>/g;
const TC_CELL = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g;
const LABEL_NO_TC = /^no\.?\s*test\s*case$/;
const TC_NUMBER = /^tc\s*0*(\d+)\b/i;
// Awalan "TC01", "TC01 : KEY-1", atau "TC 01" diikuti " - " sebelum nama TC.
const TC_PREFIX = /^tc\s*0*\d+\s*(?::\s*\S+)?\s*-\s*/i;

/** Teks biasa dari sel: tag dibuang, <br/> jadi spasi, entitas dibuka, spasi dilipat. */
function plainText(html: string): string {
  const stripped = html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
  return collapseSpaces(unescapeXml(stripped));
}

type PageSection = { position: number; text: string };

/** Setiap baris "No. Test Case" pada body menjadi satu bagian TC, berurutan dari posisi 1. */
function pageSections(body: string): PageSection[] {
  const out: PageSection[] = [];
  for (const row of body.matchAll(TC_ROW)) {
    const cells = [...row[1].matchAll(TC_CELL)].map((m) => m[1]);
    if (cells.length < 2) continue;
    if (!LABEL_NO_TC.test(plainText(cells[0]).toLowerCase())) continue;
    out.push({ position: out.length + 1, text: plainText(cells[1]) });
  }
  return out;
}

function numberOf(text: string): number | null {
  const m = TC_NUMBER.exec(text);
  return m ? Number(m[1]) : null;
}

function nameOf(text: string): string {
  return normalizeScTitle(text.replace(TC_PREFIX, ''));
}

/**
 * Mencocokkan TC yang diminta dengan bagian TC di storage body halaman SC.
 * Nomor TC (TC01, TC1, "tc 01", dengan atau tanpa kunci Jira) dicoba lebih dulu.
 * Bila tidak ada bagian dengan nomor itu, judul TC dibandingkan setelah normalisasi.
 * Bagian pertama yang cocok yang dipakai.
 */
export function findTcSectionsOnPage(storageBody: string, testCases: readonly TcExpectation[]): TcMatchResult {
  const sections = pageSections(typeof storageBody === 'string' ? storageBody : '');
  const matched = new Map<number, TcSection>();
  const missing: number[] = [];

  for (const tc of testCases) {
    const byNumber = sections.find((s) => numberOf(s.text) === tc.testCaseNo);
    const wantedName = normalizeScTitle(tc.title);
    const byTitle =
      byNumber ?? (wantedName === '' ? undefined : sections.find((s) => nameOf(s.text) === wantedName));
    if (byTitle) {
      matched.set(tc.testCaseNo, { position: byTitle.position, heading: byTitle.text });
    } else {
      missing.push(tc.testCaseNo);
    }
  }
  return { sections: matched, missing };
}
