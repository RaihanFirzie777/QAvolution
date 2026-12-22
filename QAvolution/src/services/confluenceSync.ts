// Phase 11 task 4.1: membaca halaman SC Confluence untuk project bersama.
// Dua kebutuhan: mencari halaman SC yang sudah ada untuk sebuah project (penautan), dan membaca isi
// halaman menjadi daftar TC (sinkronisasi dan impor lewat link). Hanya membaca, tidak pernah menulis.
// Tidak pernah throw. Kegagalan jaringan tidak menandai PAT kedaluwarsa: hanya 401/403 dari
// testConnection yang memanggil onPatRejected (lihat resolveAuth), dan itu terjadi di resolveAuth.
import type { ParsedScTc } from '../utils/confluenceTcParse';
import { parseScPage } from '../utils/confluenceTcParse';
import { buildScPageTitle } from '../utils/scTitle';
import type { ConfluenceError } from './confluence';
import { findScInLink, prepareFolderLink, PUBLISH_MESSAGES } from './confluencePublish';
import type { PreparedLink, PublishDeps } from './confluencePublish';
import type { ConfluenceAuth } from '../types/confluence';

// ---------- Cari halaman SC yang sudah ada ----------

export type FindExistingScResult =
  | { ok: true; found: true; pageId: string; pageUrl: string }
  | { ok: true; found: false }
  | { ok: false; reason: 'config' | 'searchFailed'; message: string };

/**
 * Mencari halaman SC berjudul `buildScPageTitle(projectTitle)` di folder `folderUrl`. Alurnya sama dengan
 * checkScTitleFree: parse link, autentikasi (PAT), cari folder, cari judul di space folder itu.
 * config: link folder kosong atau tidak valid, atau PAT belum ada/ditolak. searchFailed: jaringan atau
 * Confluence gagal menjawab.
 */
export async function findExistingScPage(
  input: { folderUrl: string | null; projectTitle: string },
  deps: PublishDeps,
): Promise<FindExistingScResult> {
  try {
    const prep = await prepareFolderLink(input.folderUrl, deps);
    if (!prep.ok) return { ok: false, reason: prep.reason, message: prep.message };
    const found = await findScInLink(prep.link, prep.base, prep.auth, deps, buildScPageTitle(input.projectTitle));
    if (found.kind === 'failed') return { ok: false, reason: 'searchFailed', message: found.message };
    if (found.kind === 'missing') return { ok: true, found: false };
    return { ok: true, found: true, pageId: found.pageId, pageUrl: found.pageUrl };
  } catch {
    return { ok: false, reason: 'searchFailed', message: PUBLISH_MESSAGES.scSearchFailed };
  }
}

// ---------- Baca isi halaman SC ----------

/**
 * config: link tidak valid atau host tidak diizinkan. pat: PAT belum ada, ditolak, atau 401.
 * forbidden: 403. notFound: 404 atau judul di link tidak ketemu. network: jaringan atau timeout.
 * error: lainnya (respons tidak dikenali, 5xx).
 */
export type ReadScFailReason = 'config' | 'pat' | 'forbidden' | 'notFound' | 'network' | 'error';

export type ReadScPageOk = {
  ok: true;
  tcs: ParsedScTc[];
  /** Judul halaman, atau null bila tidak terbaca. */
  title: string | null;
  /** Id halaman induk (ancestor terakhir), atau null bila halaman di akar space atau tidak terbaca. */
  parentId: string | null;
};
export type ReadScPageFail = { ok: false; reason: ReadScFailReason; message: string };
export type ReadScPageResult = ReadScPageOk | ReadScPageFail;

function reasonOfClientError(error: ConfluenceError): ReadScFailReason {
  switch (error.kind) {
    case 'host_not_allowed':
      return 'config';
    case 'sso_rejected':
      return 'pat';
    case 'network':
    case 'timeout':
      return 'network';
    case 'bad_response':
      return 'error';
    case 'http':
      if (error.status === 401) return 'pat';
      if (error.status === 403) return 'forbidden';
      if (error.status === 404) return 'notFound';
      return 'error';
  }
}

function failOfPrep(prep: Extract<PreparedLink, { ok: false }>): ReadScPageFail {
  let reason: ReadScFailReason = 'config';
  if (prep.failure) reason = prep.failure.kind === 'pat' ? 'pat' : reasonOfClientError(prep.failure.error);
  return { ok: false, reason, message: prep.message };
}

const UNEXPECTED: ReadScPageFail = { ok: false, reason: 'error', message: PUBLISH_MESSAGES.unexpected };

async function readPage(base: string, auth: ConfluenceAuth, pageId: string, deps: PublishDeps): Promise<ReadScPageResult> {
  const id = pageId.trim();
  if (id === '') return { ok: false, reason: 'notFound', message: PUBLISH_MESSAGES.folderNotFound };
  const body = await deps.client.getPageBody(base, auth, id);
  if (!body.ok) return { ok: false, reason: reasonOfClientError(body.error), message: body.message };
  const page = await deps.client.getPage(base, auth, id);
  if (!page.ok) return { ok: false, reason: reasonOfClientError(page.error), message: page.message };
  return {
    ok: true,
    tcs: parseScPage(body.value),
    title: page.value.title ?? null,
    parentId: page.value.parentId ?? null,
  };
}

/**
 * Membaca halaman SC `pageId`. `folderUrl` (link folder project) menentukan host Confluence dan sesi PAT.
 * Link Share di `folderUrl` di-resolve lebih dulu.
 */
export async function readScPage(
  input: { pageId: string; folderUrl: string | null },
  deps: PublishDeps,
): Promise<ReadScPageResult> {
  try {
    const prep = await prepareFolderLink(input.folderUrl, deps);
    if (!prep.ok) return failOfPrep(prep);
    return await readPage(prep.base, prep.auth, input.pageId, deps);
  } catch {
    return UNEXPECTED;
  }
}

export type ReadScPageByLinkOk = ReadScPageOk & {
  pageId: string;
  /** Link https halaman (`<base>/pages/viewpage.action?pageId=<id>`). */
  pageUrl: string;
  /** Base URL Confluence dari link, untuk menyusun link folder induk. */
  baseUrl: string;
};
export type ReadScPageByLinkResult = ReadScPageByLinkOk | ReadScPageFail;

/**
 * Membaca halaman SC dari link halaman itu sendiri (impor lewat link). Bentuk link yang diterima sama dengan
 * parseConfluenceFolderUrl: viewpage.action?pageId, /spaces/KEY/pages/ID, /display/KEY/Judul, dan link Share /x/token.
 * Bentuk display dicari lewat space dan judul.
 */
export async function readScPageByLink(url: string, deps: PublishDeps): Promise<ReadScPageByLinkResult> {
  try {
    const prep = await prepareFolderLink(url, deps);
    if (!prep.ok) return failOfPrep(prep);
    let pageId = prep.link.pageId;
    if (pageId === undefined) {
      if (!prep.link.spaceKey || !prep.link.titleHint) {
        return { ok: false, reason: 'notFound', message: PUBLISH_MESSAGES.folderNotFound };
      }
      const found = await deps.client.findPageByTitle(prep.base, prep.auth, prep.link.spaceKey, prep.link.titleHint);
      if (!found.ok) return { ok: false, reason: reasonOfClientError(found.error), message: found.message };
      if (found.value === null) return { ok: false, reason: 'notFound', message: PUBLISH_MESSAGES.folderNotFound };
      pageId = found.value.id;
    }
    const read = await readPage(prep.base, prep.auth, pageId, deps);
    if (!read.ok) return read;
    const root = prep.base.trim().replace(/\/+$/, '');
    return {
      ...read,
      pageId,
      pageUrl: `${root}/pages/viewpage.action?pageId=${encodeURIComponent(pageId)}`,
      baseUrl: prep.base,
    };
  } catch {
    return UNEXPECTED;
  }
}
