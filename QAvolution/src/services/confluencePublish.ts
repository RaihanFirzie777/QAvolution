// Phase 4: orkestrator publikasi hasil run ke Confluence.
// Bergantung hanya pada antarmuka ConfluenceClient. Tidak pernah throw, dan tidak ada state
// atau pesan yang memuat kredensial. Satu-satunya log adalah console.warn "[confluence-attach]"
// untuk lampiran yang gagal (nama berkas, ukuran, tipe konten, jenis, status), tanpa URI atau token.
import { DEVICE_LABELS } from '../constants/config';
import type { ConfluenceAuth, ConfluenceCredential, ConfluenceState } from '../types/confluence';
import type { ProjectRun, RunTestCaseResult, ScenarioTestCase, ScPageRef } from '../types/scenario';
import { attachmentPlan, buildConfluenceStorageBody } from '../utils/confluenceBody';
import type { AttachmentPlanItem, ExistingFilenames } from '../utils/confluenceBody';
import { parseConfluenceFolderUrl } from '../utils/confluenceFolderUrl';
import type { FolderLink } from '../utils/confluenceFolderUrl';
import { applyTcUpdates, removeAttachmentRefs } from '../utils/confluenceTcUpdate';
import type { TcPageUpdate } from '../utils/confluenceTcUpdate';
import { patchJiraMacrosInScBody } from '../utils/scPageJiraPatch';
import { buildScPageTitle } from '../utils/scTitle';
import { CONFLUENCE_MESSAGES } from './confluence';
import type { ConfluenceClient, ConfluenceError } from './confluence';
import { findScPageInFolder, findTcSectionsOnPage } from './confluenceSearch';

export type PublishDeps = {
  client: ConfluenceClient;
  allowedHostSuffixes: readonly string[];
  /** Katalog Daftar_Device. Bawaan DEVICE_LABELS. */
  deviceLabels?: readonly string[];
  session: { tokenId: string } | null;
  loadToken(): Promise<ConfluenceCredential | null>;
  /** Dipanggil saat Confluence menolak PAT tersimpan (401/403). Dihubungkan ke markExpired. */
  onPatRejected?: () => Promise<void>;
  fileExists(uri: string): Promise<boolean>;
  /** Ukuran berkas dalam byte, atau null bila tidak bisa dibaca. Tanpa dep ini ukuran dianggap tidak diketahui. */
  fileSize?(uri: string): Promise<number | null>;
  save(next: ConfluenceState): void;
  now(): Date;
  /** Percobaan ulang per lampiran untuk kegagalan sementara (jaringan, timeout, 429/5xx). Bawaan 0. */
  uploadRetries?: number;
  /** Jeda dasar antar percobaan ulang dalam ms, dikali nomor percobaan. Bawaan 1500. */
  retryDelayMs?: number;
};

export type PublishInput = {
  run: ProjectRun;
  testCases: ScenarioTestCase[];
  projectTitle: string;
  folderUrl: string | null;
  /** Halaman SC project (project.scPage). Dipakai bila run belum punya halaman sendiri. */
  scPage?: ScPageRef | null;
  /** Opsional. project.jiraTestKeys (tcId -> key Test) untuk kolom No. Test Case di halaman baru. */
  jiraTestKeys?: Record<string, string>;
  /** Opsional. PN tester untuk sufiks nama lampiran (TCxx_Device_n_PN). Tanpa PN, nama bentuk lama. */
  testerPn?: string | null;
  /** Opsional (task 17.1). Nama berkas evidence terkirim (project.sentFilenames). Tanpa ini, penamaan lama. */
  existingFilenames?: ExistingFilenames;
};

/** Rincian satu lampiran yang gagal, untuk kartu hasil. Tidak disimpan di App_State. */
export type AttachmentFailureDetail = {
  filename: string;
  kind: AttachmentFailureKind;
  code: string;
  status?: number;
  /** true bila berkas ada tetapi 0 byte. */
  empty?: boolean;
};

export type PublishOutcome = {
  confluence: ConfluenceState;
  message: string;
  /** Hanya terisi bila ada lampiran yang gagal pada publikasi ini. */
  attachmentFailures?: AttachmentFailureDetail[];
  /**
   * Alasan SC tidak dibuat: 'duplicate' bila judul sudah ada di folder, 'searchFailed' bila
   * pencarian judul gagal (Requirement 15.2 dan 15.3). Tidak ada halaman yang dibuat pada kedua kasus.
   */
  reason?: ScBlockReason;
};

export type ScBlockReason = 'duplicate' | 'searchFailed';

export type AuthResult =
  | { ok: true; auth: ConfluenceAuth; displayName: string | null }
  | {
      ok: false;
      reason: 'sso_rejected' | 'pat_missing' | 'pat_rejected' | 'error';
      message: string;
      /** Galat klien di balik reason 'error' (mis. jaringan), untuk pemanggil yang perlu membedakannya. */
      error?: ConfluenceError;
      /** Hanya untuk reason 'pat_rejected': status HTTP penolakan dari Confluence. */
      status?: 401 | 403;
    };

export const PUBLISH_MESSAGES = {
  ssoRejectedHint: 'SSO BRIlian ID tidak diterima Confluence. Atur token cadangan di menu Profil.',
  patMissing: 'PAT Confluence belum ada. Tambahkan di halaman Profil.',
  patRejected: 'PAT Confluence ditolak atau kedaluwarsa. Ganti di halaman Profil.',
  folderMissing: 'Link folder Confluence belum diisi',
  folderNotFound: 'Space atau parent page tidak ditemukan',
  sent: 'Hasil terkirim ke Confluence',
  partial: 'Halaman dibuat, tetapi sebagian evidence gagal diunggah',
  alreadySent: 'Hasil sudah terkirim ke Confluence',
  uploadTimeout: 'Upload lampiran melebihi batas waktu (koneksi lambat atau file besar)',
  attachmentsFailed: (n: number) => `${n} lampiran gagal diunggah`,
  scDuplicate: (title: string) =>
    `SC dengan judul "${title}" sudah ada di folder Confluence ini. Halaman tidak dibuat. Ganti judul project atau link folder, lalu coba lagi.`,
  scSearchFailed: 'Pencarian judul SC di Confluence gagal. SC tidak dibuat. Periksa koneksi lalu coba lagi.',
  scPageMissing:
    'Project belum disetujui, jadi halaman SC belum ada. Setujui project dulu, lalu kirim evidence.',
  emptyFile: (name: string) => `File evidence kosong: ${name}`,
  unexpected: 'Gagal mengirim ke Confluence karena kesalahan tak terduga. Coba kirim ulang.',
} as const;

// ---------- Klasifikasi kegagalan unggah lampiran (design bagian 11) ----------

export type AttachmentFailureKind = 'network' | 'timeout' | 'permission' | 'file_missing' | 'server_response';

export type AttachmentFailure = {
  kind: AttachmentFailureKind;
  /** Status HTTP dari Confluence, bila ada. */
  status?: number;
  /** Teks tetap dari ConfluenceClient (CONFLUENCE_MESSAGES) untuk kegagalan dari server. */
  serverMessage?: string;
  /** Hanya untuk `file_missing`: berkas ada tetapi berukuran 0 byte. */
  empty?: boolean;
};

export const ATTACHMENT_FAILURE_CODES: Record<AttachmentFailureKind, string> = {
  network: 'ATTACH_NETWORK',
  timeout: 'ATTACH_TIMEOUT',
  permission: 'ATTACH_PERMISSION',
  file_missing: 'ATTACH_FILE_MISSING',
  server_response: 'ATTACH_SERVER',
};

/** Memetakan error ConfluenceClient ke jenis kegagalan lampiran. Hanya error jaringan yang menjadi `network`. */
export function attachmentFailureOf(error: ConfluenceError, message: string): AttachmentFailure {
  switch (error.kind) {
    case 'network':
      return { kind: 'network' };
    case 'timeout':
      return { kind: 'timeout' };
    case 'sso_rejected':
      return { kind: 'permission', serverMessage: message };
    case 'http':
      if (error.status === 401 || error.status === 403) {
        return { kind: 'permission', status: error.status, serverMessage: message };
      }
      return { kind: 'server_response', status: error.status, serverMessage: message };
    case 'bad_response':
      return error.status !== undefined
        ? { kind: 'server_response', status: error.status, serverMessage: message }
        : { kind: 'server_response', serverMessage: message };
    case 'host_not_allowed':
      return { kind: 'server_response', serverMessage: message };
  }
}

/** Mengubah kegagalan satu lampiran menjadi kode dan pesan. Pesan selalu menyebut nama berkas. */
export function describeAttachmentFailure(
  fileName: string,
  failure: AttachmentFailure,
): { code: string; message: string } {
  const code = ATTACHMENT_FAILURE_CODES[failure.kind];
  const prefix = `Lampiran ${fileName}`;
  switch (failure.kind) {
    case 'network':
      return { code, message: `${prefix}: ${CONFLUENCE_MESSAGES.network}.` };
    case 'timeout':
      return { code, message: `${prefix}: ${PUBLISH_MESSAGES.uploadTimeout}.` };
    case 'permission': {
      const status = failure.status !== undefined ? `HTTP ${failure.status}` : '401/403';
      const detail = failure.serverMessage ?? 'Periksa sesi BRIlian ID, token cadangan, dan izin halaman.';
      return { code, message: `${prefix}: Confluence menolak akses (${status}). ${detail}` };
    }
    case 'file_missing':
      if (failure.empty) return { code, message: PUBLISH_MESSAGES.emptyFile(fileName) };
      return {
        code,
        message: `${prefix}: berkas evidence tidak ditemukan. Tambahkan ulang evidence di layar run.`,
      };
    case 'server_response': {
      const status = failure.status !== undefined ? `HTTP ${failure.status}` : 'respons tidak dikenali';
      const detail = failure.serverMessage ? ` ${failure.serverMessage}` : '';
      return { code, message: `${prefix}: Confluence merespons ${status}.${detail}` };
    }
  }
}

/**
 * PAT dulu. Cookie sesi BRIAM tidak pernah dipakai untuk tulis (D4), sehingga parameter
 * session dibiarkan demi kompatibilitas pemanggil dan tidak dibaca.
 * PAT yang ditolak Confluence (401/403) memanggil onPatRejected, dan PAT tidak dihapus.
 * Kegagalan jaringan tidak menandai PAT sebagai kedaluwarsa.
 */
export async function resolveAuth(
  client: ConfluenceClient,
  baseUrl: string,
  _session: { tokenId: string } | null,
  loadToken: PublishDeps['loadToken'],
  onPatRejected?: () => Promise<void>,
): Promise<AuthResult> {
  try {
    const cred = await loadToken();
    if (!cred || cred.token.trim() === '') {
      return { ok: false, reason: 'pat_missing', message: PUBLISH_MESSAGES.patMissing };
    }
    const auth: ConfluenceAuth = { kind: 'pat', token: cred.token };
    const r = await client.testConnection(baseUrl, auth);
    if (r.ok) return { ok: true, auth, displayName: r.value.displayName };
    if (r.error.kind === 'http' && (r.error.status === 401 || r.error.status === 403)) {
      if (onPatRejected) {
        try {
          await onPatRejected();
        } catch {
          // penandaan gagal tidak boleh mengubah hasil; PAT tetap tersimpan
        }
      }
      return { ok: false, reason: 'pat_rejected', message: PUBLISH_MESSAGES.patRejected, status: r.error.status };
    }
    return { ok: false, reason: 'error', message: r.message, error: r.error };
  } catch {
    return { ok: false, reason: 'error', message: CONFLUENCE_MESSAGES.network, error: { kind: 'network' } };
  }
}

/**
 * Sebab kegagalan persiapan link: PAT belum ada atau ditolak, atau galat klien (jaringan, HTTP).
 * `status` hanya terisi saat PAT ditolak Confluence (401 atau 403).
 */
export type PrepFailure = { kind: 'pat'; status?: 401 | 403 } | { kind: 'client'; error: ConfluenceError };

function authFailureOf(r: Extract<AuthResult, { ok: false }>): PrepFailure | undefined {
  if (r.reason === 'pat_rejected' && r.status !== undefined) return { kind: 'pat', status: r.status };
  if (r.reason === 'pat_missing' || r.reason === 'pat_rejected' || r.reason === 'sso_rejected') return { kind: 'pat' };
  return r.error ? { kind: 'client', error: r.error } : undefined;
}

function failedState(message: string): PublishOutcome {
  return { confluence: { status: 'failed', lastError: message }, message };
}

/** SC dengan judul yang sama sudah ada. Tidak ada halaman dibuat, status tetap belum terkirim. */
function duplicateOutcome(scTitle: string): PublishOutcome {
  const message = PUBLISH_MESSAGES.scDuplicate(scTitle);
  return { confluence: { status: 'not_sent', lastError: message }, message, reason: 'duplicate' };
}

/** Pencarian judul gagal. Status `failed` agar tombol kirim ulang tampil (Requirement 15.3). */
function searchFailedOutcome(): PublishOutcome {
  const message = PUBLISH_MESSAGES.scSearchFailed;
  return { confluence: { status: 'failed', lastError: message }, message, reason: 'searchFailed' };
}

function uniqueJoin(messages: string[]): string {
  return Array.from(new Set(messages)).join('; ');
}

const DEFAULT_RETRY_DELAY_MS = 1500;

function sleep(ms: number): Promise<void> {
  return ms <= 0 ? Promise.resolve() : new Promise((resolve) => setTimeout(resolve, ms));
}

/** Kegagalan yang wajar dicoba ulang: jaringan putus, timeout, server sibuk (429/5xx). */
function isTransient(error: ConfluenceError): boolean {
  if (error.kind === 'network' || error.kind === 'timeout') return true;
  return error.kind === 'http' && (error.status === 429 || error.status >= 500);
}

export const ATTACH_LOG_PREFIX = '[confluence-attach]';

/** Satu baris log untuk lampiran yang gagal. Tidak memuat URI, token, atau isi respons. */
export function attachmentFailureLogLine(
  item: { filename: string; contentType: string },
  size: number | null,
  failure: AttachmentFailure,
): string {
  const parts = [
    ATTACH_LOG_PREFIX,
    'upload failed',
    `file=${item.filename}`,
    `sizeBytes=${size === null ? 'unknown' : size}`,
    `contentType=${item.contentType}`,
    `kind=${failure.kind}${failure.empty ? '(empty)' : ''}`,
    `code=${ATTACHMENT_FAILURE_CODES[failure.kind]}`,
  ];
  if (failure.status !== undefined) parts.push(`status=${failure.status}`);
  return parts.join(' ');
}

function logAttachmentFailure(line: string): void {
  try {
    // console.warn (bukan log) agar tampil di logcat ReactNativeJS pada Expo Go dan build release.
    console.warn(line);
  } catch {
    // log tidak boleh mengubah hasil publikasi
  }
}

async function readSize(deps: PublishDeps, uri: string): Promise<number | null> {
  if (!deps.fileSize) return null;
  try {
    const size = await deps.fileSize(uri);
    return typeof size === 'number' && Number.isFinite(size) && size >= 0 ? size : null;
  } catch {
    return null;
  }
}

type UploadResult = { failed: string[]; errors: string[]; details: AttachmentFailureDetail[] };

/** Unggah berurutan. Mengembalikan nama file yang gagal (urutan rencana), pesan, dan rinciannya. */
async function uploadItems(
  items: AttachmentPlanItem[],
  deps: PublishDeps,
  baseUrl: string,
  auth: ConfluenceAuth,
  pageId: string,
): Promise<UploadResult> {
  const failed: string[] = [];
  const errors: string[] = [];
  const details: AttachmentFailureDetail[] = [];
  const record = (item: AttachmentPlanItem, size: number | null, failure: AttachmentFailure) => {
    const described = describeAttachmentFailure(item.filename, failure);
    failed.push(item.filename);
    errors.push(described.message);
    const detail: AttachmentFailureDetail = { filename: item.filename, kind: failure.kind, code: described.code };
    if (failure.status !== undefined) detail.status = failure.status;
    if (failure.empty) detail.empty = true;
    details.push(detail);
    logAttachmentFailure(attachmentFailureLogLine(item, size, failure));
  };
  for (const item of items) {
    let exists = false;
    try {
      exists = await deps.fileExists(item.uri);
    } catch {
      exists = false;
    }
    if (!exists) {
      record(item, null, { kind: 'file_missing' });
      continue;
    }
    // Ukuran yang tidak terbaca tidak menghentikan unggah; hanya 0 byte yang dilewati.
    const size = await readSize(deps, item.uri);
    if (size === 0) {
      record(item, 0, { kind: 'file_missing', empty: true });
      continue;
    }
    const file = {
      uri: item.uri,
      filename: item.filename,
      contentType: item.contentType,
      kind: item.kind,
    };
    let r = await deps.client.uploadAttachment(baseUrl, auth, pageId, file);
    // Kegagalan sementara dicoba ulang; kegagalan lain (mis. 403 tanpa izin) tidak.
    const retries = Math.max(0, deps.uploadRetries ?? 0);
    for (let attempt = 1; !r.ok && attempt <= retries && isTransient(r.error); attempt++) {
      await sleep((deps.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS) * attempt);
      r = await deps.client.uploadAttachment(baseUrl, auth, pageId, file);
    }
    if (!r.ok) record(item, size, attachmentFailureOf(r.error, r.message));
  }
  return { failed, errors, details };
}

function finishUploads(
  pageId: string,
  pageUrl: string,
  result: UploadResult,
  deps: PublishDeps,
): PublishOutcome {
  if (result.failed.length === 0) {
    return {
      confluence: { status: 'sent', pageId, pageUrl, publishedAt: deps.now().toISOString() },
      message: PUBLISH_MESSAGES.sent,
    };
  }
  return {
    confluence: {
      status: 'partial',
      pageId,
      pageUrl,
      failedAttachments: result.failed,
      lastError: `${PUBLISH_MESSAGES.attachmentsFailed(result.failed.length)}: ${uniqueJoin(result.errors)}`,
    },
    message: PUBLISH_MESSAGES.partial,
    attachmentFailures: result.details,
  };
}

/**
 * Link Share (/x/<token>) di-resolve lewat klien (butuh auth), lalu alur lanjut dengan
 * baseUrl dan pageId hasil resolusi. Auth dipakai ulang bila baseUrl tidak berubah.
 */
async function resolveShort(
  link: FolderLink,
  auth: ConfluenceAuth,
  deps: PublishDeps,
): Promise<
  { ok: true; link: FolderLink; auth: ConfluenceAuth } | { ok: false; message: string; failure?: PrepFailure }
> {
  const r = await deps.client.resolveShortLink(link.baseUrl, link.token ?? '', auth);
  if (!r.ok) return { ok: false, message: r.message, failure: { kind: 'client', error: r.error } };
  if (r.value.baseUrl === link.baseUrl) return { ok: true, link: r.value, auth };
  const again = await resolveAuth(deps.client, r.value.baseUrl, deps.session, deps.loadToken, deps.onPatRejected);
  if (!again.ok) return { ok: false, message: again.message, failure: authFailureOf(again) };
  return { ok: true, link: r.value, auth: again.auth };
}

type Ctx = { pageId?: string; pageUrl?: string; planNames?: string[] };

async function fullPublish(input: PublishInput, deps: PublishDeps, ctx: Ctx): Promise<PublishOutcome> {
  const { run, testCases, projectTitle, jiraTestKeys } = input;
  const { client } = deps;

  // 2. Link folder.
  if (input.folderUrl === null || input.folderUrl.trim() === '') {
    return {
      confluence: { status: 'not_sent', lastError: PUBLISH_MESSAGES.folderMissing },
      message: PUBLISH_MESSAGES.folderMissing,
    };
  }
  const parsed = parseConfluenceFolderUrl(input.folderUrl, deps.allowedHostSuffixes);
  if (!parsed.ok) {
    return { confluence: { status: 'not_sent', lastError: parsed.message }, message: parsed.message };
  }
  let link: FolderLink = parsed.link;
  let base = link.baseUrl;

  // 3. Autentikasi.
  const authRes = await resolveAuth(client, base, deps.session, deps.loadToken, deps.onPatRejected);
  if (!authRes.ok) {
    if (authRes.reason === 'pat_missing' || authRes.reason === 'pat_rejected') {
      // Halaman belum dibuat, jadi tidak ada yang terkirim.
      return {
        confluence: { status: 'not_sent', lastError: authRes.message },
        message: authRes.message,
      };
    }
    return failedState(authRes.message);
  }
  let auth = authRes.auth;
  if (link.kind === 'short') {
    const res = await resolveShort(link, auth, deps);
    if (!res.ok) return failedState(res.message);
    link = res.link;
    auth = res.auth;
    base = link.baseUrl;
  }

  // 4. Folder induk dan space.
  let folderId = link.pageId;
  if (folderId === undefined) {
    if (!link.spaceKey || !link.titleHint) return failedState(PUBLISH_MESSAGES.folderNotFound);
    const found = await client.findPageByTitle(base, auth, link.spaceKey, link.titleHint);
    if (!found.ok) return failedState(found.message);
    if (found.value === null) return failedState(PUBLISH_MESSAGES.folderNotFound);
    folderId = found.value.id;
  }
  const folder = await client.getPage(base, auth, folderId);
  if (!folder.ok) return failedState(folder.message);
  const spaceKey = folder.value.spaceKey;
  const parentPageId = folder.value.id;

  // 5. Cari judul SC (tanpa tanggal) di folder. Pencarian harus sukses dan tidak menemukan judul
  // yang sama. Bila gagal atau ketemu, tidak ada halaman yang dibuat (Requirement 15.2 dan 15.3).
  const scTitle = buildScPageTitle(projectTitle);
  const search = await findScPageInFolder(client, base, auth, parentPageId, scTitle);
  if (!search.ok) return searchFailedOutcome();
  if (search.value.found) return duplicateOutcome(scTitle);

  // 6. Buat halaman. Judul yang bentrok saat create juga dianggap duplikat, tanpa judul bertanggal.
  const storageBody = buildConfluenceStorageBody({
    run,
    testCases,
    deviceLabels: deps.deviceLabels ?? DEVICE_LABELS,
    jiraTestKeys,
    testerPn: input.testerPn,
    existingFilenames: input.existingFilenames,
  });
  const title = scTitle;
  const created = await client.createPage(base, auth, { spaceKey, parentPageId, title, storageBody });
  if (!created.ok) {
    if (created.error.kind === 'http' && created.error.duplicateTitle) return duplicateOutcome(scTitle);
    return failedState(created.message);
  }
  const pageId = created.value.id;
  const pageUrl = created.value.url;
  ctx.pageId = pageId;
  ctx.pageUrl = pageUrl;

  // 7. Simpan id halaman sebelum unggahan pertama.
  const plan = attachmentPlan(run, input.testerPn, input.existingFilenames);
  ctx.planNames = plan.map((p) => p.filename);
  if (plan.length === 0) return finishUploads(pageId, pageUrl, { failed: [], errors: [], details: [] }, deps);
  deps.save({ status: 'partial', pageId, pageUrl, failedAttachments: ctx.planNames.slice() });

  // 8-9. Unggah berurutan.
  const result = await uploadItems(plan, deps, base, auth, pageId);
  return finishUploads(pageId, pageUrl, result, deps);
}

/**
 * Halaman tujuan publikasi run (Requirement 22). Halaman yang sudah dicatat di run dipakai lebih dulu.
 * Bila run belum punya halaman, halaman SC project dipakai, sehingga Send dan Resend hanya memperbarui
 * halaman itu. Null bila keduanya kosong, dan publikasi penuh membuat halaman satu kali.
 */
function targetPageOf(input: PublishInput): ConfluenceState | null {
  const own = input.run.confluence;
  if (own.pageId) return own;
  const sc = input.scPage;
  if (sc && sc.pageId.trim() !== '') {
    return { status: 'failed', pageId: sc.pageId, pageUrl: sc.pageUrl };
  }
  return null;
}

export async function publishRun(input: PublishInput, deps: PublishDeps): Promise<PublishOutcome> {
  const target = targetPageOf(input);
  if (target) return retryPublish({ ...input, run: { ...input.run, confluence: target } }, deps);
  const ctx: Ctx = {};
  try {
    return await fullPublish(input, deps, ctx);
  } catch {
    return unexpected(ctx);
  }
}

function unexpected(ctx: Ctx): PublishOutcome {
  const message = PUBLISH_MESSAGES.unexpected;
  if (ctx.pageId && ctx.pageUrl) {
    return {
      confluence: {
        status: 'partial',
        pageId: ctx.pageId,
        pageUrl: ctx.pageUrl,
        failedAttachments: (ctx.planNames ?? []).slice(),
        lastError: message,
      },
      message,
    };
  }
  return failedState(message);
}

export async function retryPublish(input: PublishInput, deps: PublishDeps): Promise<PublishOutcome> {
  const current = targetPageOf(input) ?? input.run.confluence;
  if (current.status === 'sent') {
    return { confluence: current, message: PUBLISH_MESSAGES.alreadySent };
  }
  if (!current.pageId) {
    const ctx: Ctx = {};
    try {
      return await fullPublish(input, deps, ctx);
    } catch {
      return unexpected(ctx);
    }
  }

  // Halaman sudah ada: hanya unggah lampiran yang gagal, tidak pernah createPage.
  const pageId = current.pageId;
  const pageUrl = current.pageUrl ?? '';
  const keep = (message: string): PublishOutcome => ({ confluence: current, message });
  try {
    if (input.folderUrl === null || input.folderUrl.trim() === '') {
      return keep(PUBLISH_MESSAGES.folderMissing);
    }
    const parsed = parseConfluenceFolderUrl(input.folderUrl, deps.allowedHostSuffixes);
    if (!parsed.ok) return keep(parsed.message);
    let base = parsed.link.baseUrl;

    const authRes = await resolveAuth(deps.client, base, deps.session, deps.loadToken, deps.onPatRejected);
    if (!authRes.ok) {
      return keep(authRes.message);
    }
    let auth = authRes.auth;
    if (parsed.link.kind === 'short') {
      const res = await resolveShort(parsed.link, auth, deps);
      if (!res.ok) return keep(res.message);
      base = res.link.baseUrl;
      auth = res.auth;
    }

    const plan = attachmentPlan(input.run, input.testerPn, input.existingFilenames);
    const wanted = current.failedAttachments ? new Set(current.failedAttachments) : null;
    let items = plan;
    if (wanted) {
      // Lampiran gagal yang dicatat sebelum sufiks PN ada memakai nama lama. Rencana tanpa PN (urutan sama)
      // dipakai untuk mencocokkannya, sehingga unggahan ulang tetap sesuai nama di body halaman lama.
      const legacy = attachmentPlan(input.run);
      items = plan.map((p, i) => (wanted.has(p.filename) ? p : legacy[i])).filter((p) => wanted.has(p.filename));
    }
    const result = await uploadItems(items, deps, base, auth, pageId);
    return finishUploads(pageId, pageUrl, result, deps);
  } catch {
    return {
      confluence: {
        status: 'partial',
        pageId,
        pageUrl,
        failedAttachments: current.failedAttachments ? current.failedAttachments.slice() : [],
        lastError: PUBLISH_MESSAGES.unexpected,
      },
      message: PUBLISH_MESSAGES.unexpected,
    };
  }
}

// ---------- Cek judul SC dan kirim evidence per TC (Phase 9 Requirement 15) ----------

export type PreparedLink =
  | { ok: true; base: string; auth: ConfluenceAuth; link: FolderLink }
  | { ok: false; reason: 'config' | 'searchFailed'; message: string; failure?: PrepFailure };

/** Parse link, autentikasi, dan resolusi link Share. Sama dengan langkah 2 dan 3 publikasi. */
export async function prepareFolderLink(folderUrl: string | null, deps: PublishDeps): Promise<PreparedLink> {
  if (folderUrl === null || folderUrl.trim() === '') {
    return { ok: false, reason: 'config', message: PUBLISH_MESSAGES.folderMissing };
  }
  const parsed = parseConfluenceFolderUrl(folderUrl, deps.allowedHostSuffixes);
  if (!parsed.ok) return { ok: false, reason: 'config', message: parsed.message };
  const authRes = await resolveAuth(deps.client, parsed.link.baseUrl, deps.session, deps.loadToken, deps.onPatRejected);
  if (!authRes.ok) {
    return {
      ok: false,
      reason: authRes.reason === 'error' ? 'searchFailed' : 'config',
      message: authRes.message,
      failure: authFailureOf(authRes),
    };
  }
  let link = parsed.link;
  let auth = authRes.auth;
  if (link.kind === 'short') {
    const res = await resolveShort(link, auth, deps);
    if (!res.ok) return { ok: false, reason: 'searchFailed', message: res.message, failure: res.failure };
    link = res.link;
    auth = res.auth;
  }
  return { ok: true, base: link.baseUrl, auth, link };
}

export type ScLookup =
  | { kind: 'found'; pageId: string; pageUrl: string }
  | { kind: 'missing' }
  | { kind: 'failed'; message: string; error?: ConfluenceError };

/** Id folder induk dari link: pageId langsung, atau dicari lewat space dan judul. */
async function resolveFolderId(
  link: FolderLink,
  base: string,
  auth: ConfluenceAuth,
  deps: PublishDeps,
): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  if (link.pageId !== undefined) return { ok: true, id: link.pageId };
  if (!link.spaceKey || !link.titleHint) return { ok: false, message: PUBLISH_MESSAGES.folderNotFound };
  const folder = await deps.client.findPageByTitle(base, auth, link.spaceKey, link.titleHint);
  if (!folder.ok) return { ok: false, message: folder.message };
  if (folder.value === null) return { ok: false, message: PUBLISH_MESSAGES.folderNotFound };
  return { ok: true, id: folder.value.id };
}

/** Mencari halaman SC dengan judul `scTitle` di folder yang ditunjuk link. Folder dari pageId, atau dari space + judul. */
export async function findScInLink(
  link: FolderLink,
  base: string,
  auth: ConfluenceAuth,
  deps: PublishDeps,
  scTitle: string,
): Promise<ScLookup> {
  const folder = await resolveFolderId(link, base, auth, deps);
  if (!folder.ok) return { kind: 'failed', message: folder.message };
  const search = await findScPageInFolder(deps.client, base, auth, folder.id, scTitle);
  if (!search.ok) return { kind: 'failed', message: search.message, error: search.error };
  if (!search.value.found) return { kind: 'missing' };
  return { kind: 'found', pageId: search.value.pageId, pageUrl: search.value.url };
}

/**
 * Halaman SC dengan judul yang sama sudah ada: bentuk `existing`. Pemanggil memakainya untuk menautkan
 * project ke halaman itu, bukan membuat halaman baru.
 */
export type ExistingScPage = { ok: true; existing: true; pageId: string; pageUrl: string };

/** `{ ok: true }` berarti judul bebas. `existing: true` berarti halaman sudah ada (tidak ada halaman dibuat). */
export type ScTitleCheck =
  | { ok: true; existing?: false }
  | ExistingScPage
  | { ok: false; reason: 'searchFailed'; message: string };

/**
 * Pemeriksaan judul SC untuk pemanggil di luar publikasi, yaitu persetujuan project (Requirement 15.4).
 * Memakai alur pencarian yang sama dengan publikasi. Tanpa link folder tidak ada tujuan SC,
 * sehingga pemeriksaan dilewati. Pencarian yang gagal menolak persetujuan. Judul yang sudah ada
 * dikembalikan sebagai `existing` (bukan `duplicate`).
 */
export async function checkScTitleFree(
  input: { projectTitle: string; folderUrl: string | null },
  deps: PublishDeps,
): Promise<ScTitleCheck> {
  if (input.folderUrl === null || input.folderUrl.trim() === '') return { ok: true };
  try {
    const prep = await prepareFolderLink(input.folderUrl, deps);
    if (!prep.ok) return { ok: false, reason: 'searchFailed', message: prep.message };
    const scTitle = buildScPageTitle(input.projectTitle);
    const found = await findScInLink(prep.link, prep.base, prep.auth, deps, scTitle);
    if (found.kind === 'found') return { ok: true, existing: true, pageId: found.pageId, pageUrl: found.pageUrl };
    if (found.kind === 'failed') return { ok: false, reason: 'searchFailed', message: found.message };
    return { ok: true };
  } catch {
    return { ok: false, reason: 'searchFailed', message: PUBLISH_MESSAGES.scSearchFailed };
  }
}

// ---------- Halaman SC saat persetujuan (Phase 9 Requirement 15, task 32.1) ----------

export type ScSkeletonInput = {
  projectTitle: string;
  folderUrl: string | null;
  /** Test case project. Setiap TC dibuat dengan hasil NOT RUN. */
  testCases: ScenarioTestCase[];
  /** Opsional. project.jiraTestKeys (tcId -> key Test) untuk kolom No. Test Case. */
  jiraTestKeys?: Record<string, string>;
};

/**
 * folderMissing: link folder kosong. config: link tidak valid atau PAT belum siap.
 * duplicate: judul sudah ada di folder. searchFailed: pencarian judul gagal (Requirement 15.3).
 * createFailed: pembuatan halaman gagal. Pada semua alasan tidak ada halaman yang dibuat.
 */
export type ScSkeletonBlockReason = 'folderMissing' | 'config' | 'duplicate' | 'searchFailed' | 'createFailed';

/**
 * Halaman baru dibuat: `{ ok: true, pageId, pageUrl }`. Judul yang sama sudah ada (juga setelah balapan
 * create): `{ ok: true, existing: true, pageId, pageUrl }` dan tidak ada halaman yang dibuat.
 */
export type ScSkeletonOutcome =
  | { ok: true; pageId: string; pageUrl: string; existing?: boolean }
  | { ok: false; reason: ScSkeletonBlockReason; message: string };

/**
 * Membuat halaman SC skeleton untuk persetujuan. Urutannya: link folder, autentikasi, cari folder,
 * cari judul (pencarian yang sama dengan publikasi), lalu buat halaman dengan semua TC NOT RUN.
 * Tidak pernah throw. Pencarian gagal, judul ada, atau create gagal berarti halaman tidak dibuat.
 */
export async function createScSkeleton(input: ScSkeletonInput, deps: PublishDeps): Promise<ScSkeletonOutcome> {
  if (input.folderUrl === null || input.folderUrl.trim() === '') {
    return { ok: false, reason: 'folderMissing', message: PUBLISH_MESSAGES.folderMissing };
  }
  try {
    const prep = await prepareFolderLink(input.folderUrl, deps);
    if (!prep.ok) {
      return { ok: false, reason: prep.reason === 'config' ? 'config' : 'searchFailed', message: prep.message };
    }
    const folderId = await resolveFolderId(prep.link, prep.base, prep.auth, deps);
    if (!folderId.ok) return { ok: false, reason: 'searchFailed', message: folderId.message };
    const folder = await deps.client.getPage(prep.base, prep.auth, folderId.id);
    if (!folder.ok) return { ok: false, reason: 'searchFailed', message: folder.message };

    const scTitle = buildScPageTitle(input.projectTitle);
    const search = await findScPageInFolder(deps.client, prep.base, prep.auth, folderId.id, scTitle);
    if (!search.ok) return { ok: false, reason: 'searchFailed', message: PUBLISH_MESSAGES.scSearchFailed };
    if (search.value.found) {
      return { ok: true, existing: true, pageId: search.value.pageId, pageUrl: search.value.url };
    }

    // Skeleton tanpa evidence: setiap TC punya hasil null, sehingga kolom Result tertulis NOT RUN.
    const ordered = [...input.testCases].sort((a, b) => a.order - b.order);
    const storageBody = buildConfluenceStorageBody({
      run: { results: ordered.map((tc) => ({ scenarioTestCaseId: tc.id, result: null, evidence: [] })) },
      testCases: ordered,
      deviceLabels: deps.deviceLabels ?? DEVICE_LABELS,
      jiraTestKeys: input.jiraTestKeys,
    });
    const created = await deps.client.createPage(prep.base, prep.auth, {
      spaceKey: folder.value.spaceKey,
      parentPageId: folder.value.id,
      title: scTitle,
      storageBody,
    });
    if (!created.ok) {
      if (created.error.kind === 'http' && created.error.duplicateTitle) {
        // Balapan: judul baru dipakai orang lain. Cari ulang sekali; ketemu berarti halaman itu yang dipakai.
        const again = await findScPageInFolder(deps.client, prep.base, prep.auth, folderId.id, scTitle);
        if (again.ok && again.value.found) {
          return { ok: true, existing: true, pageId: again.value.pageId, pageUrl: again.value.url };
        }
        return { ok: false, reason: 'duplicate', message: PUBLISH_MESSAGES.scDuplicate(scTitle) };
      }
      return { ok: false, reason: 'createFailed', message: created.message };
    }
    return { ok: true, pageId: created.value.id, pageUrl: created.value.url };
  } catch {
    return { ok: false, reason: 'createFailed', message: PUBLISH_MESSAGES.unexpected };
  }
}

/** Batas percobaan tulis halaman saat versi bentrok (termasuk percobaan pertama). */
export const MAX_PAGE_WRITE_ATTEMPTS = 3;

export type TcEvidenceInput = {
  /** Draft hasil run, urut sama dengan testCases (lihat buildRunResults). */
  results: RunTestCaseResult[];
  /** Test case project, urut order. Nomor TC adalah posisi + 1. */
  testCases: ScenarioTestCase[];
  /** Judul project. Tidak dipakai lagi: halaman tujuan selalu `pageId`. */
  projectTitle: string;
  folderUrl: string | null;
  /**
   * Halaman SC tujuan, yaitu project.scPage.pageId. Kosong berarti project belum punya halaman SC
   * (belum disetujui atau data lama). Tidak ada pencarian dan tidak ada halaman baru dalam kasus itu.
   */
  pageId?: string | null;
  /** Nomor TC (mulai 1, sama dengan TCxx di halaman) yang akan dikirim. */
  testCaseNos: number[];
  /** Opsional. PN tester untuk sufiks nama lampiran. Tanpa PN, nama bentuk lama. */
  testerPn?: string | null;
  /**
   * Opsional. Id evidence yang sudah terkirim (project.sentEvidenceIds). Evidence ini tidak diunggah ulang;
   * TC yang hanya berubah status tetap menulis kolom Result (Phase 11 Requirement 9.3).
   */
  sentEvidenceIds?: readonly string[];
  /**
   * Opsional (task 17.1). Nama berkas evidence terkirim (lihat existingNamesOf). Evidence baru tidak memakai
   * nama yang sudah ada di halaman. Tanpa ini, penamaan lama (indeks = posisi evidence di TC).
   */
  existingFilenames?: ExistingFilenames;
};

/**
 * sent: semua lampiran TC terunggah. partial: sebagian. failed: semua gagal.
 * not_found: TC tidak ada di halaman SC, tidak dikirim. no_evidence: TC tidak punya evidence.
 */
export type TcSendStatus = 'sent' | 'partial' | 'failed' | 'not_found' | 'no_evidence';

export type TcSendItem = {
  testCaseNo: number;
  status: TcSendStatus;
  failures: AttachmentFailureDetail[];
};

export type TcSendOutcome =
  | {
      ok: true;
      pageId: string;
      items: TcSendItem[];
      /** Terisi bila halaman tidak bisa ditulis ulang. Evidence yang sudah terunggah tetap terkirim. */
      pageError?: string;
    }
  | { ok: false; reason: 'config' | 'pageMissing' | 'searchFailed'; message: string };

/**
 * Mengirim evidence TC yang dipilih ke halaman SC tujuan (`pageId`, dari project.scPage). Halaman
 * tidak pernah dibuat di sini, dan tanpa pageId tidak ada panggilan Confluence sama sekali.
 *
 * Alurnya: baca storage body, cocokkan TC (findTcSectionsOnPage), unggah evidence TC yang cocok,
 * lalu tulis satu kali: kolom Result TC itu (bila ada hasil) dan baris Screen Capture per device baru.
 * TC yang tidak cocok tidak diunggah dan tidak diubah. Kegagalan satu TC tidak menghentikan TC lain.
 */
export async function sendTcEvidence(input: TcEvidenceInput, deps: PublishDeps): Promise<TcSendOutcome> {
  const pageId = typeof input.pageId === 'string' ? input.pageId.trim() : '';
  if (pageId === '') {
    return { ok: false, reason: 'pageMissing', message: PUBLISH_MESSAGES.scPageMissing };
  }
  try {
    const prep = await prepareFolderLink(input.folderUrl, deps);
    if (!prep.ok) {
      return { ok: false, reason: prep.reason === 'config' ? 'config' : 'searchFailed', message: prep.message };
    }

    const body = await deps.client.getPageBody(prep.base, prep.auth, pageId);
    if (!body.ok) return { ok: false, reason: 'searchFailed', message: body.message };

    const wanted = Array.from(new Set(input.testCaseNos))
      .filter((n) => Number.isInteger(n) && n >= 1)
      .sort((a, b) => a - b);
    const expectations = wanted.map((n) => ({ testCaseNo: n, title: input.testCases[n - 1]?.name ?? '' }));
    const match = findTcSectionsOnPage(body.value, expectations);

    // Rencana disusun dari semua evidence (nama berkas ikut urutan nomor), lalu yang sudah terkirim dibuang.
    const alreadySent = new Set(input.sentEvidenceIds ?? []);
    const plan = attachmentPlan({ results: input.results }, input.testerPn, input.existingFilenames).filter(
      (p) => !alreadySent.has(p.evidenceId),
    );
    const items: TcSendItem[] = [];
    const updates: TcPageUpdate[] = [];
    for (const n of wanted) {
      const section = match.sections.get(n);
      if (!section) {
        items.push({ testCaseNo: n, status: 'not_found', failures: [] });
        continue;
      }
      const planned = plan.filter((p) => p.testCaseNo === n);
      let uploaded: AttachmentPlanItem[] = [];
      let item: TcSendItem;
      if (planned.length === 0) {
        item = { testCaseNo: n, status: 'no_evidence', failures: [] };
      } else {
        const result = await uploadItems(planned, deps, prep.base, prep.auth, pageId);
        uploaded = planned.filter((p) => !result.failed.includes(p.filename));
        const status: TcSendStatus =
          result.failed.length === 0 ? 'sent' : result.failed.length === planned.length ? 'failed' : 'partial';
        item = { testCaseNo: n, status, failures: result.details };
      }
      items.push(item);

      // Hasil TC dari draft. Result hanya ditulis bila tester sudah mengisinya (null tidak menimpa Pass/Fail lama).
      const tcId = input.testCases[n - 1]?.id;
      const resultValue = input.results.find((r) => r.scenarioTestCaseId === tcId)?.result ?? null;
      if (resultValue !== null || uploaded.length > 0) {
        updates.push({ position: section.position, result: resultValue, attachments: uploaded });
      }
    }

    // Tulis satu kali. Bila versi halaman bentrok (HTTP 409, orang lain menyimpan lebih dulu), baca ulang body
    // terbaru, terapkan ulang update TC, dan tulis lagi. Lampiran yang sudah terunggah tidak diunggah ulang.
    let pageError: string | undefined;
    let current = body.value;
    let next = applyTcUpdates(current, updates);
    for (let attempt = 1; next !== current; attempt++) {
      const written = await deps.client.updatePageBody(prep.base, prep.auth, pageId, next);
      if (written.ok) break;
      const conflict = written.error.kind === 'http' && written.error.status === 409;
      if (!conflict || attempt >= MAX_PAGE_WRITE_ATTEMPTS) {
        pageError = written.message;
        break;
      }
      const fresh = await deps.client.getPageBody(prep.base, prep.auth, pageId);
      if (!fresh.ok) {
        pageError = fresh.message;
        break;
      }
      current = fresh.value;
      next = applyTcUpdates(current, updates);
    }
    return pageError === undefined ? { ok: true, pageId, items } : { ok: true, pageId, items, pageError };
  } catch {
    return { ok: false, reason: 'searchFailed', message: PUBLISH_MESSAGES.unexpected };
  }
}

// ---------- Hapus evidence terkirim dari halaman SC (Phase 11 Requirement 10.3, 10.4, 10.6) ----------

export type ScEvidenceDeleteInput = {
  /** Halaman SC tujuan, yaitu project.scPage.pageId. */
  pageId: string | null;
  folderUrl: string | null;
  /** Nomor TC (mulai 1, sama dengan TCxx di halaman). */
  testCaseNo: number;
  /** Test case project, urut order. Dipakai mencocokkan section TC lewat findTcSectionsOnPage. */
  testCases: ScenarioTestCase[];
  /** Nama berkas lampiran milik user ini (memuat PN). Hanya nama yang persis sama yang disentuh. */
  filenames: string[];
};

export type ScEvidenceDeleteItem = { filename: string; status: 'deleted' | 'notFound' };

export type ScEvidenceDeleteOutcome =
  | {
      ok: true;
      items: ScEvidenceDeleteItem[];
      /** true bila section TC tidak ada di halaman: lampiran dihapus, tetapi tidak ada baris yang diubah. */
      sectionNotFound?: boolean;
      /**
       * Terisi bila halaman tidak bisa ditulis ulang. Lampiran yang sudah terhapus tidak dikembalikan.
       * Pemanggil harus menganggapnya gagal dan mempertahankan evidence lokal. Mengulang aman:
       * lampiran yang sudah hilang dilaporkan notFound.
       */
      pageError?: string;
    }
  | {
      ok: false;
      reason: 'config' | 'pageMissing' | 'searchFailed' | 'failed';
      message: string;
      /** Berkas yang sudah selesai diproses sebelum kegagalan. Evidence lokal tetap tidak boleh dihapus. */
      items?: ScEvidenceDeleteItem[];
      /** Galat tulis halaman untuk berkas yang sudah terhapus, bila ada. */
      pageError?: string;
    };

/**
 * Menghapus lampiran evidence di halaman SC lalu membuang referensinya dari baris Screen Capture section TC.
 *
 * Urutan: baca body (gagal berarti tidak ada yang dihapus), cocokkan section TC, lalu per berkas
 * findAttachment dan deleteAttachment. Lampiran yang sudah tidak ada dianggap berhasil (notFound).
 * Kegagalan pertama menghentikan proses dan hasilnya ok:false, sehingga evidence lokal tetap ada. Referensi di
 * halaman hanya dibuang untuk berkas yang lampirannya sudah terhapus. Penulisan halaman diulang bila versi
 * bentrok (HTTP 409), maksimum MAX_PAGE_WRITE_ATTEMPTS. Tidak pernah throw.
 */
export async function deleteScEvidence(
  input: ScEvidenceDeleteInput,
  deps: PublishDeps,
): Promise<ScEvidenceDeleteOutcome> {
  const pageId = typeof input.pageId === 'string' ? input.pageId.trim() : '';
  if (pageId === '') {
    return { ok: false, reason: 'pageMissing', message: PUBLISH_MESSAGES.scPageMissing };
  }
  try {
    const filenames = Array.from(new Set(input.filenames.filter((f) => typeof f === 'string' && f !== '')));
    if (filenames.length === 0) return { ok: true, items: [] };

    const prep = await prepareFolderLink(input.folderUrl, deps);
    if (!prep.ok) {
      return { ok: false, reason: prep.reason === 'config' ? 'config' : 'searchFailed', message: prep.message };
    }
    const { client } = deps;

    const body = await client.getPageBody(prep.base, prep.auth, pageId);
    if (!body.ok) return { ok: false, reason: 'searchFailed', message: body.message };

    const expectation = { testCaseNo: input.testCaseNo, title: input.testCases[input.testCaseNo - 1]?.name ?? '' };
    const section = findTcSectionsOnPage(body.value, [expectation]).sections.get(input.testCaseNo);

    const items: ScEvidenceDeleteItem[] = [];
    let failure: string | null = null;
    for (const filename of filenames) {
      const found = await client.findAttachment(prep.base, prep.auth, pageId, filename);
      if (!found.ok) {
        failure = found.message;
        break;
      }
      if (found.value === null) {
        items.push({ filename, status: 'notFound' });
        continue;
      }
      const deleted = await client.deleteAttachment(prep.base, prep.auth, found.value.id);
      if (!deleted.ok) {
        failure = deleted.message;
        break;
      }
      items.push({ filename, status: 'deleted' });
    }

    // Referensi dibuang hanya untuk lampiran yang sudah hilang. Berkas yang gagal tetap utuh di halaman.
    let pageError: string | undefined;
    const gone = items.map((i) => i.filename);
    if (section && gone.length > 0) {
      let current = body.value;
      let position = section.position;
      let next = removeAttachmentRefs(current, [{ position, filenames: gone }]);
      for (let attempt = 1; next !== current; attempt++) {
        const written = await client.updatePageBody(prep.base, prep.auth, pageId, next);
        if (written.ok) break;
        const conflict = written.error.kind === 'http' && written.error.status === 409;
        if (!conflict || attempt >= MAX_PAGE_WRITE_ATTEMPTS) {
          pageError = written.message;
          break;
        }
        const fresh = await client.getPageBody(prep.base, prep.auth, pageId);
        if (!fresh.ok) {
          pageError = fresh.message;
          break;
        }
        current = fresh.value;
        const again = findTcSectionsOnPage(current, [expectation]).sections.get(input.testCaseNo);
        if (!again) break; // section hilang di versi terbaru: tidak ada baris yang perlu diubah
        position = again.position;
        next = removeAttachmentRefs(current, [{ position, filenames: gone }]);
      }
    }

    if (failure !== null) {
      return pageError === undefined
        ? { ok: false, reason: 'failed', message: failure, items }
        : { ok: false, reason: 'failed', message: failure, items, pageError };
    }
    const out: Extract<ScEvidenceDeleteOutcome, { ok: true }> = { ok: true, items };
    if (!section) out.sectionNotFound = true;
    if (pageError !== undefined) out.pageError = pageError;
    return out;
  } catch {
    return { ok: false, reason: 'failed', message: PUBLISH_MESSAGES.unexpected };
  }
}

// ---------- Perbarui SC Page yang sudah ada dengan macro Test (Phase 9 Requirement 100) ----------

export type ScJiraPatchInput = {
  folderUrl: string | null;
  /** Halaman SC tujuan, yaitu project.scPage.pageId. */
  pageId?: string | null;
  /** Id test case berurutan sesuai nomor TC (indeks 0 adalah TC01). */
  testCaseIds: readonly string[];
  /** project.jiraTestKeys: tcId -> key Test. */
  jiraTestKeys?: Record<string, string>;
};

/** Bentuk hasil sama dengan TcSendOutcome: gagal menulis halaman dilaporkan lewat pageError. */
export type ScJiraPatchOutcome =
  | {
      ok: true;
      pageId: string;
      /** true bila halaman ditulis ulang. */
      changed: boolean;
      /** Nomor TC yang punya key tetapi selnya tidak ditemukan di halaman. */
      missing: number[];
      /** Terisi bila halaman tidak bisa ditulis ulang (versi bentrok, 401, 403, 404, jaringan). */
      pageError?: string;
    }
  | { ok: false; reason: 'config' | 'pageMissing' | 'searchFailed'; message: string };

/**
 * Membaca body halaman SC, menyisipkan macro Jira ke sel No. Test Case, dan menulis ulang halaman
 * hanya bila body berubah. Versi halaman dinaikkan oleh klien (updatePageBody). Tidak pernah throw.
 */
export async function updateScPageJiraMacros(input: ScJiraPatchInput, deps: PublishDeps): Promise<ScJiraPatchOutcome> {
  const pageId = typeof input.pageId === 'string' ? input.pageId.trim() : '';
  if (pageId === '') {
    return { ok: false, reason: 'pageMissing', message: PUBLISH_MESSAGES.scPageMissing };
  }
  try {
    const prep = await prepareFolderLink(input.folderUrl, deps);
    if (!prep.ok) {
      return { ok: false, reason: prep.reason === 'config' ? 'config' : 'searchFailed', message: prep.message };
    }
    const body = await deps.client.getPageBody(prep.base, prep.auth, pageId);
    if (!body.ok) return { ok: false, reason: 'searchFailed', message: body.message };

    const patched = patchJiraMacrosInScBody(body.value, input.jiraTestKeys, input.testCaseIds);
    if (!patched.changed) return { ok: true, pageId, changed: false, missing: patched.missing };

    const written = await deps.client.updatePageBody(prep.base, prep.auth, pageId, patched.body);
    if (!written.ok) {
      return { ok: true, pageId, changed: false, missing: patched.missing, pageError: written.message };
    }
    return { ok: true, pageId, changed: true, missing: patched.missing };
  } catch {
    return { ok: false, reason: 'searchFailed', message: PUBLISH_MESSAGES.unexpected };
  }
}
