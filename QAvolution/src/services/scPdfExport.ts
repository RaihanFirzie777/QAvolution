// Phase 12: Export PDF SC Page (Requirement 35, 36, 40).
// Bagian lokal: PDF_Lokal dari ScDocument lewat PdfPort (expo-print hanya diimpor services/pdfAdapters.ts).
// Endpoint_PDF_Confluence (task 45.1) dicoba lebih dulu untuk project ber-SC_Page. Mode_Link (task 46.1,
// Requirement 37): exportFromLink membaca SC_Page dari link, mencoba Endpoint_PDF_Confluence, lalu PDF_Lokal dari
// body storage halaman dengan gambar unduhan di `cache/sc-export/link/img/`.
// Phase 12 Enhancement task 48.1 (Requirement 42.4, 42.5): berkas per tab di `cache/sc-export/<tab>/`
// (`ScExportDeps.tab`); clearExportCache dengan tab hanya menghapus folder tab itu, tanpa tab seluruh `sc-export/`.
// Tidak pernah throw ke pemanggil; hasil dan pesan tidak memuat PAT, header, atau isi berkas.
import type { ConfluenceAuth } from '../types/confluence';
import { isAllowedHost } from '../utils/confluenceFolderUrl';
import type { ScPdfLabels } from '../utils/scPdfHtml';
import { PDF_PAGE_SIZE, buildScPdfHtml, pdfFileName } from '../utils/scPdfHtml';
import type { ScCaptureItem, ScDocument } from '../utils/scDocument';
import { scDocumentFromPage, scTitleFromPageTitle } from '../utils/scDocument';
import { fallbackReason, type ExportSource, type ExportTab, type FallbackReason } from '../utils/scExportState';
import { authHeaders, hostOf } from './confluence';
import {
  createConfluenceAttachmentFetcher,
  type AttachmentFetchResult,
  type CacheDownloadPort,
  type ConfluenceAttachmentFetcher,
} from './confluenceAttachments';
import { PUBLISH_MESSAGES, prepareFolderLink, type PreparedLink, type PublishDeps } from './confluencePublish';
import { readScPageWithEvidence } from './confluenceSync';
import { isCachePath } from './evidenceStorage';
import { PDF_MIME, PDF_UNAVAILABLE, type PdfPort } from './pdfAdapters';

/** Folder Cache_Export relatif terhadap cacheDirectory: PDF hasil dan `img/` gambar unduhan Mode_Link. */
export const SC_EXPORT_DIR = 'sc-export/';

/** Subfolder per tab di Cache_Export. Hanya nilai di sini yang dapat menjadi bagian jalur. */
const EXPORT_TAB_DIRS: Readonly<Record<ExportTab, string>> = Object.freeze({
  project: 'project/',
  link: 'link/',
});

/** Kunci galat PDF_Lokal (i18n/locales/scExport.ts). */
export const SCX_ERROR_PDF_UNAVAILABLE = 'scx.error.pdfUnavailable';
export const SCX_ERROR_BUILD = 'scx.error.build';

/** Kunci galat Mode_Link (Requirement 37.4 sampai 37.6). */
export const SCX_ERROR_PAT = 'scx.error.pat';
export const SCX_ERROR_READ = 'scx.error.read';
export const SCX_ERROR_NOT_SC = 'scx.error.notSc';

/** Subfolder gambar unduhan Mode_Link di folder tab Cache_Export (`<cache>/sc-export/link/img/`). */
export const SC_EXPORT_IMG_DIR = 'img/';

/** Langkah yang dilaporkan ke Layar_Export lewat onStep. */
export type ExportStep = 'resolving' | 'confluence' | 'building';

export type ExportOutcome =
  | { ok: true; source: ExportSource; uri: string; fileName: string; reason?: FallbackReason }
  | { ok: false; messageKey: string; retryable: boolean };

export type ScExportDeps = {
  publish: PublishDeps;
  pdf: PdfPort;
  /** Port unduh lampiran untuk gambar cadangan Mode_Link (cache/sc-export/<tab>/img/). */
  attachmentPort: CacheDownloadPort;
  /** Label PDF dari i18n (`scx.pdf.*`). */
  labels: ScPdfLabels;
  now: () => Date;
  /** Tab asal export; PDF hasil dan berkas sementara ditulis ke `cache/sc-export/<tab>/`. */
  tab: ExportTab;
};

/**
 * Sumber gambar evidence untuk PDF_Lokal: uri berkas yang dapat dibaca `PdfPort.readBase64` (berkas lokal atau
 * berkas unduhan di cache), atau null bila gambar tidak tersedia. buildLocalPdf membaca isinya sebagai base64.
 */
export type ScImageSource = (item: ScCaptureItem) => Promise<string | null>;

/** Sumber gambar Versi_Lokal: `item.localUri` (evidence.uri di HP). */
export const localImageSource: ScImageSource = async (item) =>
  typeof item.localUri === 'string' && item.localUri !== '' ? item.localUri : null;

/** Sumber gambar dari fetcher lampiran Confluence: unduh ke cache, uri berkas unduhan; gagal menjadi null. */
export function fetcherImageSource(fetcher: {
  fetch(filename: string): Promise<AttachmentFetchResult>;
}): ScImageSource {
  return async (item) => {
    const res = await fetcher.fetch(item.filename);
    return res.ok ? res.uri : null;
  };
}

export type LocalPdfResult = { ok: true; uri: string } | { ok: false; messageKey: string; retryable: boolean };

/** Nama berkas aman: [A-Za-z0-9 ._-], diakhiri ".pdf", tidak diawali "."; selain itu "SC.pdf". */
const SAFE_PDF_NAME = /^[A-Za-z0-9 _-][A-Za-z0-9 ._-]{0,119}\.pdf$/;

function safePdfName(fileName: string): string {
  return typeof fileName === 'string' && SAFE_PDF_NAME.test(fileName) ? fileName : 'SC.pdf';
}

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  jpg: 'jpeg',
  jpeg: 'jpeg',
  png: 'png',
  gif: 'gif',
  webp: 'webp',
  bmp: 'bmp',
  heic: 'heic',
  heif: 'heif',
};

/** Subtipe MIME gambar dari ekstensi nama berkas; ekstensi lain dianggap jpeg (format evidence bawaan). */
function imageMimeOf(filename: string): string {
  const dot = filename.lastIndexOf('.');
  const ext = dot >= 0 ? filename.slice(dot + 1).toLowerCase() : '';
  return IMAGE_MIME_BY_EXT[ext] ?? 'jpeg';
}

function rootOf(cacheRoot: string): string {
  return cacheRoot.endsWith('/') ? cacheRoot : `${cacheRoot}/`;
}

/**
 * Folder Cache_Export: tanpa tab `<cacheDirectory>sc-export/`, dengan tab `<cacheDirectory>sc-export/<tab>/`.
 * Null tanpa cacheDirectory atau bila tab bukan `project`/`link`.
 */
export function scExportDir(port: Pick<PdfPort, 'cacheRoot'>, tab?: ExportTab): string | null {
  const root = port.cacheRoot();
  if (typeof root !== 'string' || root === '') return null;
  const base = `${rootOf(root)}${SC_EXPORT_DIR}`;
  if (tab === undefined) return base;
  const sub = Object.prototype.hasOwnProperty.call(EXPORT_TAB_DIRS, tab) ? EXPORT_TAB_DIRS[tab] : undefined;
  return typeof sub === 'string' ? `${base}${sub}` : null;
}

/** Data URI satu gambar, dibaca saat diperlukan. Galat sumber atau baca menjadi null (nama dengan label gagal). */
async function imageDataUri(item: ScCaptureItem, port: PdfPort, imageSource: ScImageSource): Promise<string | null> {
  try {
    const uri = await imageSource(item);
    if (typeof uri !== 'string' || uri === '') return null;
    const base64 = (await port.readBase64(uri)).replace(/\s+/g, '');
    if (base64 === '') return null;
    return `data:image/${imageMimeOf(item.filename)};base64,${base64}`;
  } catch {
    return null;
  }
}

/**
 * PDF_Lokal (Requirement 36): gambar dibaca satu per satu sebagai base64 menjadi data URI (gagal menjadi null),
 * HTML dari buildScPdfHtml, printToFile dengan PDF_PAGE_SIZE (A4), lalu berkas dipindah ke
 * `<cache>/sc-export/<tab>/<fileName>` (tanpa tab `<cache>/sc-export/<fileName>`). Modul expo-print tidak ada
 * menjadi `scx.error.pdfUnavailable` (tidak retryable); galat cetak atau berkas lain menjadi `scx.error.build`
 * (retryable).
 */
export async function buildLocalPdf(
  doc: ScDocument,
  port: PdfPort,
  fileName: string,
  labels: ScPdfLabels,
  imageSource: ScImageSource,
  tab?: ExportTab,
): Promise<LocalPdfResult> {
  const buildFailed: LocalPdfResult = { ok: false, messageKey: SCX_ERROR_BUILD, retryable: true };
  const dir = scExportDir(port, tab);
  if (dir === null) return buildFailed;
  const target = `${dir}${safePdfName(fileName)}`;

  // Satu gambar per waktu, agar memori tidak menampung banyak pembacaan base64 bersamaan.
  const dataUris = new Map<ScCaptureItem, string | null>();
  for (const tc of doc.tcs) {
    for (const capture of tc.captures) {
      for (const item of capture.items) {
        if (item.kind !== 'image' || dataUris.has(item)) continue;
        dataUris.set(item, await imageDataUri(item, port, imageSource));
      }
    }
  }

  let printed: string;
  try {
    const html = buildScPdfHtml(doc, (item) => dataUris.get(item) ?? null, labels);
    dataUris.clear();
    printed = await port.printToFile(html, { width: PDF_PAGE_SIZE.width, height: PDF_PAGE_SIZE.height });
  } catch (e) {
    if (e instanceof Error && e.message === PDF_UNAVAILABLE) {
      return { ok: false, messageKey: SCX_ERROR_PDF_UNAVAILABLE, retryable: false };
    }
    return buildFailed;
  }

  try {
    await port.ensureDir(dir);
    await port.remove(target); // berkas lama dengan nama sama; idempotent
    await port.move(printed, target);
    return { ok: true, uri: target };
  } catch {
    await port.remove(printed).catch(() => undefined);
    return buildFailed;
  }
}

// ---------------------------------------------------------------------------
// Endpoint_PDF_Confluence (Requirement 35)
// ---------------------------------------------------------------------------

/** Batas waktu unduhan Endpoint_PDF_Confluence (Requirement 35.5). */
export const CONFLUENCE_PDF_TIMEOUT_MS = 60_000;

/** Hasil unduhan PDF Confluence. `status` hanya diisi untuk `http`. Tidak pernah memuat PAT, header, atau isi. */
export type ConfluencePdfResult =
  | { ok: true; uri: string }
  | { ok: false; kind: 'not_pdf' | 'http' | 'network' | 'timeout' | 'host_not_allowed'; status?: number };

/** URL Endpoint_PDF_Confluence (flyingpdf) untuk satu halaman. `base` tanpa garis miring penutup. */
export function confluencePdfUrl(base: string, pageId: string): string {
  return `${base}/spaces/flyingpdf/pdfpageexport.action?pageId=${encodeURIComponent(pageId)}`;
}

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/**
 * Dekode awalan base64 sampai `maxBytes` byte, tanpa Buffer atau atob (keduanya tidak dijamin ada di React Native).
 * Spasi diabaikan, `=` mengakhiri data. Karakter di luar alfabet base64 standar mengembalikan null.
 */
function base64PrefixBytes(input: string, maxBytes: number): number[] | null {
  const s = input.replace(/\s+/g, '');
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < s.length && out.length < maxBytes; i++) {
    const c = s.charAt(i);
    if (c === '=') break;
    const v = BASE64_ALPHABET.indexOf(c);
    if (v < 0) return null;
    buffer = ((buffer << 6) | v) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return out;
}

/** Byte `%PDF-`. */
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d];

/** true bila byte hasil dekode base64 diawali `%PDF-` (Requirement 35.2). Base64 rusak atau terlalu pendek: false. */
export function isPdfMagic(firstBytesBase64: string): boolean {
  if (typeof firstBytesBase64 !== 'string') return false;
  const bytes = base64PrefixBytes(firstBytesBase64, PDF_MAGIC.length);
  return bytes !== null && bytes.length === PDF_MAGIC.length && PDF_MAGIC.every((b, i) => bytes[i] === b);
}

/** Hapus berkas unduhan (idempotent, hanya di dalam cache lewat PdfPort.remove); galat diabaikan. */
async function removeQuietly(port: PdfPort, uri: string | null | undefined): Promise<void> {
  if (typeof uri !== 'string' || uri === '') return;
  try {
    await port.remove(uri);
  } catch {
    // Pembersihan berkas sementara bersifat best effort.
  }
}

/**
 * Unduh Endpoint_PDF_Confluence ke `target` (di dalam cache), Requirement 35.2 sampai 35.7 dan 40.3:
 * 1. Host dari `base` gagal `isAllowedHost` menjadi `host_not_allowed` tanpa request.
 * 2. `port.download` dengan `authHeaders(auth)`, `X-Atlassian-Token: no-check`, dan `Accept: application/pdf`.
 *    Lewat batas waktu: berkas sebagian dihapus, `timeout`. Galat lempar (jaringan): `network`.
 * 3. Status bukan 200: berkas dihapus, `http` dengan status.
 * 4. Delapan byte pertama dibaca sebagai base64; bukan `%PDF-` (mis. halaman login atau XSRF HTML dengan status
 *    200): berkas dihapus, `not_pdf`.
 * Folder induk `target` dibuat sebelum unduhan. Tidak pernah melempar.
 */
export async function downloadConfluencePdf(a: {
  base: string;
  pageId: string;
  auth: ConfluenceAuth;
  allowedHostSuffixes: readonly string[];
  port: PdfPort;
  target: string;
  timeoutMs?: number;
}): Promise<ConfluencePdfResult> {
  const { port, target } = a;
  const host = hostOf(a.base);
  if (host === null || !isAllowedHost(host, a.allowedHostSuffixes)) return { ok: false, kind: 'host_not_allowed' };

  const base = a.base.trim().replace(/\/+$/, '');
  let res: Awaited<ReturnType<PdfPort['download']>>;
  try {
    await port.ensureDir(target.slice(0, target.lastIndexOf('/') + 1));
    res = await port.download({
      url: confluencePdfUrl(base, a.pageId),
      target,
      headers: { ...authHeaders(a.auth), 'X-Atlassian-Token': 'no-check', Accept: PDF_MIME },
      timeoutMs: a.timeoutMs ?? CONFLUENCE_PDF_TIMEOUT_MS,
    });
  } catch {
    await removeQuietly(port, target);
    return { ok: false, kind: 'network' };
  }

  if ('timedOut' in res) {
    await removeQuietly(port, target);
    return { ok: false, kind: 'timeout' };
  }
  if (res.status !== 200) {
    if (res.uri !== target) await removeQuietly(port, res.uri);
    await removeQuietly(port, target);
    return { ok: false, kind: 'http', status: res.status };
  }

  const uri = typeof res.uri === 'string' && res.uri !== '' ? res.uri : target;
  let head = '';
  try {
    head = await port.readBase64(uri, { position: 0, length: 8 });
  } catch {
    head = '';
  }
  if (!isPdfMagic(head)) {
    await removeQuietly(port, uri);
    return { ok: false, kind: 'not_pdf' };
  }
  return { ok: true, uri };
}

/** Subfolder unduhan sementara Endpoint_PDF_Confluence di Cache_Export; tidak bertabrakan dengan nama PDF hasil. */
const CONFLUENCE_DOWNLOAD_NAME = 'dl/confluence.pdf';

/**
 * Alasan cadangan dari kegagalan prepareFolderLink (Mode_Project): PAT kosong `no_pat`; PAT ditolak `http` dengan
 * status penolakan (401 atau 403, bawaan 401); host ditolak `host_not_allowed`; jaringan atau timeout `network`; HTTP lain `http` dengan status; link tidak
 * dikenali `no_sc_page` (halaman tidak dapat dicapai dari link tersimpan).
 */
function prepFallbackReason(prep: Extract<PreparedLink, { ok: false }>): FallbackReason {
  const failure = prep.failure;
  if (failure?.kind === 'pat') {
    return prep.message === PUBLISH_MESSAGES.patMissing
      ? { kind: 'no_pat' }
      : { kind: 'http', status: failure.status ?? 401 };
  }
  if (failure?.kind === 'client') {
    const e = failure.error;
    switch (e.kind) {
      case 'host_not_allowed':
        return { kind: 'host_not_allowed' };
      case 'sso_rejected':
        return { kind: 'http', status: 401 };
      case 'http':
        return { kind: 'http', status: e.status };
      case 'bad_response':
        return typeof e.status === 'number' ? { kind: 'http', status: e.status } : { kind: 'network' };
      default:
        return { kind: 'network' };
    }
  }
  return prep.reason === 'config' ? { kind: 'no_sc_page' } : { kind: 'network' };
}

type ConfluenceAttempt = { ok: true; uri: string } | { ok: false; reason: FallbackReason };

/**
 * Percobaan PDF_Confluence Mode_Project: host link SC_Page diperiksa sebelum request, lalu prepareFolderLink
 * (autentikasi dan resolusi short link), downloadConfluencePdf ke Cache_Export, dan pindah ke
 * `<cache>/sc-export/<tab>/<fileName>`. Galat tak terduga (termasuk gagal pindah berkas) menjadi cadangan `network`.
 */
async function tryConfluencePdf(
  scPage: { pageId: string; pageUrl: string },
  deps: ScExportDeps,
  fileName: string,
): Promise<ConfluenceAttempt> {
  try {
    const host = hostOf(scPage.pageUrl);
    if (host === null || !isAllowedHost(host, deps.publish.allowedHostSuffixes)) {
      return { ok: false, reason: { kind: 'host_not_allowed' } };
    }
    const dir = scExportDir(deps.pdf, deps.tab);
    if (dir === null) return { ok: false, reason: { kind: 'network' } };

    const prep = await prepareFolderLink(scPage.pageUrl, deps.publish);
    if (!prep.ok) return { ok: false, reason: prepFallbackReason(prep) };

    const pageId = scPage.pageId.trim() !== '' ? scPage.pageId.trim() : (prep.link.pageId ?? '');
    return await confluencePdfInto({ base: prep.base, pageId, auth: prep.auth }, deps, dir, fileName);
  } catch {
    return { ok: false, reason: { kind: 'network' } };
  }
}

/**
 * downloadConfluencePdf ke `<dir>dl/confluence.pdf`, lalu pindah ke `<dir><fileName>` (Mode_Project dan Mode_Link).
 * Gagal unduh menjadi reason dari hasil unduhan; gagal pindah berkas menjadi `network` (berkas unduhan dihapus).
 */
async function confluencePdfInto(
  page: { base: string; pageId: string; auth: ConfluenceAuth },
  deps: ScExportDeps,
  dir: string,
  fileName: string,
): Promise<ConfluenceAttempt> {
  const res = await downloadConfluencePdf({
    base: page.base,
    pageId: page.pageId,
    auth: page.auth,
    allowedHostSuffixes: deps.publish.allowedHostSuffixes,
    port: deps.pdf,
    target: `${dir}${CONFLUENCE_DOWNLOAD_NAME}`,
  });
  if (!res.ok) return { ok: false, reason: fallbackReason(res) ?? { kind: 'network' } };

  const target = `${dir}${fileName}`;
  try {
    await deps.pdf.remove(target); // berkas lama dengan nama sama; idempotent
    await deps.pdf.move(res.uri, target);
    return { ok: true, uri: target };
  } catch {
    await removeQuietly(deps.pdf, res.uri);
    return { ok: false, reason: { kind: 'network' } };
  }
}

/**
 * Hapus Cache_Export (best effort): dengan tab hanya `<cache>/sc-export/<tab>/` (berkas tab lain tetap), tanpa tab
 * seluruh `<cache>/sc-export/`. Jalur di luar cacheDirectory tidak pernah dihapus.
 */
export async function clearExportCache(port: PdfPort, tab?: ExportTab): Promise<void> {
  const dir = scExportDir(port, tab);
  if (dir === null || !isCachePath(dir, port.cacheRoot())) return;
  try {
    await port.remove(dir);
  } catch {
    // Pembersihan cache bersifat best effort.
  }
}

/** true bila SC_Page punya pageId tidak kosong (sama dengan `hasScPage` di exportableProjects). */
function hasPageId(scPage: { pageId: string; pageUrl: string } | undefined): scPage is { pageId: string; pageUrl: string } {
  return !!scPage && typeof scPage.pageId === 'string' && scPage.pageId.trim() !== '';
}

/**
 * Export Mode_Project (Requirement 35):
 * 1. Tanpa SC_Page (pageId kosong): langsung PDF_Lokal dengan reason `no_sc_page`, tanpa request.
 * 2. Dengan SC_Page: langkah `confluence`, host link SC_Page diperiksa (`host_not_allowed` tanpa request), lalu
 *    prepareFolderLink (PAT kosong `no_pat` tanpa request ke Confluence, PAT ditolak `http` 401/403, jaringan
 *    `network`), lalu downloadConfluencePdf. PDF valid dipindah ke `<cache>/sc-export/<tab>/<pdfFileName>` dan selesai
 *    dengan `source: 'confluence'` tanpa reason.
 * 3. Selain itu langkah `building`: PDF_Lokal dari doc dengan reason cadangan.
 * Hasil tidak pernah memuat PAT. Tidak pernah melempar.
 */
export async function exportFromProject(
  input: { doc: ScDocument; scPage?: { pageId: string; pageUrl: string }; linkUrl: string | null },
  deps: ScExportDeps,
  onStep: (s: ExportStep) => void,
): Promise<ExportOutcome> {
  try {
    const fileName = safePdfName(pdfFileName(input.doc.meta.title));
    let reason: FallbackReason = { kind: 'no_sc_page' };
    if (hasPageId(input.scPage)) {
      onStep('confluence');
      const attempt = await tryConfluencePdf(input.scPage, deps, fileName);
      if (attempt.ok) return { ok: true, source: 'confluence', uri: attempt.uri, fileName };
      reason = attempt.reason;
    }
    onStep('building');
    const built = await buildLocalPdf(input.doc, deps.pdf, fileName, deps.labels, localImageSource, deps.tab);
    if (!built.ok) return { ok: false, messageKey: built.messageKey, retryable: built.retryable };
    return { ok: true, source: 'local', uri: built.uri, fileName, reason };
  } catch {
    return { ok: false, messageKey: SCX_ERROR_BUILD, retryable: true };
  }
}

// ---------------------------------------------------------------------------
// Mode_Link (Requirement 37)
// ---------------------------------------------------------------------------

/**
 * Fetcher gambar cadangan Mode_Link ke `<cache>/sc-export/<tab>/img/` lewat `deps.attachmentPort`. Folder hanya dihapus
 * bila berada di dalam cacheDirectory (PdfPort.remove). `auth` hanya diteruskan di memori.
 */
function linkImageFetcher(
  page: { base: string; pageId: string; auth: ConfluenceAuth },
  deps: ScExportDeps,
  dir: string,
): ConfluenceAttachmentFetcher {
  return createConfluenceAttachmentFetcher({
    base: page.base,
    pageId: page.pageId,
    auth: page.auth,
    allowedHostSuffixes: deps.publish.allowedHostSuffixes,
    dir: `${dir}${SC_EXPORT_IMG_DIR}`,
    port: deps.attachmentPort,
    removeDir: async (d) => {
      if (isCachePath(d, deps.pdf.cacheRoot())) await deps.pdf.remove(d);
    },
  });
}

/**
 * Export Mode_Link (Requirement 37). Link sudah divalidasi Layar_Export (parseConfluenceFolderUrl dan host).
 * 1. Langkah `resolving`: readScPageWithEvidence({ link: url }) menyelesaikan link (short `/x/<token>`,
 *    `/display/KEY/Judul`, `/spaces/KEY/pages/ID`, `viewpage.action?pageId=`) lalu membaca body dan judul halaman.
 *    PAT kosong atau ditolak menjadi `scx.error.pat` (tanpa cadangan; PAT kosong tanpa request). Gagal lain
 *    menjadi `scx.error.read` dengan `retryable: true`.
 * 2. Halaman tanpa TC menjadi `scx.error.notSc` tanpa PDF.
 * 3. Langkah `confluence`: downloadConfluencePdf; PDF valid dipindah ke `<cache>/sc-export/<tab>/<pdfFileName>` dan
 *    selesai dengan `source: 'confluence'` tanpa reason.
 * 4. Langkah `building`: scDocumentFromPage dengan judul halaman tanpa "SC - " dan produk, status, serta PN null
 *    (ditulis `-` di Sampul). Gambar diunduh ke `<cache>/sc-export/<tab>/img/` lalu dibaca base64; gambar gagal menjadi
 *    nama berkas dengan label gagal dimuat. Folder gambar dihapus setelah PDF dibuat. Hasil `source: 'local'` dengan
 *    reason cadangan.
 * Hasil tidak pernah memuat PAT. Tidak pernah melempar.
 */
export async function exportFromLink(
  url: string,
  deps: ScExportDeps,
  onStep: (s: ExportStep) => void,
): Promise<ExportOutcome> {
  try {
    onStep('resolving');
    const page = await readScPageWithEvidence({ link: url }, deps.publish);
    if (!page.ok) {
      return page.reason === 'pat'
        ? { ok: false, messageKey: SCX_ERROR_PAT, retryable: false }
        : { ok: false, messageKey: SCX_ERROR_READ, retryable: true };
    }
    if (page.tcs.length === 0) return { ok: false, messageKey: SCX_ERROR_NOT_SC, retryable: false };

    const title = scTitleFromPageTitle(page.title);
    const fileName = safePdfName(pdfFileName(title));
    const dir = scExportDir(deps.pdf, deps.tab);

    onStep('confluence');
    let reason: FallbackReason = { kind: 'network' };
    if (dir !== null) {
      let attempt: ConfluenceAttempt;
      try {
        attempt = await confluencePdfInto(page, deps, dir, fileName);
      } catch {
        attempt = { ok: false, reason: { kind: 'network' } };
      }
      if (attempt.ok) return { ok: true, source: 'confluence', uri: attempt.uri, fileName };
      reason = attempt.reason;
    }

    onStep('building');
    const doc = scDocumentFromPage(page.tcs, page.evidence, {
      title,
      productName: null,
      status: null,
      testerPn: null,
      exportedAt: deps.now().toISOString(),
    });
    const fetcher = dir !== null ? linkImageFetcher(page, deps, dir) : null;
    const imageSource: ScImageSource = fetcher !== null ? fetcherImageSource(fetcher) : async () => null;
    try {
      const built = await buildLocalPdf(doc, deps.pdf, fileName, deps.labels, imageSource, deps.tab);
      if (!built.ok) return { ok: false, messageKey: built.messageKey, retryable: built.retryable };
      return { ok: true, source: 'local', uri: built.uri, fileName, reason };
    } finally {
      // Gambar sudah disematkan di PDF; folder img/ tidak diperlukan lagi.
      if (fetcher !== null) await fetcher.cleanup();
    }
  } catch {
    return { ok: false, messageKey: SCX_ERROR_BUILD, retryable: true };
  }
}
