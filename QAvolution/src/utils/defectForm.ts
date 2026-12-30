// Phase 10 Part 3: aturan murni bersama untuk pembuatan tiket defect (dipakai utils/defectTicket dan
// modal tiket di components/defect). Pemetaan galat Jira ke kunci i18n dan nama/MIME lampiran.
// Requirement 3.6, 3.7, 6.5. Tanpa React, tanpa import native, tanpa jaringan.
import type { ConfluenceError } from '../services/confluence';
import { JIRA_CLIENT_MESSAGES } from '../services/jiraClient';

export type DefectErrorKey =
  | 'defect.pat.missing'
  | 'defect.config.missing'
  | 'defect.error.network'
  | 'defect.error.pat'
  | 'defect.error.assignee'
  | 'defect.error.parent'
  | 'defect.error.requiredField'
  | 'defect.ticket.error.priority'
  | 'defect.error.generic';

/**
 * Kunci i18n untuk kegagalan pembuatan tiket (Requirement 3.6, 3.7). `detail` berisi pesan klien
 * (tanpa PAT) bila penyebabnya tidak dikenali, agar tetap ditampilkan.
 */
export function defectErrorFor(error: ConfluenceError, message: string): { messageKey: DefectErrorKey; detail: string | null } {
  if (message === JIRA_CLIENT_MESSAGES.patMissing) return { messageKey: 'defect.pat.missing', detail: null };
  if (message === JIRA_CLIENT_MESSAGES.defectConfigMissing) return { messageKey: 'defect.config.missing', detail: null };
  if (error.kind === 'network' || error.kind === 'timeout') return { messageKey: 'defect.error.network', detail: null };
  if (message.includes(JIRA_CLIENT_MESSAGES.assigneeNotFound)) return { messageKey: 'defect.error.assignee', detail: null };
  if (message.includes(JIRA_CLIENT_MESSAGES.parentNotSubTask)) return { messageKey: 'defect.error.parent', detail: null };
  if (message.includes(JIRA_CLIENT_MESSAGES.priorityInvalid)) {
    return { messageKey: 'defect.ticket.error.priority', detail: null };
  }
  if (message.includes(JIRA_CLIENT_MESSAGES.requiredFieldMissing)) {
    return { messageKey: 'defect.error.requiredField', detail: null };
  }
  if (error.kind === 'http' && (error.status === 401 || error.status === 403)) {
    return { messageKey: 'defect.error.pat', detail: null };
  }
  return { messageKey: 'defect.error.generic', detail: message.trim() === '' ? null : message };
}

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  bmp: 'image/bmp',
};

/** Nama berkas dan MIME lampiran dari jalur gambar. Ekstensi tidak dikenal menjadi JPEG. */
export function screenshotAttachmentMeta(uri: string, defectId: string): { fileName: string; mimeType: string } {
  const path = uri.split(/[?#]/)[0] ?? '';
  const m = /\.([A-Za-z0-9]+)$/.exec(path);
  const ext = m ? m[1].toLowerCase() : '';
  const known = MIME_BY_EXT[ext] !== undefined;
  const base = defectId.replace(/[^A-Za-z0-9_-]/g, '_') || 'defect';
  return {
    fileName: `${base}-screenshot.${known ? ext : 'jpg'}`,
    mimeType: known ? MIME_BY_EXT[ext] : 'image/jpeg',
  };
}
