// Phase 4: orkestrator publikasi hasil run ke Confluence.
// Bergantung hanya pada antarmuka ConfluenceClient. Tidak pernah throw, tidak pernah log,
// dan tidak ada state atau pesan yang memuat kredensial.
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

export type PublishOutcome = { confluence: ConfluenceState; message: string };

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
  fileMissing: 'Evidence tidak ditemukan',
  uploadTimeout: 'Upload lampiran melebihi batas waktu (koneksi lambat atau file besar)',
  attachmentsFailed: (n: number) => `${n} lampiran gagal diunggah`,
} as const;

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

/** Unggah berurutan. Mengembalikan nama file yang gagal (urutan rencana) dan pesannya. */
async function uploadItems(
  items: AttachmentPlanItem[],
  deps: PublishDeps,
  baseUrl: string,
  auth: ConfluenceAuth,
  pageId: string,
): Promise<{ failed: string[]; errors: string[] }> {
  const failed: string[] = [];
  const errors: string[] = [];
  for (const item of items) {
    let exists = false;
    try {
      exists = await deps.fileExists(item.uri);
    } catch {
      exists = false;
    }
    if (!exists) {
      failed.push(item.filename);
      errors.push(PUBLISH_MESSAGES.fileMissing);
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
    if (!r.ok) {
      failed.push(item.filename);
      errors.push(r.error.kind === 'timeout' ? PUBLISH_MESSAGES.uploadTimeout : r.message);
    }
  }
  return { failed, errors };
}

function finishUploads(
  pageId: string,
  pageUrl: string,
  result: { failed: string[]; errors: string[] },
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
  if (plan.length === 0) return finishUploads(pageId, pageUrl, { failed: [], errors: [] }, deps);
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
  const message = CONFLUENCE_MESSAGES.network;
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
        lastError: CONFLUENCE_MESSAGES.network,
      },
      message: CONFLUENCE_MESSAGES.network,
    };
  }
}
