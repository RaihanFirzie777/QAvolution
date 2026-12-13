// Phase 9: parser murni untuk link epic Jira yang ditempel tester, bentuk
// https://jira.bri.co.id/browse/<KEY> (Requirement 92.1, 92.2).
// Tanpa React, tanpa import native, tanpa global `URL` (URL di React Native tidak lengkap),
// dan tanpa request jaringan.

export const JIRA_EPIC_HOST = 'jira.bri.co.id';
export const JIRA_EPIC_KEY_PATTERN = /^[A-Z][A-Z0-9_]*-\d+$/;

export type JiraEpicLinkResult =
  | { ok: true; key: string }
  | { ok: false; message: string };

export const JIRA_EPIC_LINK_MESSAGES = {
  blank: 'Link epic Jira wajib diisi',
  notHttps: 'Link Jira harus diawali https://',
  credentialsInUrl: 'Link Jira tidak boleh berisi username atau password',
  hostNotAllowed: 'Link Jira harus di host jira.bri.co.id tanpa port',
  notBrowse: 'Link Jira harus berbentuk https://jira.bri.co.id/browse/<KEY>',
  keyInvalid: 'Kunci Jira tidak valid, contoh SQABRIMO26-8976',
} as const;

/**
 * Mengambil kunci epic dari link `https://jira.bri.co.id/browse/<KEY>`.
 * Spasi di sekitar link diabaikan. Query dan fragment setelah KEY diabaikan.
 */
export function parseJiraEpicLink(url: string): JiraEpicLinkResult {
  const trimmed = typeof url === 'string' ? url.trim() : '';
  if (trimmed === '') return { ok: false, message: JIRA_EPIC_LINK_MESSAGES.blank };
  if (!/^https:\/\//i.test(trimmed)) return { ok: false, message: JIRA_EPIC_LINK_MESSAGES.notHttps };

  const rest = trimmed.slice('https://'.length);
  const authEnd = rest.search(/[/?#]/);
  const authority = authEnd === -1 ? rest : rest.slice(0, authEnd);
  const afterAuthority = authEnd === -1 ? '' : rest.slice(authEnd);

  if (authority.includes('@')) return { ok: false, message: JIRA_EPIC_LINK_MESSAGES.credentialsInUrl };
  // Host harus persis jira.bri.co.id: tanpa port, tanpa subdomain tambahan, tanpa huruf besar yang berbeda.
  if (authority.toLowerCase() !== JIRA_EPIC_HOST) {
    return { ok: false, message: JIRA_EPIC_LINK_MESSAGES.hostNotAllowed };
  }

  const path = afterAuthority.split('#')[0].split('?')[0];
  const browse = /^\/browse\/([^/]*)$/.exec(path);
  if (!browse) return { ok: false, message: JIRA_EPIC_LINK_MESSAGES.notBrowse };

  const key = browse[1];
  if (!JIRA_EPIC_KEY_PATTERN.test(key)) return { ok: false, message: JIRA_EPIC_LINK_MESSAGES.keyInvalid };
  return { ok: true, key };
}
