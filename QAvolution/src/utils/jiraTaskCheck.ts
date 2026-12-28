// Phase 12 (task 51.3, Requirement 48 sampai 50): pemeriksa Jira Task bersama.
// Dipakai Modal_Tiket (DefectTicketModal.checkTask), New Project, Generate Project, dan Detail Project.
// Urutan sama dengan checkTask modal: format key, PAT, lalu getIssue + decideSitLookup.
// Format salah dan PAT kosong berhenti tanpa request. Galat lempar menjadi defect.error.generic.

import { createJiraClient, type JiraClient, type JiraLoadPat } from '../services/jiraClient';
import type { JiraFetchFn } from '../services/jira';
import { decideSitLookup, type SitLookupErrorKey } from './defectWizard';
import { jiraCredentials } from './jiraCredentials';
import { browserJiraFetch } from './jiraEpicCheck';
import { parseJiraIssueKey } from './jiraIssueLink';

export type JiraTaskCheckErrorKey = SitLookupErrorKey | 'defect.pat.missing';

export type JiraTaskCheck = { ok: true; key: string; title: string } | { ok: false; errorKey: JiraTaskCheckErrorKey };

export type JiraTaskCheckDeps = {
  loadPat: JiraLoadPat;
  client: () => Pick<JiraClient, 'getIssue'>;
};

/** Memverifikasi Jira Task: key valid, PAT tersimpan, issue ada dan bukan sub-task. */
export async function checkJiraTask(input: string, deps: JiraTaskCheckDeps): Promise<JiraTaskCheck> {
  const key = parseJiraIssueKey(input);
  if (key === null) return { ok: false, errorKey: 'defect.sit.invalid' };
  try {
    const pat = await deps.loadPat();
    if (pat === null || pat.trim() === '') return { ok: false, errorKey: 'defect.pat.missing' };
    const result = await deps.client().getIssue(key);
    const decision = decideSitLookup(result, key);
    if (decision.ok) return { ok: true, key: decision.key, title: decision.title };
    return { ok: false, errorKey: decision.errorKey };
  } catch {
    return { ok: false, errorKey: 'defect.error.generic' };
  }
}

/** Dependensi produksi: PAT tersimpan milik `pn` dan klien Jira dengan fetch global (atau `fetchFn` untuk tes). */
export function jiraTaskCheckDeps(pn: string, fetchFn?: JiraFetchFn): JiraTaskCheckDeps {
  const loadPat: JiraLoadPat = () => jiraCredentials.load(pn);
  return {
    loadPat,
    client: () => createJiraClient(loadPat, fetchFn ?? browserJiraFetch),
  };
}
