// Phase 9 Requirement 92.2, 92.3: pemeriksaan link epic Jira sebelum project dibuat.
// Format dicek dengan parseJiraEpicLink. Tipe issue dibaca lewat getIssue memakai PAT tersimpan.
// Hanya penolakan (format salah, bukan Epic, issue tidak ada) yang memblokir simpan.
// PAT belum ada atau Jira tidak terjangkau hanya menghasilkan peringatan.

import { createJiraClient, JIRA_CLIENT_MESSAGES, type JiraLoadPat } from '../services/jiraClient';
import type { JiraFetchFn } from '../services/jira';
import { parseJiraEpicLink } from './jiraEpicLink';

/** Nama tipe issue epic di Jira. Sama dengan yang dibaca alur SC Page (store/scenarioJira.ts). */
export const EPIC_ISSUE_TYPE = 'Epic';

export const JIRA_EPIC_CHECK_MESSAGES = {
  notEpic: 'Link harus berupa Epic',
  patMissing: 'PAT Jira belum diisi. Isi PAT Jira di Profil, lalu simpan ulang project ini.',
} as const;

/** Hasil pemeriksaan. `key` hanya ada bila format link benar. */
export type JiraEpicLinkCheck =
  | { status: 'ok'; key: string }
  | { status: 'warning'; key: string; message: string }
  | { status: 'invalid'; message: string };

export type JiraEpicCheckDeps = {
  loadPat: JiraLoadPat;
  fetchFn: JiraFetchFn;
};

/** Fungsi tipe issue: hanya nama persis "Epic" yang diterima. */
export function isEpicIssueType(issueTypeName: string): boolean {
  return issueTypeName === EPIC_ISSUE_TYPE;
}

/**
 * Memeriksa link epic sebelum project disimpan.
 * - Format salah, tipe bukan Epic, atau issue tidak ditemukan (404): `invalid`, simpan ditolak.
 * - PAT belum tersimpan, atau Jira gagal dijangkau atau menolak PAT: `warning`, simpan tetap jalan.
 */
export async function checkJiraEpicLink(link: string, deps: JiraEpicCheckDeps): Promise<JiraEpicLinkCheck> {
  const parsed = parseJiraEpicLink(link);
  if (!parsed.ok) return { status: 'invalid', message: parsed.message };
  const key = parsed.key;

  let pat: string | null;
  try {
    pat = await deps.loadPat();
  } catch {
    pat = null;
  }
  if (pat === null || pat.trim() === '') {
    return { status: 'warning', key, message: JIRA_EPIC_CHECK_MESSAGES.patMissing };
  }

  const client = createJiraClient(async () => pat, deps.fetchFn);
  let issue;
  try {
    issue = await client.getIssue(key);
  } catch {
    return { status: 'warning', key, message: JIRA_CLIENT_MESSAGES.network };
  }

  if (!issue.ok) {
    if (issue.error.kind === 'http' && issue.error.status === 404) {
      return { status: 'invalid', message: issue.message };
    }
    return { status: 'warning', key, message: issue.message };
  }

  if (!isEpicIssueType(issue.value.issueTypeName)) {
    return { status: 'invalid', message: JIRA_EPIC_CHECK_MESSAGES.notEpic };
  }
  return { status: 'ok', key };
}

/** Fetch global untuk layar. Dibungkus agar sesuai tipe JiraFetchFn. */
export const browserJiraFetch: JiraFetchFn = (url, init) => fetch(url, init);
