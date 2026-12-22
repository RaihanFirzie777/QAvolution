// Phase 10 (task 35.3, Requirement 36, 37): aturan murni halaman draft pada DefectTicketModal.
// Tanpa React, tanpa import native, tanpa jaringan. Fungsi tidak mengubah masukan.
import { afterBatch, type TicketDraftItem } from './ticketDraft';

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** Hasil pemrosesan satu draft dalam satu putaran pembuatan. */
export type DraftRunResult = { id: string; ok: boolean; key?: string; attachmentFailed?: boolean };

/** Teks progres "Membuat tiket n dari total"; n dijepit ke 1..total (total minimal 1). */
export function batchProgressText(n: number, total: number, t: Translate): string {
  const safeTotal = Math.max(1, Math.trunc(Number.isFinite(total) ? total : 1));
  const raw = Math.trunc(Number.isFinite(n) ? n : 1);
  return t('defect.draft.progress', { n: Math.min(Math.max(1, raw), safeTotal), total: safeTotal });
}

/** Draft sisa setelah satu putaran: hanya yang `ok` keluar, urutan sisa terjaga. */
export function nextDraftsAfterRun(
  drafts: readonly TicketDraftItem[],
  results: readonly DraftRunResult[],
): TicketDraftItem[] {
  return afterBatch(
    drafts,
    results.filter((r) => r.ok).map((r) => r.id),
  );
}

export type DraftCancelAction = 'ignore' | 'confirm';

/** Cancel, back AppBar, back sistem, swipe di halaman draft: diabaikan saat sibuk, selain itu selalu konfirmasi. */
export function cancelAction(state: { busy: boolean }): DraftCancelAction {
  return state.busy ? 'ignore' : 'confirm';
}

/** Tombol "Add Defect Ticket" aktif bila Jira Task terverifikasi dan tidak sibuk. */
export function canAddDraft(state: { taskVerified: boolean; busy: boolean }): boolean {
  return state.taskVerified && !state.busy;
}

/** Field Jira Task Link terkunci (hanya-baca) setelah terverifikasi dan ada draft atau tiket sesi (Req 36.8). */
export function taskLocked(state: { draftCount: number; createdCount: number; taskVerified: boolean }): boolean {
  return state.taskVerified && (state.draftCount > 0 || state.createdCount > 0);
}

/** Jumlah pada notifikasi hijau halaman hasil: bilangan bulat tidak negatif. */
export function createdToastCount(n: number): number {
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
}
