// Phase 8: parser murni untuk link Google Sheets yang ditempel tester, dan pembentuk URL ekspor CSV.
// Tanpa React, tanpa import native, tanpa global `URL` (URL di React Native tidak lengkap),
// dan tanpa request jaringan.

export type SpreadsheetLink = { spreadsheetId: string; gid: string | null };

export type SpreadsheetLinkResult =
  | { ok: true; link: SpreadsheetLink }
  | { ok: false; message: string };

export const SPREADSHEET_LINK_HOST = 'docs.google.com';

export const SPREADSHEET_LINK_MESSAGES = {
  unrecognized: 'Link spreadsheet tidak dikenali',
  wrongHost: 'Link spreadsheet harus berasal dari docs.google.com',
} as const;

const SPREADSHEET_ID = /^\/spreadsheets\/d\/([A-Za-z0-9_-]+)(?:\/|$)/;
const GID_PARAM = /(?:^|&)gid=([^&]*)/;
const GID_VALUE = /^\d+$/;

function fail(message: string): SpreadsheetLinkResult {
  return { ok: false, message };
}

/**
 * Mengambil nilai gid mentah. Fragment (`#gid=`) dibaca lebih dulu, lalu query (`?gid=`).
 * Hanya satu nilai yang dipakai, sehingga `edit?gid=X#gid=X` tidak menghasilkan parameter ganda.
 * Null bila keduanya tidak memuat gid.
 */
function readGidRaw(query: string, fragment: string): string | null {
  const fromFragment = GID_PARAM.exec(fragment);
  if (fromFragment) return fromFragment[1];
  const fromQuery = GID_PARAM.exec(query);
  if (fromQuery) return fromQuery[1];
  return null;
}

export function parseSpreadsheetLink(raw: string): SpreadsheetLinkResult {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!/^https:\/\//i.test(trimmed)) return fail(SPREADSHEET_LINK_MESSAGES.unrecognized);

  const rest = trimmed.slice('https://'.length);
  const authEnd = rest.search(/[/?#]/);
  const authority = authEnd === -1 ? rest : rest.slice(0, authEnd);
  const afterAuthority = authEnd === -1 ? '' : rest.slice(authEnd);

  // Host diambil dari sesudah '@' terakhir (tanpa port), lalu dibandingkan persis.
  const hostPart = authority.slice(authority.lastIndexOf('@') + 1);
  const host = hostPart.replace(/:\d*$/, '').toLowerCase();
  if (host !== SPREADSHEET_LINK_HOST) return fail(SPREADSHEET_LINK_MESSAGES.wrongHost);

  if (authority.includes('@')) return fail(SPREADSHEET_LINK_MESSAGES.unrecognized);

  const hashIndex = afterAuthority.indexOf('#');
  const beforeHash = hashIndex === -1 ? afterAuthority : afterAuthority.slice(0, hashIndex);
  const fragment = hashIndex === -1 ? '' : afterAuthority.slice(hashIndex + 1);
  const qIndex = beforeHash.indexOf('?');
  const path = qIndex === -1 ? beforeHash : beforeHash.slice(0, qIndex);
  const query = qIndex === -1 ? '' : beforeHash.slice(qIndex + 1);

  const idMatch = SPREADSHEET_ID.exec(path);
  if (!idMatch) return fail(SPREADSHEET_LINK_MESSAGES.unrecognized);

  const gidRaw = readGidRaw(query, fragment);
  let gid: string | null = null;
  if (gidRaw !== null) {
    if (!GID_VALUE.test(gidRaw)) return fail(SPREADSHEET_LINK_MESSAGES.unrecognized);
    gid = gidRaw;
  }

  return { ok: true, link: { spreadsheetId: idMatch[1], gid } };
}

/** URL ekspor CSV Google Sheets. Tanpa gid, Google mengembalikan tab pertama. */
export function buildExportUrl(link: SpreadsheetLink): string {
  const base = `https://${SPREADSHEET_LINK_HOST}/spreadsheets/d/${link.spreadsheetId}/export?format=csv`;
  return link.gid === null ? base : `${base}&gid=${link.gid}`;
}
