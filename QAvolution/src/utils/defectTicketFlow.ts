// Phase 10 Part 3 (revisi) task 17.2 dan 21.1: logika murni tambahan untuk DefectTicketModal
// (Requirement 17.9 sampai 17.16, 20.4, 20.5, 21.1). Task 35.3: form tunggal (isDirty, ticketCloseAction) dihapus. Tanpa React, tanpa import native, tanpa jaringan.
import type { TicketConfig } from './defectTicket';

/** Lampiran yang sudah punya nama berkas dan MIME final, siap dikirim ke Jira. */
export type ResolvedAttachment = { uri: string; name: string; mimeType: string };

/** Hasil unggah satu lampiran. `message` berisi penyebab (mis. 'HTTP 403: ...') bila gagal. */
export type UploadResult = { uri: string; name?: string; mimeType?: string; ok: boolean; message: string };

/** Lampiran yang gagal diunggah beserta penyebabnya. */
export type FailedAttachment = { uri: string; name?: string; mimeType?: string; message: string };

/** Hasil akhir satu pengiriman tiket yang berhasil. `key` adalah key tiket Jira. */
export type TicketOutcome = {
  key: string;
  attachmentTotal: number;
  attachmentFailed: number;
  failedAttachments: FailedAttachment[];
};

/** Jumlah lampiran gagal dari hasil unggah per gambar. */
export function countFailedUploads(results: readonly { ok: boolean }[]): number {
  return results.filter((r) => !r.ok).length;
}

function failedOf(uploads: readonly UploadResult[]): FailedAttachment[] {
  return uploads
    .filter((u) => !u.ok)
    .map((u) => ({
      uri: u.uri,
      ...(u.name !== undefined ? { name: u.name } : {}),
      ...(u.mimeType !== undefined ? { mimeType: u.mimeType } : {}),
      message: u.message,
    }));
}

/** Hasil akhir: tiket tetap berhasil walau lampiran gagal (Req 17.11). */
export function buildOutcome(key: string, uploads: readonly UploadResult[]): TicketOutcome {
  const failedAttachments = failedOf(uploads);
  return {
    key,
    attachmentTotal: uploads.length,
    attachmentFailed: failedAttachments.length,
    failedAttachments,
  };
}

/** Catatan lampiran gagal, null bila semua lampiran berhasil atau tidak ada. */
export function attachmentFailureCount(outcome: TicketOutcome): number | null {
  return outcome.attachmentFailed > 0 ? outcome.attachmentFailed : null;
}

/** Hanya lampiran yang gagal yang dikirim ulang (Req 20.5); yang berhasil tidak disentuh. */
export function retryTargets(failed: readonly FailedAttachment[]): ResolvedAttachment[] {
  return failed.map((f) => ({ uri: f.uri, name: f.name ?? '', mimeType: f.mimeType ?? '' }));
}

/** Hasil setelah "Coba unggah lagi": daftar gagal dan penyebabnya diganti hasil percobaan terbaru. */
export function applyRetryResults(outcome: TicketOutcome, results: readonly UploadResult[]): TicketOutcome {
  const retried = new Set(results.map((r) => r.uri));
  const stillFailed = [
    ...outcome.failedAttachments.filter((f) => !retried.has(f.uri)),
    ...failedOf(results),
  ];
  return { ...outcome, attachmentFailed: stillFailed.length, failedAttachments: stillFailed };
}

export const MAX_REASON_LINES = 3;
const MAX_REASON_LENGTH = 140;

/** Menghapus token Bearer/Basic dan merapikan spasi; memotong teks panjang. Tidak pernah memuat PAT. */
export function sanitizeReason(message: string): string {
  const clean = message
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > MAX_REASON_LENGTH ? `${clean.slice(0, MAX_REASON_LENGTH - 1)}…` : clean;
}

/** Penyebab ringkas yang unik (urutan kemunculan), tanpa yang kosong, maksimal `max` baris. */
export function uniqueReasons(failed: readonly FailedAttachment[], max = MAX_REASON_LINES): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const f of failed) {
    const reason = sanitizeReason(f.message);
    if (reason === '' || seen.has(reason)) continue;
    seen.add(reason);
    out.push(reason);
    if (out.length >= max) break;
  }
  return out;
}

/** Pengirim satu lampiran; hasil gagal membawa `message`. Tidak boleh bergantung pada jaringan nyata di tes. */
export type AttachmentSender = (file: {
  uri: string;
  fileName: string;
  mimeType: string;
}) => Promise<{ ok: boolean; message?: string }>;

/** Mengirim lampiran satu per satu; kegagalan (atau lemparan) satu lampiran tidak menghentikan yang lain. */
export async function sendAttachments(
  send: AttachmentSender,
  items: readonly ResolvedAttachment[],
): Promise<UploadResult[]> {
  const results: UploadResult[] = [];
  for (const item of items) {
    const base = { uri: item.uri, name: item.name, mimeType: item.mimeType };
    try {
      const res = await send({ uri: item.uri, fileName: item.name, mimeType: item.mimeType });
      results.push({ ...base, ok: res.ok, message: res.ok ? '' : (res.message ?? '') });
    } catch {
      results.push({ ...base, ok: false, message: '' });
    }
  }
  return results;
}

/** Catatan "Field tidak ditemukan di Jira" di bawah dropdown Demand dan Working Months (Req 21). */
export function missingFieldNotes(config: TicketConfig | null): { demand: boolean; workingMonths: boolean } {
  if (config === null) return { demand: false, workingMonths: false };
  return { demand: config.demandFieldId === null, workingMonths: config.workingMonthsFieldId === null };
}

/**
 * Teks catatan di bawah dropdown field Jira: kosong bila field ditemukan; bila tidak ditemukan,
 * `notFound` ditambah ` {nearLabel}` (mis. "Nama terdekat: A, B") bila ada nama terdekat (Req 27.3).
 * `labels` memberi teks terjemahan; nama terdekat dibatasi 3 dan digabung dengan koma.
 */
export function fieldNoteText(
  missing: boolean,
  nearNames: readonly string[] | undefined,
  labels: { notFound: string; nearNames: (names: string) => string },
): string | null {
  if (!missing) return null;
  const names = (nearNames ?? []).map((n) => n.trim()).filter((n) => n !== '').slice(0, 3);
  return names.length === 0 ? labels.notFound : `${labels.notFound} ${labels.nearNames(names.join(', '))}`;
}

/**
 * Back (AppBar, sistem, onRequestClose) di modal tiket (Req 31): 'ignore' saat sibuk, 'confirmFinish' di
 * halaman hasil, 'closeForm' di halaman draft (keputusan Cancel lewat cancelAction di defectDraftFlow).
 */
export type ResultBackAction = 'ignore' | 'confirmFinish' | 'closeForm';

export function resultBackAction(state: { hasResult: boolean; busy: boolean }): ResultBackAction {
  if (state.busy) return 'ignore';
  return state.hasResult ? 'confirmFinish' : 'closeForm';
}
