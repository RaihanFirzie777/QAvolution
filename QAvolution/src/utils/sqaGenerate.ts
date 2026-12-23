// Phase 11 Part 4 task 36.1 (Requirement 27.1 sampai 27.3): logika murni SQA Generate.
// Saran dan validasi Project_Key_SQA, validasi link SC_Page, judul Epic, aturan penolakan halaman,
// dan pemetaan TC halaman SC ke input Test Jira. Tanpa React, tanpa modul native, tanpa request,
// dan tidak pernah throw. Pesan galat berupa kunci i18n di i18n/locales/sqa.ts.
import { CONFLUENCE_ALLOWED_HOST_SUFFIXES, SQA_PROJECT_CODE_BY_PRODUCT } from '../constants/config';
import type { JiraTestCaseInput } from '../services/jiraClient';
import type { ScMeta } from '../services/scCollab';
import { workingMonthsLabel } from '../store/scenarioJira';
import type { ParsedScTc } from './confluenceTcParse';
import type { FolderLink } from './confluenceFolderUrl';
import { FOLDER_URL_MESSAGES, parseConfluenceFolderUrl } from './confluenceFolderUrl';

/** Kunci i18n untuk pesan validasi dan penolakan SQA Generate. */
export const SQA_ERROR_KEYS = {
  keyBlank: 'sqa.key.blank',
  keyInvalid: 'sqa.key.invalid',
  linkBlank: 'sqa.link.blank',
  linkNotHttps: 'sqa.link.notHttps',
  linkCredentials: 'sqa.link.credentialsInUrl',
  linkHostNotAllowed: 'sqa.link.hostNotAllowed',
  linkUnrecognized: 'sqa.link.unrecognized',
  noTestCases: 'sqa.page.noTestCases',
  alreadySqa: 'sqa.page.alreadySqa',
} as const;

export type SqaErrorKey = (typeof SQA_ERROR_KEYS)[keyof typeof SQA_ERROR_KEYS];

/** Pola Project_Key_SQA (A21). Panjang 2 sampai 30, huruf besar di depan. */
export const SQA_PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9_]{1,29}$/;

function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/** Kode produk SQA dari SQA_PROJECT_CODE_BY_PRODUCT, atau '' bila produk tidak punya kode. */
export function sqaProductCode(productId: string): string {
  if (typeof productId !== 'string' || !hasOwn(SQA_PROJECT_CODE_BY_PRODUCT, productId)) return '';
  return SQA_PROJECT_CODE_BY_PRODUCT[productId] ?? '';
}

/**
 * Saran Project_Key_SQA: `SQA` + kode produk + dua digit tahun lokal `now`, contoh BRImo 2026 menjadi
 * `SQABRIMO26`. Produk tanpa kode atau tanggal tidak valid menghasilkan ''.
 */
export function suggestProjectKey(productId: string, now: Date): string {
  const code = sqaProductCode(productId);
  if (code === '') return '';
  const year = now instanceof Date ? now.getFullYear() : NaN;
  if (!Number.isFinite(year)) return '';
  const yy = String(((year % 100) + 100) % 100).padStart(2, '0');
  return `SQA${code}${yy}`;
}

/** Bentuk baku key: spasi tepi dibuang lalu huruf besar. Masukan bukan string menjadi ''. */
export function normalizeProjectKey(raw: string): string {
  return typeof raw === 'string' ? raw.trim().toUpperCase() : '';
}

export type ProjectKeyCheck = { ok: true; key: string } | { ok: false; errorKey: SqaErrorKey };

/**
 * Validasi Project_Key_SQA. Masukan dinormalkan dulu (trim, huruf besar), jadi `" sqabrimo26 "` valid dan
 * `key` berisi `SQABRIMO26`. Setelah normalisasi key harus cocok SQA_PROJECT_KEY_PATTERN.
 * Keberadaan project di Jira tidak dicek di sini.
 */
export function validateProjectKey(raw: string): ProjectKeyCheck {
  const key = normalizeProjectKey(raw);
  if (key === '') return { ok: false, errorKey: SQA_ERROR_KEYS.keyBlank };
  if (!SQA_PROJECT_KEY_PATTERN.test(key)) return { ok: false, errorKey: SQA_ERROR_KEYS.keyInvalid };
  return { ok: true, key };
}

export type ScPageLinkCheck = { ok: true; url: string; link: FolderLink } | { ok: false; errorKey: SqaErrorKey };

const LINK_ERROR_BY_MESSAGE: Readonly<Record<string, SqaErrorKey>> = {
  [FOLDER_URL_MESSAGES.blank]: SQA_ERROR_KEYS.linkBlank,
  [FOLDER_URL_MESSAGES.notHttps]: SQA_ERROR_KEYS.linkNotHttps,
  [FOLDER_URL_MESSAGES.credentialsInUrl]: SQA_ERROR_KEYS.linkCredentials,
  [FOLDER_URL_MESSAGES.hostNotAllowed]: SQA_ERROR_KEYS.linkHostNotAllowed,
  [FOLDER_URL_MESSAGES.unrecognized]: SQA_ERROR_KEYS.linkUnrecognized,
};

/**
 * Validasi link SC_Page dengan parser yang sama dengan readScPageByLink (parseConfluenceFolderUrl):
 * https, host di CONFLUENCE_ALLOWED_HOST_SUFFIXES, dan bentuk link Confluence yang dikenal.
 * `url` berisi link yang sudah di-trim.
 */
export function validateScPageLink(
  raw: string,
  allowedSuffixes: readonly string[] = CONFLUENCE_ALLOWED_HOST_SUFFIXES,
): ScPageLinkCheck {
  const url = typeof raw === 'string' ? raw.trim() : '';
  const parsed = parseConfluenceFolderUrl(url, allowedSuffixes);
  if (parsed.ok) return { ok: true, url, link: parsed.link };
  return { ok: false, errorKey: LINK_ERROR_BY_MESSAGE[parsed.message] ?? SQA_ERROR_KEYS.linkUnrecognized };
}

const SC_PREFIX = /^\s*sc\s*-\s*/i;

/** Judul Epic: judul SC_Page tanpa awalan "SC - " (spasi dan huruf besar kecil bebas), lalu di-trim. */
export function epicTitleFromPageTitle(title: string): string {
  if (typeof title !== 'string') return '';
  return title.replace(SC_PREFIX, '').trim();
}

function filled(value: unknown): boolean {
  return typeof value === 'string' && value.trim() !== '';
}

/** Bentuk minimal `qav.meta` yang dibutuhkan aturan halaman. ScMeta dari readScMeta cocok dengan tipe ini. */
export type SqaMetaLike = Partial<Pick<ScMeta, 'testSetKey' | 'testKeys' | 'epicKey'>>;

function hasFilledValue(record: unknown): boolean {
  if (typeof record !== 'object' || record === null || Array.isArray(record)) return false;
  return Object.values(record as Record<string, unknown>).some(filled);
}

/**
 * Halaman_Ber_SQA: minimal satu TC punya key Jira, atau `qav.meta` berisi key Test Set, key Epic, atau
 * minimal satu key Test.
 */
export function isSqaPage(tcs: readonly ParsedScTc[], meta?: SqaMetaLike | null): boolean {
  const list = Array.isArray(tcs) ? tcs : [];
  if (list.some((tc) => filled(tc?.jiraKey))) return true;
  return filled(meta?.testSetKey) || filled(meta?.epicKey) || hasFilledValue(meta?.testKeys);
}

export type SqaPageRejectReason = 'noTestCases' | 'alreadySqa';
export type SqaPageCheck = { ok: true } | { ok: false; reason: SqaPageRejectReason; errorKey: SqaErrorKey };

/**
 * Aturan halaman sebelum Generate (Requirement 27.2). Halaman tanpa TC ditolak lebih dulu (`noTestCases`),
 * lalu Halaman_Ber_SQA (`alreadySqa`).
 */
export function checkSqaPage(input: { tcs: readonly ParsedScTc[]; meta?: SqaMetaLike | null }): SqaPageCheck {
  const tcs = Array.isArray(input?.tcs) ? input.tcs : [];
  if (tcs.length === 0) return { ok: false, reason: 'noTestCases', errorKey: SQA_ERROR_KEYS.noTestCases };
  if (isSqaPage(tcs, input?.meta)) return { ok: false, reason: 'alreadySqa', errorKey: SQA_ERROR_KEYS.alreadySqa };
  return { ok: true };
}

/** ID TC SQA Generate, stabil per posisi tabel di halaman: `tc-<position>`. */
export function sqaTestCaseId(position: number): string {
  return `tc-${position}`;
}

export type SqaTestInputs = { workingMonths: string; testCases: JiraTestCaseInput[] };

/**
 * Pemetaan TC halaman ke input createTestIssue dengan format alur Approve (nama, langkah, expected result).
 * Urutan dan jumlah dipertahankan. Working Months dari workingMonthsLabel(now), contoh `12-Dec`.
 */
export function buildSqaTestInputs(tcs: readonly ParsedScTc[], now: Date): SqaTestInputs {
  const list = Array.isArray(tcs) ? tcs : [];
  return {
    workingMonths: workingMonthsLabel(now),
    testCases: list.map((tc) => ({
      id: sqaTestCaseId(tc.position),
      name: tc.name,
      expectedResult: tc.expectedResult,
      steps: [...tc.steps],
    })),
  };
}
