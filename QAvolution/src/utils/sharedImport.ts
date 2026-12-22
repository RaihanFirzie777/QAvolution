// Phase 11 task 11.1 (Requirement 8): bagian murni layar "Collab - Import From SC Page" (Requirement 18.1).
// Validasi link, pembacaan kode bagikan (Phase 11 Part 2 Requirement 12.4), pemeriksaan PAT sebelum jaringan,
// pembacaan halaman, verifikasi kode terhadap hash di halaman, ringkasan hasil, dan pemetaan galat ke key teks
// i18n. Tanpa React dan tanpa modul native: pembacaan halaman, pemeriksaan PAT, dan verifikasi kode disuntikkan
// oleh layar, sehingga alur ini dapat diuji tanpa jaringan. Kode tidak pernah dicatat di log atau pesan galat.
import { FOLDER_URL_MESSAGES, parseConfluenceFolderUrl } from './confluenceFolderUrl';
import type { ParsedScTc } from './confluenceTcParse';
import { isCreatorOf, type CreatorUser, type ResolvedCreator } from './creatorIdentity';
import { isValidShareCode, parseShareLink } from './shareCode';

/** Halaman yang berhasil dibaca (bentuk sama dengan hasil ok dari readScPageByLink). */
export type SharedPageRead = {
  ok: true;
  tcs: ParsedScTc[];
  title: string | null;
  parentId: string | null;
  pageId: string;
  pageUrl: string;
  baseUrl: string;
};

/** Kegagalan baca halaman (bentuk sama dengan hasil gagal dari readScPageByLink). */
export type SharedPageReadFail = {
  ok: false;
  reason: 'config' | 'pat' | 'forbidden' | 'notFound' | 'network' | 'error';
  message: string;
};

export type SharedPageReadResult = SharedPageRead | SharedPageReadFail;

/** Key teks i18n (modul scenario) untuk setiap galat layar impor. */
export const SHARED_IMPORT_ERROR_KEYS = {
  blank: 'sc.shareImport.err.blank',
  notHttps: 'sc.shareImport.err.notHttps',
  host: 'sc.shareImport.err.host',
  invalid: 'sc.shareImport.err.invalid',
  noPat: 'sc.shareImport.err.noPat',
  patRejected: 'sc.shareImport.err.patRejected',
  forbidden: 'sc.shareImport.err.forbidden',
  notFound: 'sc.shareImport.err.notFound',
  network: 'sc.shareImport.err.network',
  unexpected: 'sc.shareImport.err.unexpected',
  notSc: 'sc.shareImport.err.notSc',
  incomplete: 'sc.shareImport.err.incomplete',
  productRequired: 'sc.shareImport.err.productRequired',
  saveFailed: 'sc.shareImport.err.saveFailed',
  codeRequired: 'sc.shareImport.err.codeRequired',
  codeMismatch: 'sc.shareImport.err.codeMismatch',
  notShared: 'sc.shareImport.err.notShared',
  creatorUseRestore: 'sc.shareImport.err.creatorUseRestore',
  restoreCreatorOnly: 'sc.shareImport.err.restoreCreatorOnly',
} as const;

export type SharedImportErrorKey = (typeof SHARED_IMPORT_ERROR_KEYS)[keyof typeof SHARED_IMPORT_ERROR_KEYS];

/** Semua key teks layar impor. Dipakai tes agar id dan en identik. */
export const SHARED_IMPORT_TEXT_KEYS: readonly string[] = [
  'sc.shareImport.title',
  'sc.shareImport.restoreTitle',
  'sc.shareImport.restoreIntro',
  'sc.shareImport.intro',
  'sc.shareImport.codeLabel',
  'sc.shareImport.codePh',
  'sc.shareImport.sharedBy',
  'sc.shareImport.sharedByPn',
  'sc.shareImport.createdBy',
  'sc.shareImport.createdByOne',
  'sc.shareImport.youAreCreator',
  'sc.shareImport.ownerMark',
  'sc.shareImport.linkLabel',
  'sc.shareImport.linkPh',
  'sc.shareImport.paste',
  'sc.shareImport.pasteEmpty',
  'sc.shareImport.read',
  'sc.shareImport.reading',
  'sc.shareImport.previewTitle',
  'sc.shareImport.projectTitle',
  'sc.shareImport.tcCount',
  'sc.shareImport.summary',
  'sc.shareImport.pass',
  'sc.shareImport.fail',
  'sc.shareImport.blocked',
  'sc.shareImport.notRun',
  'sc.shareImport.import',
  'sc.shareImport.importing',
  'sc.shareImport.snack.imported',
  'sc.shareImport.snack.existing',
  'sc.shareImport.fallbackTitle',
  ...Object.values(SHARED_IMPORT_ERROR_KEYS),
  'dash.menuCollab',
];

/** Hasil membaca teks tempel: link tanpa fragmen, kode 6 digit (bila ada), dan PN pembuat (bila ada). */
export type ShareInput = { link: string; code: string | null; pn: string | null };

const ZERO_WIDTH = /[\u200B\u200C\u200D\uFEFF]/g;
const URL_TOKEN = /https?:\/\/\S+/i;
const CODE_LINE = /(?:kode|code)\s*[:=]?\s*(\d{6})(?!\d)/i;

/**
 * Membaca teks yang ditempel (Requirement 12.4). Bentuk yang dikenali: link berkode `<link>#QAV<kode>.<PN>`
 * (parseShareLink), dan pesan bagikan utuh yang memuat satu link dan baris "Kode: 123456". Fragmen dibuang dari
 * `link` sebelum link diperiksa parseConfluenceFolderUrl. Tidak pernah melempar.
 */
export function readShareInput(raw: string): ShareInput {
  const text = (typeof raw === 'string' ? raw : '').replace(ZERO_WIDTH, '');
  const token = URL_TOKEN.exec(text);
  const parsed = parseShareLink(token ? token[0] : text);
  let code = parsed.code;
  if (code === null && token) {
    const m = CODE_LINE.exec(text);
    if (m) code = m[1];
  }
  return { link: parsed.link, code, pn: parsed.pn };
}

/**
 * Kode yang dipakai untuk verifikasi: kode dari link bila ada, selain itu kode yang diketik user (setelah trim).
 * null bila tidak ada atau bukan 6 digit.
 */
export function resolveShareCode(input: ShareInput, manualCode: string): string | null {
  if (input.code !== null) return input.code;
  const manual = typeof manualCode === 'string' ? manualCode.trim() : '';
  return isValidShareCode(manual) ? manual : null;
}

export type ShareLinkCheck = { ok: true; url: string } | { ok: false; errorKey: SharedImportErrorKey };

/**
 * Memeriksa link yang ditempel: tidak kosong, https, host *.bri.co.id, dan bentuk halaman Confluence yang
 * dikenali (viewpage.action?pageId, /spaces/KEY/pages/ID, /display/KEY/Judul, atau link Share /x/token).
 * Fragmen `#QAV...` dibuang lebih dulu, dan `url` hasilnya tanpa fragmen. Tidak ada panggilan jaringan.
 */
export function validateShareLink(raw: string): ShareLinkCheck {
  const { link } = readShareInput(raw);
  const parsed = parseConfluenceFolderUrl(link);
  if (parsed.ok) return { ok: true, url: link };
  switch (parsed.message) {
    case FOLDER_URL_MESSAGES.blank:
      return { ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.blank };
    case FOLDER_URL_MESSAGES.notHttps:
      return { ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.notHttps };
    case FOLDER_URL_MESSAGES.hostNotAllowed:
      return { ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.host };
    default:
      return { ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.invalid };
  }
}

/** Pemetaan `reason` hasil baca halaman ke key galat. */
export function readFailureKey(reason: SharedPageReadFail['reason']): SharedImportErrorKey {
  switch (reason) {
    case 'config':
      return SHARED_IMPORT_ERROR_KEYS.invalid;
    case 'pat':
      return SHARED_IMPORT_ERROR_KEYS.patRejected;
    case 'forbidden':
      return SHARED_IMPORT_ERROR_KEYS.forbidden;
    case 'notFound':
      return SHARED_IMPORT_ERROR_KEYS.notFound;
    case 'network':
      return SHARED_IMPORT_ERROR_KEYS.network;
    default:
      return SHARED_IMPORT_ERROR_KEYS.unexpected;
  }
}

/** Judul project dari judul halaman: awalan "SC - " dibuang (tanpa membedakan huruf besar kecil) dan spasi tepi dipangkas. */
export function projectTitleFromPage(pageTitle: string | null | undefined): string {
  const raw = typeof pageTitle === 'string' ? pageTitle : '';
  return raw
    .trim()
    .replace(/^sc\s*-\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export type SharedResultSummary = { pass: number; fail: number; blocked: number; notRun: number };

/** Ringkasan hasil TC dari halaman. Hasil null dihitung Not run. */
export function summarizeSharedResults(tcs: readonly Pick<ParsedScTc, 'result'>[]): SharedResultSummary {
  const out: SharedResultSummary = { pass: 0, fail: 0, blocked: 0, notRun: 0 };
  for (const tc of tcs) {
    if (tc.result === 'Pass') out.pass += 1;
    else if (tc.result === 'Fail') out.fail += 1;
    else if (tc.result === 'Blocked') out.blocked += 1;
    else out.notRun += 1;
  }
  return out;
}

/** Pratinjau halaman yang berhasil dibaca dan lolos pemeriksaan "halaman SC". */
export type SharedPreview = {
  /** Judul project (tanpa awalan "SC - "); kosong bila halaman tanpa judul (layar memakai teks cadangan). */
  title: string;
  tcCount: number;
  summary: SharedResultSummary;
  page: { pageId: string; pageUrl: string; parentId: string | null; baseUrl: string };
  tcs: ParsedScTc[];
  /** Pembuat halaman bila diketahui (nama atau PN bisa kosong). `source` menunjukkan asalnya. */
  creator: { pn: string; name: string; source: 'share' | 'history' | 'unknown' } | null;
  /** true bila user yang login adalah pembuat halaman: kode dilewati dan project dibuat sebagai milik pembuat. */
  isCreator: boolean;
  /** Key Test Set dari `qav.meta`, hanya dibaca untuk pembuat. */
  jiraTestSetKey: string | null;
};
export type PreviewOutcome =
  | { ok: true; preview: SharedPreview }
  | { ok: false; errorKey: SharedImportErrorKey };
/** Hasil verifikasi kode terhadap halaman (bentuk sama dengan hasil verifyShareCode di services/scCollab). */
export type SharedVerifyResult =
  | { ok: true; status: 'valid'; creatorPn: string; creatorName: string }
  | { ok: true; status: 'invalid' | 'notShared' }
  | { ok: false; reason: SharedPageReadFail['reason']; message: string };
/** Hasil membaca pembuat halaman (bentuk sama dengan readPageCreator di services/scCollab). */
export type SharedCreatorRead =
  | { ok: true; creator: ResolvedCreator }
  | { ok: false; reason: SharedPageReadFail['reason']; message: string };
/** Mode layar impor: 'collab' (Import From SC Page, kode wajib, pembuat ditolak) atau 'restore' (hanya pembuat, tanpa kode). */
export type ShareImportMode = 'collab' | 'restore';
export type PreviewDeps = {
  /** true bila PAT Confluence tersimpan. Dipanggil sebelum pembacaan halaman. */
  hasPat: () => Promise<boolean>;
  /** Membaca halaman dari link (readScPageByLink dengan dependensi sesi). */
  read: (url: string) => Promise<SharedPageReadResult>;
  /** Memverifikasi kode terhadap hash `qav.share` halaman yang baru dibaca (verifyShareCode dengan dependensi sesi). */
  verify: (input: { pageId: string; pageUrl: string; code: string }) => Promise<SharedVerifyResult>;
  /** User yang login (PN dan nama tampilan). Tanpa ini user tidak pernah dianggap pembuat. */
  user?: () => Promise<CreatorUser>;
  /** Membaca pembuat halaman (readPageCreator). Tanpa ini pembuat dianggap tidak diketahui. */
  readCreator?: (input: { pageId: string; pageUrl: string }) => Promise<SharedCreatorRead>;
  /** Membaca key Test Set dari `qav.meta` (hanya dipanggil untuk pembuat). Kegagalan dianggap tidak ada. */
  readTestSetKey?: (input: { pageId: string; pageUrl: string }) => Promise<string | null>;
};
/**
 * Alur "Baca halaman": validasi link (fragmen `#QAV...` dibuang), cek PAT (tanpa PAT tidak ada panggilan jaringan),
 * baca halaman, tolak halaman tanpa TC, lalu baca pembuat halaman SEBELUM kode diminta.
 *
 * Mode 'restore': hanya pembuat terbukti (isCreatorOf true) yang diterima, tanpa kode dan tanpa verifyShareCode;
 *   kode di link diabaikan. Bukan pembuat, tidak diketahui, atau galat membaca pembuat: `restoreCreatorOnly`.
 * Mode 'collab': kode selalu wajib. Pembuat terbukti ditolak (`creatorUseRestore`). Selain itu, tanpa kode hasilnya
 *   `codeRequired` (layar lalu menampilkan kolom kode). Kode diverifikasi terhadap hash di halaman: 'invalid'
 *   menghasilkan "Kode tidak sesuai" dan 'notShared' menghasilkan "Link ini belum dibagikan lewat QAvolution".
 *   Tidak ada jalan masuk lewat pengakuan sendiri.
 * Tidak pernah melempar.
 */
export async function previewSharedLink(
  raw: string,
  deps: PreviewDeps,
  manualCode: string,
  mode: ShareImportMode,
): Promise<PreviewOutcome> {
  const checked = validateShareLink(raw);
  if (!checked.ok) return { ok: false, errorKey: checked.errorKey };
  const code = resolveShareCode(readShareInput(raw), manualCode);
  try {
    if (!(await deps.hasPat())) return { ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.noPat };
    const read = await deps.read(checked.url);
    if (!read.ok) return { ok: false, errorKey: readFailureKey(read.reason) };
    if (!Array.isArray(read.tcs) || read.tcs.length === 0) {
      return { ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.notSc };
    }
    const ref = { pageId: read.pageId, pageUrl: read.pageUrl };
    const base = {
      title: projectTitleFromPage(read.title),
      tcCount: read.tcs.length,
      summary: summarizeSharedResults(read.tcs),
      page: { pageId: read.pageId, pageUrl: read.pageUrl, parentId: read.parentId, baseUrl: read.baseUrl },
      tcs: read.tcs,
    };
    let resolved: ResolvedCreator | null = null;
    let isCreator = false;
    try {
      const got = deps.readCreator ? await deps.readCreator(ref) : null;
      if (got && got.ok) {
        resolved = got.creator;
        if (deps.user && resolved.source !== 'unknown') isCreator = isCreatorOf(await deps.user(), resolved);
      }
    } catch {
      isCreator = false; // galat membaca pembuat: perlakukan sebagai bukan pembuat
    }
    const known = resolved !== null && resolved.source !== 'unknown';
    const knownCreator = known
      ? { pn: resolved?.pn ?? '', name: resolved?.name ?? '', source: resolved?.source ?? ('unknown' as const) }
      : null;
    if (mode === 'collab' && isCreator) return { ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.creatorUseRestore };
    if (mode === 'restore' && !isCreator) return { ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.restoreCreatorOnly };
    if (isCreator) {
      let jiraTestSetKey: string | null = null;
      try {
        const key = deps.readTestSetKey ? await deps.readTestSetKey(ref) : null;
        jiraTestSetKey = typeof key === 'string' && key.trim() !== '' ? key.trim() : null;
      } catch {
        jiraTestSetKey = null;
      }
      return { ok: true, preview: { ...base, creator: knownCreator, isCreator: true, jiraTestSetKey } };
    }
    if (code === null) return { ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.codeRequired };
    const verified = await deps.verify({ ...ref, code });
    if (!verified.ok) return { ok: false, errorKey: readFailureKey(verified.reason) };
    if (verified.status === 'notShared') return { ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.notShared };
    if (verified.status !== 'valid') return { ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.codeMismatch };
    return {
      ok: true,
      preview: {
        ...base,
        creator: { pn: verified.creatorPn, name: verified.creatorName, source: 'share' },
        isCreator: false,
        jiraTestSetKey: null,
      },
    };
  } catch {
    return { ok: false, errorKey: SHARED_IMPORT_ERROR_KEYS.unexpected };
  }
}
