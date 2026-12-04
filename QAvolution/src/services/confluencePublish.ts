// Phase 4: orkestrator publikasi hasil run ke Confluence.
// Bergantung hanya pada antarmuka ConfluenceClient. Tidak pernah throw, dan tidak ada state
// atau pesan yang memuat kredensial. Satu-satunya log adalah console.warn "[confluence-attach]"
// untuk lampiran yang gagal (nama berkas, ukuran, tipe konten, jenis, status), tanpa URI atau token.
import { DEVICE_LABELS } from '../constants/config';
import type { ConfluenceAuth, ConfluenceCredential, ConfluenceState } from '../types/confluence';
import type { ProjectRun, ScenarioTestCase } from '../types/scenario';
import {
  attachmentPlan,
  buildConfluenceStorageBody,
  datedPageTitle,
  pageTitle,
} from '../utils/confluenceBody';
import type { AttachmentPlanItem } from '../utils/confluenceBody';
import { parseConfluenceFolderUrl } from '../utils/confluenceFolderUrl';
import type { FolderLink } from '../utils/confluenceFolderUrl';
import { CONFLUENCE_MESSAGES } from './confluence';
import type { ConfluenceClient, ConfluenceError } from './confluence';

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
};

export type AuthResult =
  | { ok: true; auth: ConfluenceAuth; displayName: string | null }
  | { ok: false; reason: 'sso_rejected' | 'pat_missing' | 'pat_rejected' | 'error'; message: string };

export const PUBLISH_MESSAGES = {
  ssoRejectedHint: 'SSO BRIAM tidak diterima Confluence. Atur token cadangan di menu Profil.',
  patMissing: 'PAT Confluence belum ada. Tambahkan di halaman Profil.',
  patRejected: 'PAT Confluence ditolak atau kedaluwarsa. Ganti di halaman Profil.',
  folderMissing: 'Link folder Confluence belum diisi',
  folderNotFound: 'Space atau parent page tidak ditemukan',
  sent: 'Hasil terkirim ke Confluence',
  partial: 'Halaman dibuat, tetapi sebagian evidence gagal diunggah',
  alreadySent: 'Hasil sudah terkirim ke Confluence',
  uploadTimeout: 'Upload lampiran melebihi batas waktu (koneksi lambat atau file besar)',
  attachmentsFailed: (n: number) => `${n} lampiran gagal diunggah`,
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
      const detail = failure.serverMessage ?? 'Periksa sesi BRIAM, token cadangan, dan izin halaman.';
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
      return { ok: false, reason: 'pat_rejected', message: PUBLISH_MESSAGES.patRejected };
    }
    return { ok: false, reason: 'error', message: r.message };
  } catch {
    return { ok: false, reason: 'error', message: CONFLUENCE_MESSAGES.network };
  }
}

function failedState(message: string): PublishOutcome {
  return { confluence: { status: 'failed', lastError: message }, message };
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
): Promise<{ ok: true; link: FolderLink; auth: ConfluenceAuth } | { ok: false; message: string }> {
  const r = await deps.client.resolveShortLink(link.baseUrl, link.token ?? '', auth);
  if (!r.ok) return { ok: false, message: r.message };
  if (r.value.baseUrl === link.baseUrl) return { ok: true, link: r.value, auth };
  const again = await resolveAuth(deps.client, r.value.baseUrl, deps.session, deps.loadToken, deps.onPatRejected);
  if (!again.ok) return { ok: false, message: again.message };
  return { ok: true, link: r.value, auth: again.auth };
}

type Ctx = { pageId?: string; pageUrl?: string; planNames?: string[] };

async function fullPublish(input: PublishInput, deps: PublishDeps, ctx: Ctx): Promise<PublishOutcome> {
  const { run, testCases, projectTitle } = input;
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

  // 5. Judul dan tabrakan judul.
  let title = pageTitle(projectTitle);
  let dated = false;
  const existing = await client.findPageByTitle(base, auth, spaceKey, title);
  if (existing.ok) {
    if (existing.value !== null) {
      title = datedPageTitle(projectTitle, run.confirmedAt);
      dated = true;
    }
  } else if (existing.error.kind === 'network' || existing.error.kind === 'timeout') {
    return failedState(existing.message);
  }

  // 6. Buat halaman (satu kali ulang dengan judul bertanggal bila judul sudah ada).
  const storageBody = buildConfluenceStorageBody({
    run,
    testCases,
    deviceLabels: deps.deviceLabels ?? DEVICE_LABELS,
  });
  let created = await client.createPage(base, auth, { spaceKey, parentPageId, title, storageBody });
  if (!created.ok && !dated && created.error.kind === 'http' && created.error.duplicateTitle) {
    title = datedPageTitle(projectTitle, run.confirmedAt);
    dated = true;
    created = await client.createPage(base, auth, { spaceKey, parentPageId, title, storageBody });
  }
  if (!created.ok) return failedState(created.message);
  const pageId = created.value.id;
  const pageUrl = created.value.url;
  ctx.pageId = pageId;
  ctx.pageUrl = pageUrl;

  // 7. Simpan id halaman sebelum unggahan pertama.
  const plan = attachmentPlan(run);
  ctx.planNames = plan.map((p) => p.filename);
  if (plan.length === 0) return finishUploads(pageId, pageUrl, { failed: [], errors: [], details: [] }, deps);
  deps.save({ status: 'partial', pageId, pageUrl, failedAttachments: ctx.planNames.slice() });

  // 8-9. Unggah berurutan.
  const result = await uploadItems(plan, deps, base, auth, pageId);
  return finishUploads(pageId, pageUrl, result, deps);
}

export async function publishRun(input: PublishInput, deps: PublishDeps): Promise<PublishOutcome> {
  if (input.run.confluence.pageId) return retryPublish(input, deps);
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
  const current = input.run.confluence;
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

    const plan = attachmentPlan(input.run);
    const wanted = current.failedAttachments ? new Set(current.failedAttachments) : null;
    const items = wanted ? plan.filter((p) => wanted.has(p.filename)) : plan;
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
