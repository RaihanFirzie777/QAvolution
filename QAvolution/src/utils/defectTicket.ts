// Phase 10 Part 3 (revisi): aturan murni form satu tiket (Buat Tiket Temuan, Requirement 17).
// Konfigurasi dibaca lewat parameter agar bisa diuji. Tanpa React, tanpa import native, tanpa jaringan.
import type { ConfluenceError } from '../services/confluence';
import type { JiraCreateDefectInput } from '../services/jiraClient';
import {
  DEFECT_DEMAND_DEFAULT,
  DEFECT_DEMAND_FIELD_ID,
  DEFECT_EXTRA_FIELDS,
  DEFECT_ISSUE_TYPE_NAME,
  DEFECT_SQUAD_DEFAULT,
  DEFECT_SQUAD_FIELD_ID,
  DEFECT_WORKING_MONTHS,
  DEFECT_WORKING_MONTHS_FIELD_ID,
  type DefectDemand,
  type DefectSquad,
  type DefectWorkingMonth,
} from '../constants/defectJira';
import { defaultPriorityName, priorityChoices } from './defectChoices';
import { SUMMARY_MAX } from './defectDraft';
import { defectErrorFor, type DefectErrorKey } from './defectForm';

export type TicketAttachment = { uri: string; name?: string; mimeType?: string };

export type TicketForm = {
  /** Teks yang diketik user di kolom Task SIT. */
  sitInput: string;
  /** Key Task SIT yang sudah diverifikasi lewat Jira, null bila belum. */
  sitKey: string | null;
  sitTitle: string;
  summary: string;
  /** Nama Priority Jira apa adanya. */
  priority: string;
  squad: DefectSquad;
  /** Demand Metodologi Pengembangan; 'None' berarti tidak dikirim. */
  demand: DefectDemand;
  workingMonths: DefectWorkingMonth;
  assigneePn: string | null;
  assigneeName: string | null;
  attachments: TicketAttachment[];
  description: string;
};

export type TicketConfig = {
  issueTypeName: string;
  squadFieldId: string;
  /** ID field Demand, null bila tidak ditemukan (field dilewati). */
  demandFieldId: string | null;
  /** ID field Working Months, null bila tidak ditemukan (field dilewati). */
  workingMonthsFieldId: string | null;
  /** Nama field mirip Demand (maks 3) bila Demand tidak ditemukan; untuk pesan galat. */
  demandNearNames?: string[];
  /** Nama Priority dari Jira (cadangan: Highest, Critical, Medium, Low). */
  priorityNames: string[];
  extraFields: Record<string, unknown>;
};

export type TicketInvalidReason = 'sit' | 'summary' | 'description' | 'assignee';
export type TicketBlockReason = 'config' | TicketInvalidReason;

export const MAX_ATTACHMENTS = 5;
export const SEARCH_DEBOUNCE_MS = 400;
export const SEARCH_MIN_CHARS = 3;

export function defaultTicketConfig(): TicketConfig {
  return {
    issueTypeName: DEFECT_ISSUE_TYPE_NAME,
    squadFieldId: DEFECT_SQUAD_FIELD_ID,
    demandFieldId: DEFECT_DEMAND_FIELD_ID.trim() || null,
    workingMonthsFieldId: DEFECT_WORKING_MONTHS_FIELD_ID.trim() || null,
    demandNearNames: [],
    priorityNames: priorityChoices(null),
    extraFields: DEFECT_EXTRA_FIELDS,
  };
}

/** Working Months bulan berjalan (indeks bulan lokal). */
export function currentWorkingMonth(date: Date): DefectWorkingMonth {
  return DEFECT_WORKING_MONTHS[date.getMonth()];
}

export function emptyTicketForm(today: Date = new Date(), defaultPriority?: string): TicketForm {
  return {
    sitInput: '',
    sitKey: null,
    sitTitle: '',
    summary: '',
    priority: defaultPriority ?? defaultPriorityName(priorityChoices(null)),
    squad: DEFECT_SQUAD_DEFAULT,
    demand: DEFECT_DEMAND_DEFAULT,
    workingMonths: currentWorkingMonth(today),
    assigneePn: null,
    assigneeName: null,
    attachments: [],
    description: '',
  };
}

/** Konfigurasi lengkap: tipe issue dan ID field Squad terisi. */
export function isTicketConfigComplete(config: TicketConfig): boolean {
  return config.issueTypeName.trim() !== '' && config.squadFieldId.trim() !== '';
}

export type TicketConfigState = 'idle' | 'loading' | 'ready' | 'error';

/**
 * Keadaan penemuan config untuk modal: error bila gagal, loading bila sedang memuat, ready bila config
 * hasil penemuan lengkap, selain itu idle.
 */
export function ticketConfigState(input: {
  loading: boolean;
  failed: boolean;
  config: TicketConfig | null;
}): TicketConfigState {
  if (input.loading) return 'loading';
  if (input.failed) return 'error';
  if (input.config !== null && isTicketConfigComplete(input.config)) return 'ready';
  return 'idle';
}

/** PN setelah di-trim, null bila kosong. */
const pnOf = (pn: string | null | undefined): string | null => {
  const t = pn?.trim() ?? '';
  return t === '' ? null : t;
};

/** Alasan form belum valid. Summary dipotong spasi tepi dan maksimal 255 karakter; Assignee wajib (Req 28). */
export function validateTicketForm(form: TicketForm): TicketInvalidReason[] {
  const reasons: TicketInvalidReason[] = [];
  if (form.sitKey === null || form.sitKey.trim() === '') reasons.push('sit');
  const summary = form.summary.trim();
  if (summary === '' || summary.length > SUMMARY_MAX) reasons.push('summary');
  if (form.description.trim() === '') reasons.push('description');
  if (pnOf(form.assigneePn) === null) reasons.push('assignee');
  return reasons;
}

/** Tombol "Buat tiket" aktif: semua wajib terisi (termasuk Assignee), konfigurasi lengkap, dan tidak sedang sibuk. */
export function canSubmitTicket(form: TicketForm, config: TicketConfig, busy = false): boolean {
  return !busy && isTicketConfigComplete(config) && validateTicketForm(form).length === 0;
}

/** Alasan pertama tombol nonaktif (urutan: config, sit, summary, description, assignee), null bila boleh. */
export function ticketBlockReason(form: TicketForm, config: TicketConfig): TicketBlockReason | null {
  if (!isTicketConfigComplete(config)) return 'config';
  return validateTicketForm(form)[0] ?? null;
}

/** Masukan `createDefectIssue` untuk form tiket: Assignee (PN) selalu ada (wajib, Req 28). Murni: form tidak diubah. */
export function buildTicketRequest(
  form: TicketForm,
  config: TicketConfig,
): JiraCreateDefectInput & { assigneePn: string } {
  const pn = form.assigneePn?.trim() ?? '';
  const extraFields: Record<string, unknown> = {
    ...config.extraFields,
    [config.squadFieldId]: { value: form.squad },
  };
  if (config.demandFieldId && form.demand !== DEFECT_DEMAND_DEFAULT) {
    extraFields[config.demandFieldId] = { value: form.demand };
  }
  if (config.workingMonthsFieldId) {
    extraFields[config.workingMonthsFieldId] = { value: form.workingMonths };
  }
  return {
    parentKey: form.sitKey ?? '',
    issueTypeName: config.issueTypeName,
    summary: form.summary.trim(),
    description: form.description.trim(),
    priorityName: form.priority.trim(),
    assigneePn: pn,
    extraFields,
  };
}

/** Setelah tiket dibuat: Task SIT dipertahankan, sisanya kembali ke kosong atau bawaan. */
export function resetAfterCreate(form: TicketForm, today: Date = new Date(), defaultPriority?: string): TicketForm {
  return {
    ...emptyTicketForm(today, defaultPriority),
    sitInput: form.sitInput,
    sitKey: form.sitKey,
    sitTitle: form.sitTitle,
  };
}

const IMAGE_EXT = /\.(jpe?g|png|gif|webp|heic)$/i;

function hasImageExt(text: string | undefined): boolean {
  if (typeof text !== 'string') return false;
  return IMAGE_EXT.test(text.split(/[?#]/)[0] ?? '');
}

/** Gambar bila MIME `image/*` atau ekstensi jpg, jpeg, png, gif, webp, heic. */
export function isImageAsset(asset: { mimeType?: string; uri?: string; name?: string }): boolean {
  if (typeof asset.mimeType === 'string' && /^image\//i.test(asset.mimeType.trim())) return true;
  return hasImageExt(asset.name) || hasImageExt(asset.uri);
}

export function canAddAttachment(count: number): boolean {
  return count < MAX_ATTACHMENTS;
}

/** Menambah lampiran terpilih: hanya gambar, tanpa uri ganda, total maksimal 5. */
export function addAttachments(
  current: readonly TicketAttachment[],
  picked: readonly TicketAttachment[],
): { next: TicketAttachment[]; rejectedNonImage: number; rejectedOverLimit: number } {
  const next = current.slice();
  const seen = new Set(next.map((a) => a.uri));
  let rejectedNonImage = 0;
  let rejectedOverLimit = 0;
  for (const asset of picked) {
    if (seen.has(asset.uri)) continue;
    if (!isImageAsset(asset)) {
      rejectedNonImage += 1;
    } else if (!canAddAttachment(next.length)) {
      rejectedOverLimit += 1;
    } else {
      next.push({ ...asset });
      seen.add(asset.uri);
    }
  }
  return { next, rejectedNonImage, rejectedOverLimit };
}

/** Pencarian PN jalan hanya bila teks (di-trim) minimal 3 karakter. `term` selalu hasil trim. */
export function searchGate(query: string): { ok: boolean; term: string } {
  const term = query.trim();
  return { ok: term.length >= SEARCH_MIN_CHARS, term };
}

/**
 * Pesan gagal pembuatan tiket: kunci i18n dari `defectErrorFor` (PAT, field wajib, PN tidak
 * ditemukan, parent atau sub-task, jaringan). `detail` hanya pesan klien tanpa PAT.
 */
export function ticketFailureMessage(
  error: ConfluenceError,
  message: string,
): { messageKey: DefectErrorKey; detail: string | null } {
  return defectErrorFor(error, message);
}

/** Bagian tiket yang bisa diedit (form edit). */
export type TicketEditable = {
  summary: string;
  description: string;
  /** Nama Priority Jira apa adanya. */
  priority: string;
  squad: string;
  demand: DefectDemand;
  workingMonths: DefectWorkingMonth;
  assigneePn: string | null;
};

/**
 * Field Jira untuk PUT update: hanya yang berubah. Teks dibandingkan setelah di-trim; assignee tidak pernah
 * dihapus (Req 28): bila berubah ke PN non-kosong dikirim { name: pn }, bila hasil edit kosong tidak dikirim; Demand kembali ke 'None' menjadi null; field tanpa ID di config dilewati.
 */
export function buildUpdateFields(
  original: TicketEditable,
  edited: TicketEditable,
  config: TicketConfig,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (edited.summary.trim() !== original.summary.trim()) out.summary = edited.summary.trim();
  if (edited.description.trim() !== original.description.trim()) out.description = edited.description.trim();
  if (edited.priority !== original.priority) out.priority = { name: edited.priority };
  const pn = pnOf(edited.assigneePn);
  if (pn !== null && pn !== pnOf(original.assigneePn)) out.assignee = { name: pn };
  const squadId = config.squadFieldId.trim();
  if (squadId !== '' && edited.squad !== original.squad) out[squadId] = { value: edited.squad };
  if (config.demandFieldId && edited.demand !== original.demand) {
    out[config.demandFieldId] = edited.demand === DEFECT_DEMAND_DEFAULT ? null : { value: edited.demand };
  }
  if (config.workingMonthsFieldId && edited.workingMonths !== original.workingMonths) {
    out[config.workingMonthsFieldId] = { value: edited.workingMonths };
  }
  return out;
}

/** Ada perubahan antara versi asli dan hasil edit (tidak bergantung config). */
export function isDirtyEdit(original: TicketEditable, edited: TicketEditable): boolean {
  return (
    edited.summary.trim() !== original.summary.trim() ||
    edited.description.trim() !== original.description.trim() ||
    edited.priority !== original.priority ||
    pnOf(edited.assigneePn) !== pnOf(original.assigneePn) ||
    edited.squad !== original.squad ||
    edited.demand !== original.demand ||
    edited.workingMonths !== original.workingMonths
  );
}
