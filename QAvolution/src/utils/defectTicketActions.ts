// Phase 10 Part 3 (revisi) task 22.4: logika murni aksi tabel tiket di Defect Tracker
// (Requirement 18.3, 19.6, 19.7, 19.8, 19.9). Tanpa React atau native.
import type { ConfluenceError } from '../services/confluence';
import { JIRA_CLIENT_MESSAGES } from '../services/jiraClient';
import type { IssueRow } from './defectIssueRow';

/** Parameter teks dialog konfirmasi hapus: key dan judul tiket (judul kosong menjadi '-'). */
export function deleteConfirmParams(issue: Pick<IssueRow, 'key' | 'summary'>): { key: string; title: string } {
  const title = typeof issue.summary === 'string' ? issue.summary.trim() : '';
  return { key: issue.key, title: title === '' ? '-' : title };
}

/** Penyebab galat hapus tiket menjadi kunci i18n. */
export function deleteErrorKey(error: ConfluenceError, message = ''): string {
  if (message === JIRA_CLIENT_MESSAGES.patMissing) return 'defect.table.delete.error.patMissing';
  if (error.kind === 'network' || error.kind === 'timeout') return 'defect.table.delete.error.network';
  if (error.kind === 'http') {
    if (error.status === 403) return 'defect.table.delete.error.forbidden';
    if (error.status === 401) return 'defect.table.delete.error.pat';
    if (error.status === 404) return 'defect.table.delete.error.notFound';
  }
  return 'defect.table.delete.error.generic';
}

/** Tombol aksi tabel nonaktif bila PAT belum ada (atau masih dibaca) atau hapus sedang berjalan. */
export function ticketActionsDisabled(patSaved: boolean | null, deleting: boolean): boolean {
  return patSaved !== true || deleting;
}
