// Phase 10 Part 3 (revisi) task 11.3: logika murni langkah Kirim (components/defect/DefectSendStep.tsx).
// Requirement 6.1 sampai 6.8. Tanpa React, tanpa import native, tanpa jaringan.
import type { ConfluenceError } from '../services/confluence';
import { SEVERITIES, type DefectDraft, type Severity } from './defectDraft';
import { defectErrorFor, type DefectErrorKey } from './defectForm';
import { groupStatus, hasJiraKey, type DefectGroup } from './defectGroup';
import { isDownloadableUrl } from './defectImportFlow';

/** Bagian Defect_Jira_Config yang wajib ada sebelum tiket dikirim (Requirement 6.8). */
export type DefectSendConfig = {
  issueTypeName: string;
  priorityMap: Readonly<Record<Severity, string>>;
};

/** True bila `issueTypeName` dan Priority untuk setiap Severity terisi. */
export function isSendConfigComplete(config: DefectSendConfig): boolean {
  if (config.issueTypeName.trim() === '') return false;
  return SEVERITIES.every((s) => typeof config.priorityMap[s] === 'string' && config.priorityMap[s].trim() !== '');
}

/** Alasan "Buat semua tiket" nonaktif. `config` didahulukan karena pesannya selalu ditampilkan. */
export type SendBlock = 'config' | 'empty' | 'busy';

export type SendReadiness = { canSend: true; block: null } | { canSend: false; block: SendBlock };

export function sendReadiness(input: { pendingCount: number; busy: boolean; config: DefectSendConfig }): SendReadiness {
  if (!isSendConfigComplete(input.config)) return { canSend: false, block: 'config' };
  if (input.pendingCount <= 0) return { canSend: false, block: 'empty' };
  if (input.busy) return { canSend: false, block: 'busy' };
  return { canSend: true, block: null };
}

/** Nilai progres "n dari total" yang sudah dibatasi: 1 <= n <= total, total >= 1. */
export function progressVars(n: number, total: number): { n: number; total: number } {
  const t = Math.max(1, Math.trunc(total) || 1);
  const v = Math.min(t, Math.max(1, Math.trunc(n) || 1));
  return { n: v, total: t };
}

/** Persen bilah progres, 0 sampai 100. */
export function progressPercent(n: number, total: number): number {
  const v = progressVars(n, total);
  return (v.n / v.total) * 100;
}

/**
 * Lampiran yang dikirim untuk satu defect (Requirement 6.5). Berkas lokal dari galeri didahulukan karena
 * dipilih user di Review; selain itu URL Screen Capture dari sheet. URL yang bukan http(s) menjadi `invalid`
 * (catatan lampiran gagal, tiket tetap dibuat).
 */
export type AttachmentPlan =
  | { kind: 'local'; uri: string }
  | { kind: 'url'; url: string }
  | { kind: 'invalid' }
  | { kind: 'none' };

export function attachmentPlan(draft: Pick<DefectDraft, 'screenshotUri' | 'screenshotUrl'>): AttachmentPlan {
  const local = typeof draft.screenshotUri === 'string' ? draft.screenshotUri.trim() : '';
  if (local !== '') return { kind: 'local', uri: local };
  const url = typeof draft.screenshotUrl === 'string' ? draft.screenshotUrl.trim() : '';
  if (url === '') return { kind: 'none' };
  return isDownloadableUrl(url) ? { kind: 'url', url } : { kind: 'invalid' };
}

/** Galat yang menghentikan pengiriman (Requirement 6.3). */
export type SendFailure = {
  /** Defect ID yang gagal; null bila galat tidak terkait satu defect (mis. pengecualian tak terduga). */
  defectId: string | null;
  /** Jumlah tiket yang berhasil dibuat pada putaran ini sebelum galat. */
  done: number;
  messageKey: DefectErrorKey;
  /** Pesan klien (tanpa PAT) bila penyebab tidak dikenali. */
  detail: string | null;
};

export function sendFailure(defectId: string | null, done: number, error: ConfluenceError, message: string): SendFailure {
  return { defectId, done: Math.max(0, done), ...defectErrorFor(error, message) };
}

/** Galat tak terduga (exception) saat mengirim. */
export function unexpectedSendFailure(defectId: string | null, done: number): SendFailure {
  return { defectId, done: Math.max(0, done), messageKey: 'defect.error.generic', detail: null };
}

export type SendSummaryItem = { defectId: string; key: string; attachmentFailed: boolean };

export type SendSummary = {
  items: SendSummaryItem[];
  created: number;
  attachmentFailed: number;
  /** Semua defect ber-key (status kelompok Terkirim, Requirement 6.7). */
  allCreated: boolean;
};

/** Ringkasan akhir: defect ber-key dengan urutan kelompok, beserta tanda lampiran gagal. */
export function sendSummary(group: Pick<DefectGroup, 'defects'>): SendSummary {
  const items = group.defects.filter(hasJiraKey).map((d) => ({
    defectId: d.defectId,
    key: (d.jiraKey as string).trim(),
    attachmentFailed: typeof d.attachmentNote === 'string' && d.attachmentNote.trim() !== '',
  }));
  return {
    items,
    created: items.length,
    attachmentFailed: items.filter((i) => i.attachmentFailed).length,
    allCreated: groupStatus(group) === 'sent',
  };
}
