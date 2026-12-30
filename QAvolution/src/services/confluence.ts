// Phase 4: klien REST Confluence (v1). Sesi BRIAM dikirim sebagai cookie
// iPlanetDirectoryPro, token pribadi (PAT) sebagai cadangan, tidak pernah keduanya.
// Tanpa throw; pesan hanya dari konstanta dan nomor status. Satu-satunya console adalah
// console.warn "[confluence-attach]" saat transport unggah lampiran melempar (nama dan pesan
// exception, dengan URI, path, dan kredensial disensor).
import { CONFLUENCE_ALLOWED_HOST_SUFFIXES } from '../constants/config';
import type { ConfluenceAuth } from '../types/confluence';
import { isAllowedHost, parseConfluenceFolderUrl } from '../utils/confluenceFolderUrl';
import type { FolderLink } from '../utils/confluenceFolderUrl';

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** Satu unggah multipart: berkas lokal `fileUri` dikirim sebagai field `fieldName` dengan nama `filename`. */
export type UploadRequest = {
  url: string;
  fileUri: string;
  filename: string;
  fieldName: 'file';
  mimeType: string;
  headers: Record<string, string>;
};
export type UploadResponse = { status: number; headers: Record<string, string>; body: string };
/** Port unggah lampiran. Default: FileSystem.uploadAsync (lihat expoAdapters.ts). */
export type UploadLike = (req: UploadRequest) => Promise<UploadResponse>;

// Dimuat saat dipakai agar modul ini tetap bisa diuji tanpa modul native Expo.
const expoUpload: UploadLike = (req) => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const adapters = require('./expoAdapters') as typeof import('./expoAdapters');
  return adapters.expoAttachmentUpload(req);
};

const ATTACH_LOG_PREFIX = '[confluence-attach]';

/** Nama dan pesan exception tanpa URI, path absolut, atau nilai kredensial. */
function describeThrown(e: unknown, secrets: string[]): string {
  const name = e instanceof Error ? e.name : typeof e;
  let message = e instanceof Error ? e.message : String(e);
  for (const s of secrets) if (s !== '') message = message.split(s).join('<redacted>');
  message = message
    .replace(/[a-z][a-z0-9+.-]*:\/\/[^\s'"]*/gi, '<uri>')
    .replace(/(?:\/[^\s/'"]+){2,}\/?/g, '<path>');
  if (message.length > 200) message = message.slice(0, 200) + '...';
  return `name=${name} message=${JSON.stringify(message)}`;
}

export type ConfluenceConfig = { allowedHostSuffixes: readonly string[] };

export type ConfluenceError =
  | { kind: 'host_not_allowed' }
  | { kind: 'sso_rejected' } // 401/403/anonim/redirect/HTML saat memakai sesi BRIAM
  | { kind: 'http'; status: number; duplicateTitle: boolean } // termasuk 401 saat memakai token
  | { kind: 'network' }
  | { kind: 'timeout' }
  | { kind: 'bad_response'; status?: number }; // status diisi untuk redirect/HTML agar bisa didiagnosis

export type ClientResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: ConfluenceError; message: string };

export type PageRef = {
  id: string;
  spaceKey: string;
  /** Hanya diisi getPage bila respons memuatnya. */
  title?: string;
  /** Hanya diisi getPage: id ancestor terakhir, atau null bila ancestors kosong. Tidak ada bila respons tanpa ancestors. */
  parentId?: string | null;
};

export interface ConfluenceClient {
  /** Ikuti redirect link Share (/x/<token>) dan kembalikan link halaman tujuan (pageId atau spaces/display). */
  resolveShortLink(baseUrl: string, token: string, auth: ConfluenceAuth): Promise<ClientResult<FolderLink>>;
  testConnection(
    baseUrl: string,
    auth: ConfluenceAuth,
  ): Promise<ClientResult<{ displayName: string | null }>>;
  getPage(baseUrl: string, auth: ConfluenceAuth, pageId: string): Promise<ClientResult<PageRef>>;
  /** Storage body (format XML Confluence) halaman. Dipakai untuk mencocokkan TC di halaman SC. */
  getPageBody(baseUrl: string, auth: ConfluenceAuth, pageId: string): Promise<ClientResult<string>>;
  findPageByTitle(
    baseUrl: string,
    auth: ConfluenceAuth,
    spaceKey: string,
    title: string,
  ): Promise<ClientResult<PageRef | null>>;
  createPage(
    baseUrl: string,
    auth: ConfluenceAuth,
    page: { spaceKey: string; parentPageId: string; title: string; storageBody: string },
  ): Promise<ClientResult<{ id: string; url: string }>>;
  uploadAttachment(
    baseUrl: string,
    auth: ConfluenceAuth,
    pageId: string,
    file: { uri: string; filename: string; contentType: string; kind: 'image' | 'video' },
  ): Promise<ClientResult<null>>;
  /**
   * Mencari lampiran bernama `filename` pada halaman. Kosong berarti null (lampiran tidak ada).
   * Hanya lampiran dengan nama persis yang dikembalikan.
   */
  findAttachment(
    baseUrl: string,
    auth: ConfluenceAuth,
    pageId: string,
    filename: string,
  ): Promise<ClientResult<{ id: string } | null>>;
  /** Menghapus lampiran berdasarkan id. HTTP 404 (sudah terhapus) dianggap berhasil. */
  deleteAttachment(baseUrl: string, auth: ConfluenceAuth, attachmentId: string): Promise<ClientResult<null>>;
  /**
   * Menulis ulang storage body halaman. Judul halaman dibaca ulang, dan versi dinaikkan satu
   * dari versi yang dibaca saat itu (Confluence menolak tulisan tanpa versi berikutnya).
   */
  updatePageBody(
    baseUrl: string,
    auth: ConfluenceAuth,
    pageId: string,
    storageBody: string,
  ): Promise<ClientResult<null>>;
  /**
   * Phase 11 Part 2: membaca content property halaman. HTTP 404 (properti belum ada) menghasilkan null.
   * `version` adalah nomor versi properti saat ini (dasar penulisan berikutnya).
   */
  getContentProperty(
    baseUrl: string,
    auth: ConfluenceAuth,
    pageId: string,
    key: string,
  ): Promise<ClientResult<{ value: unknown; version: number } | null>>;
  /**
   * Menulis content property. `expectedVersion` null: buat baru (POST). Selain itu: ganti (PUT) dengan versi
   * expectedVersion + 1. Versi yang basi muncul sebagai galat http 409.
   */
  putContentProperty(
    baseUrl: string,
    auth: ConfluenceAuth,
    pageId: string,
    key: string,
    value: unknown,
    expectedVersion: number | null,
  ): Promise<ClientResult<{ version: number }>>;
  /** Menghapus content property. HTTP 404 (sudah tidak ada) dianggap berhasil. */
  deleteContentProperty(
    baseUrl: string,
    auth: ConfluenceAuth,
    pageId: string,
    key: string,
  ): Promise<ClientResult<null>>;
  /** Menghapus halaman. HTTP 404 (sudah terhapus) dianggap berhasil. HTTP 403 tetap galat (izin). */
  deletePage(baseUrl: string, auth: ConfluenceAuth, pageId: string): Promise<ClientResult<null>>;
  /**
   * Riwayat versi halaman, terbaru dahulu. Bila endpoint versi tidak tersedia (Confluence Server lama),
   * hanya satu entri: pengubah terakhir halaman.
   */
  getPageVersions(
    baseUrl: string,
    auth: ConfluenceAuth,
    pageId: string,
  ): Promise<ClientResult<PageVersion[]>>;
  /**
   * Phase 11 Part 3 (Requirement 19.2): pembuat halaman dari riwayat (`expand=history`, `history.createdBy`).
   * Respons tanpa `history.createdBy` (atau tanpa identitas apa pun di dalamnya) menghasilkan null, bukan galat.
   */
  getPageCreator(
    baseUrl: string,
    auth: ConfluenceAuth,
    pageId: string,
  ): Promise<ClientResult<PageCreator | null>>;
}

/** Pembuat halaman menurut riwayat Confluence. Field yang tidak ada di respons bernilai null. */
export type PageCreator = {
  displayName: string | null;
  username: string | null;
  userKey: string | null;
  /** Waktu pembuatan (string ISO dari Confluence, apa adanya). */
  createdAt: string | null;
};

export type PageVersion = {
  number: number;
  by: { displayName: string | null; username: string | null };
  /** Waktu ubah (string ISO dari Confluence, apa adanya). */
  when: string;
};

export const CONFLUENCE_MESSAGES = {
  ssoRejected: 'SSO BRIlian ID tidak diterima Confluence',
  tokenInvalid: 'Token Confluence tidak valid atau kedaluwarsa',
  forbidden: 'Tidak punya izin menulis di space Confluence ini',
  notFound: 'Space atau parent page tidak ditemukan',
  network: 'Tidak dapat terhubung ke Confluence. Periksa koneksi/VPN',
  duplicateTitle: 'Judul halaman sudah dipakai di space Confluence ini',
  badResponse: 'Respons Confluence tidak dikenali',
  hostNotAllowed: 'Link Confluence harus di domain BRI (*.bri.co.id)',
  connectedAs: (name: string | null) =>
    name ? `Terhubung sebagai ${name}` : 'Terhubung ke Confluence',
} as const;

export const SHORT_LINK_MESSAGES = {
  noFinalUrl: 'Tidak dapat membaca tujuan link Confluence',
  notPage: 'Link tidak mengarah ke halaman Confluence yang valid',
} as const;
// Upload gambar dari kamera/galeri bisa beberapa MB lewat VPN, jadi diberi batas sendiri (bukan 20 s).
export const CONFLUENCE_TIMEOUTS = { requestMs: 20_000, imageUploadMs: 90_000, videoUploadMs: 120_000 } as const;

const SSO_COOKIE_NAME = 'iPlanetDirectoryPro';

/** Tanpa spasi, ';', ',' atau karakter kontrol, agar tidak ada injeksi header. */
export function isSafeTokenId(tokenId: string): boolean {
  return typeof tokenId === 'string' && /^[^\s;,\x00-\x1f\x7f]+$/.test(tokenId);
}

/** sso -> Cookie saja, pat -> Authorization saja. Tidak pernah keduanya. */
export function authHeaders(auth: ConfluenceAuth): Record<string, string> {
  if (auth.kind === 'sso') return { Cookie: `${SSO_COOKIE_NAME}=${auth.tokenId}` };
  return { Authorization: `Bearer ${auth.token}` };
}

export function mapConfluenceError(e: ConfluenceError, auth: ConfluenceAuth['kind']): string {
  switch (e.kind) {
    case 'host_not_allowed':
      return CONFLUENCE_MESSAGES.hostNotAllowed;
    case 'sso_rejected':
      return CONFLUENCE_MESSAGES.ssoRejected;
    case 'network':
    case 'timeout':
      return CONFLUENCE_MESSAGES.network;
    case 'bad_response':
      return CONFLUENCE_MESSAGES.badResponse;
    case 'http':
      if (e.status === 401) {
        return auth === 'pat' ? CONFLUENCE_MESSAGES.tokenInvalid : CONFLUENCE_MESSAGES.ssoRejected;
      }
      if (e.status === 403) return CONFLUENCE_MESSAGES.forbidden;
      if (e.status === 404) return CONFLUENCE_MESSAGES.notFound;
      if (e.status === 400 && e.duplicateTitle) return CONFLUENCE_MESSAGES.duplicateTitle;
      return `Confluence menolak permintaan (HTTP ${e.status})`;
  }
}

function fail<T>(error: ConfluenceError, auth: ConfluenceAuth['kind']): ClientResult<T> {
  return { ok: false, error, message: mapConfluenceError(error, auth) };
}

/** Host dari baseUrl https; null bila bukan https atau berisi kredensial. Dipakai juga confluenceAttachments. */
export function hostOf(baseUrl: string): string | null {
  const trimmed = typeof baseUrl === 'string' ? baseUrl.trim() : '';
  if (!/^https:\/\//i.test(trimmed)) return null;
  const rest = trimmed.slice('https://'.length);
  const end = rest.search(/[/?#]/);
  const authority = end === -1 ? rest : rest.slice(0, end);
  if (authority === '' || authority.includes('@')) return null;
  const host = authority.startsWith('[')
    ? authority.slice(0, authority.indexOf(']') + 1)
    : authority.replace(/:\d*$/, '');
  return host === '' ? null : host.toLowerCase();
}

function cleanBase(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

function isJsonRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

type RequestSpec = {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  extraHeaders?: Record<string, string>;
  write?: boolean;
  body?: string;
  /** Bila ada, request dikirim lewat port unggah (multipart), bukan fetch. */
  upload?: { fileUri: string; filename: string; mimeType: string };
  timeoutMs: number;
  /** HTTP 403 dianggap sesi ditolak (hanya testConnection). */
  forbiddenIsSso?: boolean;
  /** Unggah lampiran: penolakan karena nama berkas sudah ada di halaman dianggap sudah terunggah. */
  duplicateNameIsOk?: boolean;
};

/** Pesan Confluence saat lampiran dengan nama yang sama sudah ada di halaman. */
const DUPLICATE_ATTACHMENT_RE = /same file name|already exists/i;

type RawOk = { status: number; text: string };

/** Respons dari fetch atau port unggah, dalam bentuk yang sama untuk klasifikasi. */
type RawResponse = { status: number; contentType: string; opaqueRedirect: boolean; text: () => Promise<string> };

function headerValue(headers: Record<string, string> | undefined, name: string): string {
  if (!headers) return '';
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
  return key === undefined ? '' : String(headers[key] ?? '');
}

export function createConfluenceClient(
  config: ConfluenceConfig,
  fetchImpl: FetchLike = (url, init) => fetch(url, init),
  timeouts: { requestMs: number; videoUploadMs: number; imageUploadMs?: number } = CONFLUENCE_TIMEOUTS,
  uploadImpl: UploadLike = expoUpload,
): ConfluenceClient {
  async function viaFetch(url: string, headers: Record<string, string>, spec: RequestSpec, signal: AbortSignal): Promise<RawResponse> {
    const init: RequestInit = { method: spec.method, headers, credentials: 'omit', redirect: 'manual', signal };
    if (spec.body !== undefined) init.body = spec.body;
    const res = await fetchImpl(url, init);
    return {
      status: res.status,
      contentType: (res.headers?.get?.('content-type') ?? '').toLowerCase(),
      opaqueRedirect: (res as { type?: string }).type === 'opaqueredirect',
      text: () => res.text(),
    };
  }

  async function viaUpload(url: string, headers: Record<string, string>, upload: NonNullable<RequestSpec['upload']>): Promise<RawResponse> {
    const res = await uploadImpl({
      url,
      fileUri: upload.fileUri,
      filename: upload.filename,
      fieldName: 'file',
      mimeType: upload.mimeType,
      headers,
    });
    const body = typeof res.body === 'string' ? res.body : '';
    return {
      status: res.status,
      contentType: headerValue(res.headers, 'content-type').toLowerCase(),
      opaqueRedirect: false,
      text: async () => body,
    };
  }

  /** Cek allowlist, kirim request, klasifikasikan respons. Tidak pernah throw. */
  async function send(
    baseUrl: string,
    auth: ConfluenceAuth,
    spec: RequestSpec,
  ): Promise<ClientResult<RawOk>> {
    const host = hostOf(baseUrl);
    if (host === null || !isAllowedHost(host, config.allowedHostSuffixes)) {
      return fail({ kind: 'host_not_allowed' }, auth.kind);
    }
    if (auth.kind === 'sso' && !isSafeTokenId(auth.tokenId)) {
      return fail({ kind: 'sso_rejected' }, auth.kind);
    }
    if (auth.kind === 'pat' && !isSafeTokenId(auth.token)) {
      return fail({ kind: 'http', status: 401, duplicateTitle: false }, auth.kind);
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(spec.extraHeaders ?? {}),
      ...authHeaders(auth),
    };
    if (spec.write) headers['X-Atlassian-Token'] = 'no-check';

    const controller = new AbortController();
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // uploadAsync tidak bisa di-abort, jadi batas waktu juga ditegakkan lewat Promise.race.
    const deadline = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
        reject(new Error('timeout'));
      }, spec.timeoutMs);
    });

    try {
      const url = cleanBase(baseUrl) + spec.path;
      const work = spec.upload
        ? viaUpload(url, headers, spec.upload)
        : viaFetch(url, headers, spec, controller.signal);
      work.catch(() => undefined); // penolakan setelah timeout tidak boleh menjadi unhandled rejection
      const res = await Promise.race([work, deadline]);
      const status = res.status;
      const contentType = res.contentType;
      const isRedirect = (status >= 300 && status < 400) || res.opaqueRedirect || status === 0;
      const isHtml = contentType.includes('text/html');

      if (isRedirect || isHtml) {
        return fail(auth.kind === 'sso' ? { kind: 'sso_rejected' } : { kind: 'bad_response', status }, auth.kind);
      }

      if (status === 401 && auth.kind === 'sso') return fail({ kind: 'sso_rejected' }, auth.kind);
      if (status === 403 && auth.kind === 'sso' && spec.forbiddenIsSso) {
        return fail({ kind: 'sso_rejected' }, auth.kind);
      }

      let text = '';
      try {
        text = await res.text();
      } catch {
        if (timedOut) return fail({ kind: 'timeout' }, auth.kind);
        text = '';
      }

      if (status < 200 || status >= 300) {
        // File dengan nama yang sama sudah ada di halaman: lampirannya sudah ada, jadi tidak diunggah ulang
        // dan attachment lain di halaman tidak disentuh.
        if (spec.duplicateNameIsOk && (status === 400 || status === 409) && DUPLICATE_ATTACHMENT_RE.test(text)) {
          return { ok: true, value: { status, text } };
        }
        const duplicateTitle = status === 400 && /already exists/i.test(text);
        return fail({ kind: 'http', status, duplicateTitle }, auth.kind);
      }
      return { ok: true, value: { status, text } };
    } catch (e) {
      if (spec.upload) {
        const secrets = auth.kind === 'sso' ? [auth.tokenId] : [auth.token];
        console.warn(
          `${ATTACH_LOG_PREFIX} request error file=${spec.upload.filename} timedOut=${timedOut} ${describeThrown(e, secrets)}`,
        );
      }
      return fail({ kind: timedOut ? 'timeout' : 'network' }, auth.kind);
    } finally {
      clearTimeout(timer);
    }
  }

  function parseJson(raw: RawOk): Record<string, unknown> | null {
    try {
      const v: unknown = JSON.parse(raw.text);
      return isJsonRecord(v) ? v : null;
    } catch {
      return null;
    }
  }

  function toPageRef(v: unknown): PageRef | null {
    if (!isJsonRecord(v) || typeof v.id !== 'string' || v.id === '') return null;
    const space = v.space;
    if (!isJsonRecord(space) || typeof space.key !== 'string' || space.key === '') return null;
    return { id: v.id, spaceKey: space.key };
  }

  /** PageRef dengan judul dan induk (ancestor terakhir). Tanpa field ancestors di respons, parentId tidak diisi. */
  function toPageRefWithParent(v: unknown): PageRef | null {
    const ref = toPageRef(v);
    if (!ref || !isJsonRecord(v)) return ref;
    if (typeof v.title === 'string' && v.title !== '') ref.title = v.title;
    if (Array.isArray(v.ancestors)) {
      const last: unknown = v.ancestors[v.ancestors.length - 1];
      ref.parentId = isJsonRecord(last) && typeof last.id === 'string' && last.id !== '' ? last.id : null;
    }
    return ref;
  }

  return {
    async resolveShortLink(baseUrl, token, auth) {
      const host = hostOf(baseUrl);
      if (host === null || !isAllowedHost(host, config.allowedHostSuffixes)) {
        return fail({ kind: 'host_not_allowed' }, auth.kind);
      }
      const bad = (message: string): ClientResult<FolderLink> => ({
        ok: false,
        error: { kind: 'bad_response' },
        message,
      });
      if (!/^[A-Za-z0-9_-]{4,32}$/.test(token)) return bad(SHORT_LINK_MESSAGES.notPage);
      if (auth.kind === 'sso' && !isSafeTokenId(auth.tokenId)) return fail({ kind: 'sso_rejected' }, auth.kind);
      if (auth.kind === 'pat' && !isSafeTokenId(auth.token)) {
        return fail({ kind: 'http', status: 401, duplicateTitle: false }, auth.kind);
      }
      const controller = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeouts.requestMs);
      try {
        // Redirect diikuti normal; hanya URL akhir yang dipakai, tubuh respons tidak dibaca.
        const res = await fetchImpl(cleanBase(baseUrl) + '/x/' + token, {
          method: 'GET',
          headers: { Accept: 'text/html,*/*', ...authHeaders(auth) },
          credentials: 'omit',
          redirect: 'follow',
          signal: controller.signal,
        });
        const status = res.status;
        if (status < 200 || status >= 300) {
          return fail({ kind: 'http', status, duplicateTitle: false }, auth.kind);
        }
        const finalUrl = typeof res.url === 'string' ? res.url.trim() : '';
        if (finalUrl === '') return bad(SHORT_LINK_MESSAGES.noFinalUrl);
        const finalHost = hostOf(finalUrl);
        if (finalHost === null || !isAllowedHost(finalHost, config.allowedHostSuffixes)) {
          return fail({ kind: 'host_not_allowed' }, auth.kind);
        }
        const parsed = parseConfluenceFolderUrl(finalUrl, config.allowedHostSuffixes);
        if (!parsed.ok || parsed.link.kind === 'short') return bad(SHORT_LINK_MESSAGES.notPage);
        return { ok: true, value: parsed.link };
      } catch {
        return fail({ kind: timedOut ? 'timeout' : 'network' }, auth.kind);
      } finally {
        clearTimeout(timer);
      }
    },    async testConnection(baseUrl, auth) {
      const r = await send(baseUrl, auth, {
        method: 'GET',
        path: '/rest/api/user/current',
        timeoutMs: timeouts.requestMs,
        forbiddenIsSso: true,
      });
      if (!r.ok) return r;
      const json = parseJson(r.value);
      if (!json) return fail({ kind: 'bad_response' }, auth.kind);
      // Pengguna valid harus punya minimal satu field identitas berisi string non-kosong.
      const hasIdentity = ['username', 'userKey', 'displayName', 'name'].some((field) => {
        const v = json[field];
        return typeof v === 'string' && v.trim() !== '';
      });
      if (json.type === 'anonymous' || !hasIdentity) {
        return auth.kind === 'sso'
          ? fail({ kind: 'sso_rejected' }, auth.kind)
          : fail({ kind: 'http', status: 401, duplicateTitle: false }, auth.kind);
      }
      const displayName =
        typeof json.displayName === 'string' && json.displayName.trim() !== ''
          ? json.displayName
          : null;
      return { ok: true, value: { displayName } };
    },

    async getPage(baseUrl, auth, pageId) {
      const r = await send(baseUrl, auth, {
        method: 'GET',
        path: `/rest/api/content/${encodeURIComponent(pageId)}?expand=space,ancestors`,
        timeoutMs: timeouts.requestMs,
      });
      if (!r.ok) return r;
      const ref = toPageRefWithParent(parseJson(r.value));
      return ref ? { ok: true, value: ref } : fail({ kind: 'bad_response' }, auth.kind);
    },

    async getPageBody(baseUrl, auth, pageId) {
      const r = await send(baseUrl, auth, {
        method: 'GET',
        path: `/rest/api/content/${encodeURIComponent(pageId)}?expand=body.storage`,
        timeoutMs: timeouts.requestMs,
      });
      if (!r.ok) return r;
      const json = parseJson(r.value);
      const body = json && isJsonRecord(json.body) ? json.body : null;
      const storage = body && isJsonRecord(body.storage) ? body.storage : null;
      if (!storage || typeof storage.value !== 'string') return fail({ kind: 'bad_response' }, auth.kind);
      return { ok: true, value: storage.value };
    },

    async findPageByTitle(baseUrl, auth, spaceKey, title) {
      const r = await send(baseUrl, auth, {
        method: 'GET',
        path:
          `/rest/api/content?spaceKey=${encodeURIComponent(spaceKey)}` +
          `&title=${encodeURIComponent(title)}&type=page&expand=space`,
        timeoutMs: timeouts.requestMs,
      });
      if (!r.ok) return r;
      const json = parseJson(r.value);
      if (!json || !Array.isArray(json.results)) return fail({ kind: 'bad_response' }, auth.kind);
      if (json.results.length === 0) return { ok: true, value: null };
      const ref = toPageRef(json.results[0]);
      return ref ? { ok: true, value: ref } : fail({ kind: 'bad_response' }, auth.kind);
    },

    async createPage(baseUrl, auth, page) {
      const body = JSON.stringify({
        type: 'page',
        title: page.title,
        space: { key: page.spaceKey },
        ancestors: [{ id: page.parentPageId }],
        body: { storage: { value: page.storageBody, representation: 'storage' } },
      });
      const r = await send(baseUrl, auth, {
        method: 'POST',
        path: '/rest/api/content',
        extraHeaders: { 'Content-Type': 'application/json' },
        write: true,
        body,
        timeoutMs: timeouts.requestMs,
      });
      if (!r.ok) return r;
      const json = parseJson(r.value);
      if (!json || typeof json.id !== 'string' || json.id === '') {
        return fail({ kind: 'bad_response' }, auth.kind);
      }
      const links = isJsonRecord(json._links) ? json._links : null;
      const url =
        links && typeof links.base === 'string' && typeof links.webui === 'string'
          ? links.base + links.webui
          : `${cleanBase(baseUrl)}/pages/viewpage.action?pageId=${json.id}`;
      return { ok: true, value: { id: json.id, url } };
    },

    async updatePageBody(baseUrl, auth, pageId, storageBody) {
      const id = encodeURIComponent(pageId);
      const current = await send(baseUrl, auth, {
        method: 'GET',
        path: `/rest/api/content/${id}?expand=version`,
        timeoutMs: timeouts.requestMs,
      });
      if (!current.ok) return current;
      const json = parseJson(current.value);
      const version = json && isJsonRecord(json.version) ? json.version.number : undefined;
      if (!json || typeof json.title !== 'string' || json.title === '' || typeof version !== 'number') {
        return fail({ kind: 'bad_response' }, auth.kind);
      }
      const body = JSON.stringify({
        id: pageId,
        type: 'page',
        title: json.title,
        version: { number: version + 1 },
        body: { storage: { value: storageBody, representation: 'storage' } },
      });
      const r = await send(baseUrl, auth, {
        method: 'PUT',
        path: `/rest/api/content/${id}`,
        extraHeaders: { 'Content-Type': 'application/json' },
        write: true,
        body,
        timeoutMs: timeouts.requestMs,
      });
      return r.ok ? { ok: true, value: null } : r;
    },

    async uploadAttachment(baseUrl, auth, pageId, file) {
      const r = await send(baseUrl, auth, {
        method: 'POST',
        path: `/rest/api/content/${encodeURIComponent(pageId)}/child/attachment`,
        write: true,
        upload: { fileUri: file.uri, filename: file.filename, mimeType: file.contentType },
        duplicateNameIsOk: true,
        timeoutMs: file.kind === 'video' ? timeouts.videoUploadMs : (timeouts.imageUploadMs ?? timeouts.requestMs),
      });
      return r.ok ? { ok: true, value: null } : r;
    },

    async findAttachment(baseUrl, auth, pageId, filename) {
      const r = await send(baseUrl, auth, {
        method: 'GET',
        path:
          `/rest/api/content/${encodeURIComponent(pageId)}/child/attachment` +
          `?filename=${encodeURIComponent(filename)}`,
        timeoutMs: timeouts.requestMs,
      });
      if (!r.ok) return r;
      const json = parseJson(r.value);
      if (!json || !Array.isArray(json.results)) return fail({ kind: 'bad_response' }, auth.kind);
      // Filter nama di server bisa longgar, jadi hanya lampiran dengan judul persis yang dipakai.
      // Lampiran lain tidak boleh ikut terhapus (Requirement 10.6).
      for (const item of json.results as unknown[]) {
        if (!isJsonRecord(item)) continue;
        if (typeof item.title === 'string' && item.title !== filename) continue;
        if (typeof item.id !== 'string' || item.id === '') return fail({ kind: 'bad_response' }, auth.kind);
        return { ok: true, value: { id: item.id } };
      }
      return { ok: true, value: null };
    },

    async deleteAttachment(baseUrl, auth, attachmentId) {
      const r = await send(baseUrl, auth, {
        method: 'DELETE',
        path: `/rest/api/content/${encodeURIComponent(attachmentId)}`,
        write: true,
        timeoutMs: timeouts.requestMs,
      });
      if (r.ok) return { ok: true, value: null };
      // Lampiran sudah tidak ada: tujuan penghapusan sudah tercapai.
      if (r.error.kind === 'http' && r.error.status === 404) return { ok: true, value: null };
      return r;
    },

    async getContentProperty(baseUrl, auth, pageId, key) {
      const r = await send(baseUrl, auth, {
        method: 'GET',
        path: `/rest/api/content/${encodeURIComponent(pageId)}/property/${encodeURIComponent(key)}?expand=version`,
        timeoutMs: timeouts.requestMs,
      });
      if (!r.ok) {
        // Properti belum ada.
        if (r.error.kind === 'http' && r.error.status === 404) return { ok: true, value: null };
        return r;
      }
      const json = parseJson(r.value);
      const version = json && isJsonRecord(json.version) ? toWholeNumber(json.version.number) : null;
      if (!json || version === null) return fail({ kind: 'bad_response' }, auth.kind);
      return { ok: true, value: { value: json.value, version } };
    },

    async putContentProperty(baseUrl, auth, pageId, key, value, expectedVersion) {
      const id = encodeURIComponent(pageId);
      const create = expectedVersion === null;
      const body = JSON.stringify(
        create ? { key, value } : { key, value, version: { number: expectedVersion + 1 } },
      );
      const r = await send(baseUrl, auth, {
        method: create ? 'POST' : 'PUT',
        path: create ? `/rest/api/content/${id}/property` : `/rest/api/content/${id}/property/${encodeURIComponent(key)}`,
        extraHeaders: { 'Content-Type': 'application/json' },
        write: true,
        body,
        timeoutMs: timeouts.requestMs,
      });
      if (!r.ok) return r;
      // Respons normal memuat version.number; bila tidak terbaca, pakai nomor yang kita kirim.
      const json = parseJson(r.value);
      const returned = json && isJsonRecord(json.version) ? toWholeNumber(json.version.number) : null;
      return { ok: true, value: { version: returned ?? (create ? 1 : expectedVersion + 1) } };
    },

    async deleteContentProperty(baseUrl, auth, pageId, key) {
      const r = await send(baseUrl, auth, {
        method: 'DELETE',
        path: `/rest/api/content/${encodeURIComponent(pageId)}/property/${encodeURIComponent(key)}`,
        write: true,
        timeoutMs: timeouts.requestMs,
      });
      if (r.ok) return { ok: true, value: null };
      if (r.error.kind === 'http' && r.error.status === 404) return { ok: true, value: null };
      return r;
    },

    async deletePage(baseUrl, auth, pageId) {
      const r = await send(baseUrl, auth, {
        method: 'DELETE',
        path: `/rest/api/content/${encodeURIComponent(pageId)}`,
        write: true,
        timeoutMs: timeouts.requestMs,
      });
      if (r.ok) return { ok: true, value: null };
      // Halaman sudah tidak ada: tujuan penghapusan sudah tercapai (mengulang aman).
      if (r.error.kind === 'http' && r.error.status === 404) return { ok: true, value: null };
      return r;
    },

    async getPageVersions(baseUrl, auth, pageId) {
      const id = encodeURIComponent(pageId);
      const list = await send(baseUrl, auth, {
        method: 'GET',
        path: `/rest/api/content/${id}/version?limit=200`,
        timeoutMs: timeouts.requestMs,
      });
      if (list.ok) {
        const json = parseJson(list.value);
        const results = json && Array.isArray(json.results) ? (json.results as unknown[]) : null;
        if (results) {
          const versions = results.map(toPageVersion).filter((v): v is PageVersion => v !== null);
          // Daftar kosong dari endpoint yang menjawab tidak dipercaya; coba cadangan di bawah.
          if (versions.length > 0) return { ok: true, value: sortVersionsNewestFirst(versions) };
        }
      } else if (!isVersionEndpointMissing(list.error)) {
        return list;
      }
      // Cadangan (Confluence Server lama): hanya pengubah terakhir halaman.
      const page = await send(baseUrl, auth, {
        method: 'GET',
        path: `/rest/api/content/${id}?expand=version,history.lastUpdated`,
        timeoutMs: timeouts.requestMs,
      });
      if (!page.ok) return page;
      const json = parseJson(page.value);
      if (!json) return fail({ kind: 'bad_response' }, auth.kind);
      const history = isJsonRecord(json.history) ? json.history : null;
      const last = toPageVersion(history?.lastUpdated) ?? toPageVersion(json.version);
      if (!last) return fail({ kind: 'bad_response' }, auth.kind);
      return { ok: true, value: [last] };
    },

    async getPageCreator(baseUrl, auth, pageId) {
      const r = await send(baseUrl, auth, {
        method: 'GET',
        path: `/rest/api/content/${encodeURIComponent(pageId)}?expand=history`,
        timeoutMs: timeouts.requestMs,
      });
      if (!r.ok) return r;
      const json = parseJson(r.value);
      if (!json) return fail({ kind: 'bad_response' }, auth.kind);
      const history = isJsonRecord(json.history) ? json.history : null;
      const by = history && isJsonRecord(history.createdBy) ? history.createdBy : null;
      if (!by) return { ok: true, value: null };
      const displayName = nonEmptyString(by.displayName) ?? nonEmptyString(by.publicName);
      const username = nonEmptyString(by.username) ?? nonEmptyString(by.name);
      const userKey = nonEmptyString(by.userKey);
      if (displayName === null && username === null && userKey === null) return { ok: true, value: null };
      return { ok: true, value: { displayName, username, userKey, createdAt: nonEmptyString(history?.createdDate) } };
    },
  };
}

/** Bilangan bulat >= 0 dari number atau string angka; selain itu null. */
function toWholeNumber(v: unknown): number | null {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : null;
}

function nonEmptyString(v: unknown): string | null {
  return typeof v === 'string' && v.trim() !== '' ? v : null;
}

/** Satu entri versi dari bentuk `{ number, by: {...}, when }`. Toleran terhadap field yang hilang. */
function toPageVersion(v: unknown): PageVersion | null {
  if (!isJsonRecord(v)) return null;
  const number = toWholeNumber(v.number);
  if (number === null) return null;
  const by = isJsonRecord(v.by) ? v.by : {};
  return {
    number,
    by: {
      displayName: nonEmptyString(by.displayName) ?? nonEmptyString(by.publicName),
      username: nonEmptyString(by.username) ?? nonEmptyString(by.name),
    },
    when: typeof v.when === 'string' ? v.when : '',
  };
}

function sortVersionsNewestFirst(versions: PageVersion[]): PageVersion[] {
  return [...versions].sort((a, b) => b.number - a.number);
}

/** Endpoint /version tidak ada atau bentuknya tidak dikenali (Confluence Server lama). */
function isVersionEndpointMissing(e: ConfluenceError): boolean {
  if (e.kind === 'bad_response') return true;
  return e.kind === 'http' && (e.status === 400 || e.status === 404 || e.status === 405 || e.status === 501);
}

export const confluenceClient: ConfluenceClient = createConfluenceClient({
  allowedHostSuffixes: CONFLUENCE_ALLOWED_HOST_SUFFIXES,
});
