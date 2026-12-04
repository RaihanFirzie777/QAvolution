// Pengambilan ekspor CSV Google Sheets untuk Impor_Link_Spreadsheet (Phase 8, Requirement 5).
// Tanpa kredensial: tidak ada cookie BRIAM, Authorization, atau PAT. Hanya header Accept.
// Tidak ada parsing CSV di sini; teks yang dikembalikan diproses oleh importCsvText.
import { buildExportUrl, type SpreadsheetLink } from '../utils/spreadsheetLink';

export const SPREADSHEET_FETCH_TIMEOUT_MS = 15_000;

export const SPREADSHEET_FETCH_MESSAGES = {
  unreachable: 'Spreadsheet tidak dapat diambil. Periksa koneksi internet.',
  accessDenied: "Spreadsheet tidak dapat diakses. Pastikan link dibagikan dengan akses 'Siapa saja yang memiliki link'.",
} as const;

export type SpreadsheetFetchResult = { ok: true; text: string } | { ok: false; message: string };

/** Bagian dari Response yang dibaca. Fetch global memenuhi tipe ini, dan tes bisa memakai objek palsu. */
export type FetchResponseLike = Pick<Response, 'ok' | 'status' | 'url' | 'headers' | 'text'>;
export type FetchLike = (url: string, init?: RequestInit) => Promise<FetchResponseLike>;

const LOGIN_HOST_MARKER = 'accounts.google.com';
const HTML_CONTENT_TYPE = 'text/html';
const HTML_BODY_START = /^(<!doctype\s+html|<html[\s>])/i;

class FetchTimeoutError extends Error {}

function isAccessDenied(response: FetchResponseLike): boolean {
  if (!response.ok) return true;
  if ((response.url ?? '').toLowerCase().includes(LOGIN_HOST_MARKER)) return true;
  const contentType = (response.headers?.get('content-type') ?? '').toLowerCase();
  return contentType.includes(HTML_CONTENT_TYPE);
}

/**
 * Mengambil ekspor CSV dari link Google Sheets tanpa kredensial.
 * Respons non-2xx, redirect ke halaman login, Content-Type HTML, atau isi berupa HTML
 * dianggap akses ditolak. Exception jaringan dan timeout dianggap tidak terjangkau.
 */
export async function fetchSpreadsheetCsv(
  link: SpreadsheetLink,
  fetchImpl?: FetchLike,
): Promise<SpreadsheetFetchResult> {
  const doFetch: FetchLike = fetchImpl ?? ((url, init) => fetch(url, init));
  const url = buildExportUrl(link);
  const controller = typeof AbortController === 'undefined' ? null : new AbortController();

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller?.abort();
      reject(new FetchTimeoutError('timeout'));
    }, SPREADSHEET_FETCH_TIMEOUT_MS);
  });

  try {
    const response = await Promise.race([
      doFetch(url, {
        method: 'GET',
        headers: { Accept: 'text/csv' },
        credentials: 'omit',
        redirect: 'follow',
        signal: controller?.signal,
      }),
      timeout,
    ]);
    if (isAccessDenied(response)) {
      return { ok: false, message: SPREADSHEET_FETCH_MESSAGES.accessDenied };
    }
    const text = await Promise.race([response.text(), timeout]);
    if (HTML_BODY_START.test(text.trimStart())) {
      return { ok: false, message: SPREADSHEET_FETCH_MESSAGES.accessDenied };
    }
    return { ok: true, text };
  } catch {
    return { ok: false, message: SPREADSHEET_FETCH_MESSAGES.unreachable };
  } finally {
    clearTimeout(timer);
  }
}
