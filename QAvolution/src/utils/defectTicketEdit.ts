// Phase 10 Part 3 task 22.3: aturan murni form Update tiket (Requirement 19.5, 19.6, 19.8, 21.5).
// Tanpa React, tanpa import native, tanpa jaringan. Tahan terhadap field null atau hilang.
import {
  DEFECT_DEMAND_DEFAULT,
  DEFECT_DEMAND_OPTIONS,
  DEFECT_SQUAD_DEFAULT,
  DEFECT_SQUADS,
  DEFECT_WORKING_MONTHS,
  type DefectDemand,
  type DefectWorkingMonth,
} from '../constants/defectJira';
import type { ConfluenceError } from '../services/confluence';
import type { JiraIssueDetail } from '../services/jiraClient';
import { SUMMARY_MAX } from './defectDraft';
import { currentWorkingMonth, isDirtyEdit, ticketFailureMessage, type TicketConfig, type TicketEditable } from './defectTicket';

/** Field yang nilai Jira-nya tidak dikenali form dan diganti bawaan. */
export type EditMismatch = 'squad' | 'demand' | 'workingMonths';

/** Kunci i18n pesan izin edit (HTTP 403 saat menyimpan). */
export const EDIT_FORBIDDEN_KEY = 'defect.edit.error.forbidden';

function text(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

/** Nilai custom field bila id tidak kosong dan nilainya teks tidak kosong; selain itu null. */
function customText(detail: JiraIssueDetail, id: string | null): string | null {
  if (id === null || typeof id !== 'string' || id.trim() === '') return null;
  const fields = detail.customFields;
  if (typeof fields !== 'object' || fields === null) return null;
  const v = fields[id];
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
}

function pick<T extends string>(options: readonly T[], value: string): T | null {
  const lower = value.toLowerCase();
  return options.find((o) => o.toLowerCase() === lower) ?? null;
}

/** Hasil pemetaan detail ke bentuk edit, beserta field yang nilainya tidak dikenali. */
export function analyzeDetail(
  detail: JiraIssueDetail,
  config: TicketConfig,
  today: Date = new Date(),
): { editable: TicketEditable; mismatches: EditMismatch[] } {
  const mismatches: EditMismatch[] = [];

  const squadRaw = customText(detail, config.squadFieldId);
  let squad: string = DEFECT_SQUAD_DEFAULT;
  if (squadRaw !== null) {
    const hit = pick(DEFECT_SQUADS, squadRaw);
    if (hit !== null) squad = hit;
    else mismatches.push('squad');
  }

  const demandRaw = customText(detail, config.demandFieldId);
  let demand: DefectDemand = DEFECT_DEMAND_DEFAULT;
  if (demandRaw !== null) {
    const hit = pick(DEFECT_DEMAND_OPTIONS, demandRaw);
    if (hit !== null) demand = hit;
    else mismatches.push('demand');
  }

  const monthsRaw = customText(detail, config.workingMonthsFieldId);
  let workingMonths: DefectWorkingMonth = currentWorkingMonth(today);
  if (monthsRaw !== null) {
    const hit = pick(DEFECT_WORKING_MONTHS, monthsRaw);
    if (hit !== null) workingMonths = hit;
    else mismatches.push('workingMonths');
  }

  const assignee = detail.assignee;
  const pn = assignee && typeof assignee.name === 'string' && assignee.name.trim() !== '' ? assignee.name : null;

  return {
    editable: {
      summary: text(detail.summary),
      description: text(detail.description),
      priority: text(detail.priority).trim(),
      squad,
      demand,
      workingMonths,
      assigneePn: pn,
    },
    mismatches,
  };
}

/** Detail Jira menjadi nilai awal form edit. Tidak pernah melempar. */
export function detailToEditable(detail: JiraIssueDetail, config: TicketConfig, today: Date = new Date()): TicketEditable {
  return analyzeDetail(detail, config, today).editable;
}

/** Nama tampilan assignee dari detail (nama lengkap, cadangan PN), null bila tidak ada. */
export function detailAssigneeName(detail: JiraIssueDetail): string | null {
  const a = detail.assignee;
  if (!a) return null;
  const name = text(a.displayName).trim() !== '' ? text(a.displayName) : text(a.name);
  return name.trim() !== '' ? name : null;
}

/**
 * Tombol "Simpan" aktif tepat bila ada perubahan, Summary (setelah trim, maksimal 255) dan Description
 * (setelah trim) tidak kosong, Assignee terisi, dan tidak sedang sibuk.
 */
export function canSaveEdit(
  original: TicketEditable,
  edited: TicketEditable,
  _config: TicketConfig,
  busy: boolean,
  opts: { newAttachmentCount?: number; fieldsSaved?: boolean } = {},
): boolean {
  if (busy) return false;
  const summary = edited.summary.trim();
  if (summary === '' || summary.length > SUMMARY_MAX) return false;
  if (edited.description.trim() === '') return false;
  // Assignee wajib (Req 28): kosong atau null tidak boleh disimpan.
  if ((edited.assigneePn?.trim() ?? '') === '') return false;
  // Req 39.3: aktif bila ada perubahan field ATAU minimal satu gambar baru. Field yang sudah tersimpan tidak dihitung.
  const newCount = opts.newAttachmentCount ?? 0;
  const fieldsDirty = opts.fieldsSaved === true ? false : isDirtyEdit(original, edited);
  return fieldsDirty || newCount > 0;
}

/**
 * Rencana satu kali tekan "Simpan" (Req 39.4, 39.6): `updateIssue` hanya bila field berubah dan belum tersimpan;
 * jumlah gambar yang diunggah adalah semua gambar baru yang tersisa.
 */
export function planSave(input: { fieldsDirty: boolean; newCount: number; fieldsSaved: boolean }): {
  callUpdate: boolean;
  uploadCount: number;
} {
  return {
    callUpdate: input.fieldsDirty && !input.fieldsSaved,
    uploadCount: Math.max(0, Math.floor(input.newCount)),
  };
}

/** Hasil satu penyimpanan (Req 39.5 sampai 39.7). `updateOk` benar juga bila `updateIssue` tidak dipanggil. */
export type SaveOutcome = 'closeSaved' | 'stayAttachFailed' | 'stayUpdateFailed';

export function saveOutcome(input: { updateOk: boolean; uploads: readonly { ok: boolean }[] }): SaveOutcome {
  if (!input.updateOk) return 'stayUpdateFailed';
  return input.uploads.some((u) => !u.ok) ? 'stayAttachFailed' : 'closeSaved';
}

/** Gambar baru yang masih harus dikirim: yang berhasil diunggah dikeluarkan, urutan dipertahankan (Req 39.6). */
export function remainingNewAttachments<T extends { uri: string }>(
  newAttachments: readonly T[],
  results: readonly { uri: string; ok: boolean }[],
): T[] {
  const done = new Set(results.filter((r) => r.ok).map((r) => r.uri));
  return newAttachments.filter((a) => !done.has(a.uri));
}

/** "Coba unggah lagi" tersedia bila ada lampiran yang gagal. */
export function canRetryUploads(failed: readonly unknown[]): boolean {
  return failed.length > 0;
}

/** Kunci i18n dan rincian untuk gagal menyimpan; 403 menjadi pesan izin edit. */
export function editFailureMessageKey(
  error: ConfluenceError,
  message = '',
): { messageKey: string; detail: string | null } {
  if (error.kind === 'http' && error.status === 403) return { messageKey: EDIT_FORBIDDEN_KEY, detail: null };
  return ticketFailureMessage(error, message);
}
