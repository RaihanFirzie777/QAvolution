// src/utils/shareProject.ts
// Phase 11 task 10.1 (Requirement 7) dan Phase 11 Part 2 task 20.1 (Requirement 12): "Bagikan project". Fungsi murni.
// Pesan memuat judul project, satu link https (link halaman SC berkode `<link SC>#QAV<kode>.<PN>`), instruksi
// singkat, dan kode 6 digit. Tidak ada PAT atau token: fungsi ini tidak menerima data itu. PN pembuat hanya ada
// di fragmen link, sesuai spesifikasi.

import { DICT } from '../i18n/locales';
import { isValidShareCode } from './shareCode';

export type ShareLocale = 'id' | 'en';

/** Bentuk minimal project yang dibutuhkan; Project penuh juga cocok. */
export type ShareableProject =
  | { scPage?: { pageUrl?: string | null } | null; scShared?: boolean | null }
  | null
  | undefined;

const HTTPS_LINK = /^https:\/\/\S+$/i;

/** Link hasil trim bila berupa satu URL https, selain itu null. */
function cleanLink(url: string | null | undefined): string | null {
  const v = typeof url === 'string' ? url.trim() : '';
  return HTTPS_LINK.test(v) ? v : null;
}

/** True hanya bila project punya link halaman SC berawalan https:// (bukan kosong). */
export function canShareProject(project: ShareableProject): boolean {
  return cleanLink(project?.scPage?.pageUrl) !== null;
}

/**
 * Requirement 12.5: hanya Pembuat yang dapat membagikan, yaitu project yang punya halaman SC dan BUKAN project
 * tertaut (`scShared`). Draft tanpa halaman SC dan project tertaut mengembalikan false.
 */
export function canShareAsCreator(project: ShareableProject): boolean {
  return canShareProject(project) && project?.scShared !== true;
}

/**
 * Peran untuk tombol bagikan: 'creator' (tombol aktif), 'linked' (project tertaut: tombol diganti petunjuk
 * "Hanya pembuat project yang dapat membagikan"), atau 'none' (Draft tanpa halaman SC: nonaktif dengan petunjuk).
 */
export type ShareRole = 'creator' | 'linked' | 'none';

export function shareRoleOf(project: ShareableProject): ShareRole {
  if (project?.scShared === true) return 'linked';
  return canShareProject(project) ? 'creator' : 'none';
}

/** Alasan gagal membagikan (dari store) ke key teks i18n untuk snackbar. */
export function shareFailureKey(reason: string): string {
  switch (reason) {
    case 'pat':
      return 'sc.share.err.pat';
    case 'forbidden':
      return 'sc.share.err.forbidden';
    case 'network':
      return 'sc.share.err.network';
    case 'notFound':
      return 'sc.share.err.notFound';
    case 'notCreator':
      return 'sc.share.creatorOnly';
    case 'noPage':
      return 'sc.share.disabledHint';
    case 'busy':
      return 'sc.share.err.busy';
    default:
      return 'sc.share.err.generic';
  }
}

/**
 * Judul untuk pesan: baris baru dipadatkan menjadi spasi dan potongan URL dibuang, agar pesan hanya
 * memuat satu URL (link bagikan).
 */
function cleanTitle(title: string): string {
  return String(title ?? '')
    .replace(/\s+/g, ' ')
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Teks untuk Share.share. `link` adalah link bagikan berkode (satu URL https; fragmen `#QAV...` bagian dari URL itu,
 * bukan URL kedua). `code` opsional: bila 6 digit, baris "Kode: 123456" ditambahkan di akhir pesan agar kode jelas
 * terbaca. Mengembalikan string kosong bila link bukan https (tidak ada yang dibagikan).
 * Penggantian placeholder satu kali jalan, sehingga isi judul tidak ikut diproses ulang.
 */
export function buildShareMessage(input: {
  title: string;
  link: string;
  code?: string | null;
  locale: ShareLocale;
}): string {
  const link = cleanLink(input.link);
  if (link === null) return '';
  const dict = input.locale === 'en' ? DICT.en : DICT.id;
  const template = dict['sc.share.message'] ?? '';
  const values: Record<string, string> = { title: cleanTitle(input.title), link };
  const base = template.replace(/\{(title|link)\}/g, (_m, k: string) => values[k] ?? '');
  const code = typeof input.code === 'string' ? input.code.trim() : '';
  if (!isValidShareCode(code)) return base;
  const codeLine = (dict['sc.share.codeLine'] ?? '').replace(/\{code\}/g, () => code);
  return codeLine === '' ? base : `${base}\n${codeLine}`;
}
