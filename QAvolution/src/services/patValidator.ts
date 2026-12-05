// Validasi PAT Confluence sebelum disimpan dan dikunci (Phase 5, Requirement 9).
// Urutannya: cek ke Confluence dulu, baru tulis ke SecureStore, lalu tandai terkunci.
// PAT yang ditolak tidak pernah ditulis, dan PAT lama tidak disentuh.
// Pesan hasil hanya berisi teks konstan dan nama tampilan; tidak pernah berisi token.
import type { ConfluenceClient, ConfluenceError } from './confluence';
import type { ConfluenceCredentials } from '../utils/confluenceCredentials';
import { patMetaKey } from '../utils/patLock';
import { isAllowedHost, parseConfluenceFolderUrl, FOLDER_URL_MESSAGES } from '../utils/confluenceFolderUrl';
import { CONFLUENCE_ALLOWED_HOST_SUFFIXES, CONFLUENCE_CONNECTION_TEST_URL } from '../constants/config';

export type PatValidationResult =
  | { ok: true; displayName: string | null; message: string }
  | { ok: false; message: string };

export type ConnectionBaseResult = { ok: true; baseUrl: string } | { ok: false; message: string };

export interface PatValidatorDeps {
  client: ConfluenceClient;
  credentials: ConfluenceCredentials;
  now: () => number;
}

// Teks sama dengan CREDENTIAL_MESSAGES di confluenceCredentials.ts. Disalin di sini
// agar modul ini tidak mengimpor SecureStore saat runtime (cukup impor tipe).
export const PAT_VALIDATOR_MESSAGES = {
  tokenBlank: 'Token Confluence wajib diisi',
  pnInvalid: 'Personal Number tidak valid untuk penyimpanan token',
  rejected: 'PAT tidak valid atau ditolak Confluence',
  unreachable: 'Tidak dapat menghubungi Confluence. Periksa koneksi/VPN Anda.',
  hostNotAllowed: 'Link Confluence harus di domain BRI (*.bri.co.id)',
  connectedNamed: (name: string) => `Terhubung sebagai ${name}`,
  connectedAnonymous: 'Terhubung ke Confluence',
} as const;

function messageForError(error: ConfluenceError, fallback: string): string {
  switch (error.kind) {
    case 'network':
    case 'timeout':
      return PAT_VALIDATOR_MESSAGES.unreachable;
    case 'host_not_allowed':
      return PAT_VALIDATOR_MESSAGES.hostNotAllowed;
    case 'sso_rejected':
    case 'bad_response':
      return PAT_VALIDATOR_MESSAGES.rejected;
    case 'http':
      if (error.status === 401 || error.status === 403) return PAT_VALIDATOR_MESSAGES.rejected;
      return fallback;
  }
}

const SCHEME_AUTHORITY = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)/i;
const ROOT_HTTPS_URL = /^https:\/\/[^/?#\s]+\/?$/i;

/** Host dari bagian authority tanpa port. IPv6 berbentuk [..]. */
function hostOfAuthority(authority: string): string {
  const raw = authority.startsWith('[')
    ? authority.slice(0, authority.indexOf(']') + 1)
    : authority.replace(/:\d*$/, '');
  return raw.toLowerCase();
}

/**
 * Menentukan base URL untuk tes koneksi dan validasi PAT (Phase 9, Requirement 18).
 * - Link kosong: CONFLUENCE_CONNECTION_TEST_URL.
 * - Link folder yang lolos parseConfluenceFolderUrl: base URL dari link itu.
 * - URL root https://<host>/ yang hostnya lolos allowlist: dipakai apa adanya.
 * - Host di luar allowlist, atau memuat username/password: ditolak.
 * - Format lain yang tidak dikenali: CONFLUENCE_CONNECTION_TEST_URL.
 */
export function resolveConnectionBaseUrl(
  link: string,
  suffixes: readonly string[] = CONFLUENCE_ALLOWED_HOST_SUFFIXES,
): ConnectionBaseResult {
  const trimmed = typeof link === 'string' ? link.trim() : '';
  if (trimmed === '') return { ok: true, baseUrl: CONFLUENCE_CONNECTION_TEST_URL };

  const parsed = parseConfluenceFolderUrl(trimmed, suffixes);
  if (parsed.ok) return { ok: true, baseUrl: parsed.link.baseUrl };
  if (parsed.message === FOLDER_URL_MESSAGES.hostNotAllowed) {
    return { ok: false, message: PAT_VALIDATOR_MESSAGES.hostNotAllowed };
  }
  if (parsed.message === FOLDER_URL_MESSAGES.credentialsInUrl) {
    return { ok: false, message: FOLDER_URL_MESSAGES.credentialsInUrl };
  }

  const scheme = SCHEME_AUTHORITY.exec(trimmed);
  if (scheme === null) return { ok: true, baseUrl: CONFLUENCE_CONNECTION_TEST_URL };
  if (!isAllowedHost(hostOfAuthority(scheme[1]), suffixes)) {
    return { ok: false, message: PAT_VALIDATOR_MESSAGES.hostNotAllowed };
  }
  if (ROOT_HTTPS_URL.test(trimmed)) {
    return { ok: true, baseUrl: `https://${scheme[1]}` };
  }
  return { ok: true, baseUrl: CONFLUENCE_CONNECTION_TEST_URL };
}

/**
 * Memeriksa PAT lewat GET /rest/api/user/current (Bearer, tanpa cookie). Base URL
 * memakai `baseUrl` bila diisi (hasil resolveConnectionBaseUrl), lalu jatuh ke
 * CONFLUENCE_CONNECTION_TEST_URL. Hanya jika valid, PAT disimpan lalu ditandai
 * terkunci. Pada kondisi gagal, tidak ada penulisan sama sekali.
 */
export async function validateAndStorePat(
  deps: PatValidatorDeps,
  personalNumber: string,
  token: string,
  baseUrl?: string,
): Promise<PatValidationResult> {
  const trimmed = typeof token === 'string' ? token.trim() : '';
  if (trimmed === '') return { ok: false, message: PAT_VALIDATOR_MESSAGES.tokenBlank };
  if (patMetaKey(personalNumber) === null) {
    return { ok: false, message: PAT_VALIDATOR_MESSAGES.pnInvalid };
  }

  const url = baseUrl && baseUrl.trim() !== '' ? baseUrl : CONFLUENCE_CONNECTION_TEST_URL;
  const checked = await deps.client.testConnection(url, { kind: 'pat', token: trimmed });
  if (!checked.ok) {
    return { ok: false, message: messageForError(checked.error, checked.message) };
  }

  const saved = await deps.credentials.save(personalNumber, { token: trimmed });
  if (!saved.ok) return { ok: false, message: saved.message };

  await deps.credentials.markLocked(personalNumber, deps.now());

  const displayName = checked.value.displayName;
  return {
    ok: true,
    displayName,
    message: displayName
      ? PAT_VALIDATOR_MESSAGES.connectedNamed(displayName)
      : PAT_VALIDATOR_MESSAGES.connectedAnonymous,
  };
}
