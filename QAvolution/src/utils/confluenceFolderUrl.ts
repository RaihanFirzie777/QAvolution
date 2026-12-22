// Phase 4: parser murni untuk link folder/halaman Confluence yang ditempel tester.
// Tanpa React, tanpa import native, tanpa global `URL` (URL di React Native tidak lengkap),
// dan tanpa request jaringan.
import { CONFLUENCE_ALLOWED_HOST_SUFFIXES } from '../constants/config';

export type FolderLink = {
  baseUrl: string;
  pageId?: string;
  spaceKey?: string;
  titleHint?: string;
  /** 'short' = link Share Confluence (/x/<token>), belum punya pageId; harus di-resolve lewat klien. */
  kind?: 'short';
  token?: string;
};

export type ParseResult =
  | { ok: true; link: FolderLink }
  | { ok: false; message: string };

export const FOLDER_URL_MESSAGES = {
  blank: 'Link folder Confluence wajib diisi',
  notHttps: 'Link Confluence harus diawali https://',
  unrecognized: 'Link folder Confluence tidak dikenali',
  credentialsInUrl: 'Link Confluence tidak boleh berisi username atau password',
  hostNotAllowed: 'Link Confluence harus di domain BRI (*.bri.co.id)',
} as const;

/**
 * Host cocok bila sama dengan sufiks tanpa titik di depan (bri.co.id),
 * atau berakhiran sufiks lengkap dengan titik (confluence.bri.co.id).
 */
export function isAllowedHost(host: string, suffixes: readonly string[]): boolean {
  const h = host.trim().toLowerCase();
  if (h === '') return false;
  return suffixes.some((raw) => {
    const suffix = raw.trim().toLowerCase();
    if (suffix === '') return false;
    if (suffix.startsWith('.')) {
      return h === suffix.slice(1) || h.endsWith(suffix);
    }
    return h === suffix;
  });
}

const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;

function fail(message: string): ParseResult {
  return { ok: false, message };
}

/** decodeURIComponent setelah '+' menjadi spasi; null bila escape rusak. */
function decodeTitle(segment: string): string | null {
  try {
    return decodeURIComponent(segment.replace(/\+/g, ' '));
  } catch {
    return null;
  }
}

export function parseConfluenceFolderUrl(
  url: string,
  allowedSuffixes: readonly string[] = CONFLUENCE_ALLOWED_HOST_SUFFIXES,
): ParseResult {
  const trimmed = typeof url === 'string' ? url.trim() : '';
  if (trimmed === '') return fail(FOLDER_URL_MESSAGES.blank);
  if (!/^https:\/\//i.test(trimmed)) return fail(FOLDER_URL_MESSAGES.notHttps);

  const rest = trimmed.slice('https://'.length);
  const authEnd = rest.search(/[/?#]/);
  const authority = authEnd === -1 ? rest : rest.slice(0, authEnd);
  const afterAuthority = authEnd === -1 ? '' : rest.slice(authEnd);

  if (authority.includes('@')) return fail(FOLDER_URL_MESSAGES.credentialsInUrl);

  // Host tanpa port, huruf kecil. IPv6 berbentuk [..] dengan port opsional setelah ']'.
  let host: string;
  if (authority.startsWith('[')) {
    const close = authority.indexOf(']');
    host = (close === -1 ? authority : authority.slice(0, close + 1)).toLowerCase();
  } else {
    host = authority.replace(/:\d*$/, '').toLowerCase();
  }

  const isIpLiteral = host.startsWith('[') || IPV4.test(host);
  if (isIpLiteral) {
    const exact = allowedSuffixes.some((s) => s.trim().toLowerCase() === host);
    if (!exact) return fail(FOLDER_URL_MESSAGES.hostNotAllowed);
  } else if (!isAllowedHost(host, allowedSuffixes)) {
    return fail(FOLDER_URL_MESSAGES.hostNotAllowed);
  }

  // Potong fragment lalu query dari path.
  const noFragment = afterAuthority.split('#')[0];
  const qIndex = noFragment.indexOf('?');
  const path = qIndex === -1 ? noFragment : noFragment.slice(0, qIndex);
  const query = qIndex === -1 ? '' : noFragment.slice(qIndex + 1);
  const origin = 'https://' + authority;

  const view = /^(.*)\/pages\/viewpage\.action$/.exec(path);
  if (view) {
    const m = /(?:^|&)pageId=(\d+)(?:&|$)/.exec(query);
    if (!m) return fail(FOLDER_URL_MESSAGES.unrecognized);
    return { ok: true, link: { baseUrl: origin + view[1], pageId: m[1] } };
  }

  const spaces = /^(.*)\/spaces\/([^/]+)\/pages\/(\d+)(?:\/([^/]*))?\/?$/.exec(path);
  if (spaces) {
    const link: FolderLink = { baseUrl: origin + spaces[1], pageId: spaces[3], spaceKey: spaces[2] };
    if (spaces[4]) {
      const title = decodeTitle(spaces[4]);
      if (title === null) return fail(FOLDER_URL_MESSAGES.unrecognized);
      link.titleHint = title;
    }
    return { ok: true, link };
  }

  const display = /^(.*)\/display\/([^/]+)\/([^/]+)\/?$/.exec(path);
  if (display) {
    const title = decodeTitle(display[3]);
    if (title === null) return fail(FOLDER_URL_MESSAGES.unrecognized);
    return {
      ok: true,
      link: { baseUrl: origin + display[1], spaceKey: display[2], titleHint: title },
    };
  }

  const short = /^(.*)\/x\/([A-Za-z0-9_-]{4,32})\/?$/.exec(path);
  if (short) return { ok: true, link: { kind: 'short', baseUrl: origin + short[1], token: short[2] } };
  return fail(FOLDER_URL_MESSAGES.unrecognized);
}
