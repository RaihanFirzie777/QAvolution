// Phase 10 (Requirement 36, 37): aturan murni daftar draf tiket untuk pembuatan massal.
// Tanpa React, tanpa import native, tanpa jaringan. Semua fungsi tidak mengubah masukan.
import {
  DEFECT_DEMAND_DEFAULT,
  DEFECT_SQUAD_DEFAULT,
  type DefectDemand,
  type DefectSquad,
  type DefectWorkingMonth,
} from '../constants/defectJira';
import { SUMMARY_MAX } from './defectDraft';
import { currentWorkingMonth, type TicketForm } from './defectTicket';
import { pageCount, pageRange } from './pagination';

export type DraftAttachment = { uri: string; name?: string; mimeType?: string };

export type TicketDraftItem = {
  id: string;
  summary: string;
  description: string;
  priority: string;
  squad: DefectSquad;
  demand: DefectDemand;
  workingMonths: DefectWorkingMonth;
  assigneePn: string | null;
  assigneeName: string | null;
  attachments: DraftAttachment[];
  attachmentUrl?: string | null;
  sourceId?: string | null;
  note?: string | null;
};

export type DraftIssue = 'summary' | 'description' | 'assignee';
export type DraftStatus = 'draft' | 'incomplete';

export function newDraftItem(defaults: {
  id: string;
  priority: string;
  today?: Date;
  patch?: Partial<TicketDraftItem>;
}): TicketDraftItem {
  return {
    summary: '',
    description: '',
    priority: defaults.priority,
    squad: DEFECT_SQUAD_DEFAULT,
    demand: DEFECT_DEMAND_DEFAULT,
    workingMonths: currentWorkingMonth(defaults.today ?? new Date()),
    assigneePn: null,
    assigneeName: null,
    attachments: [],
    ...defaults.patch,
    id: defaults.id,
  };
}

/** Bagian wajib yang belum valid: summary kosong atau > 255 (setelah trim), description kosong, assignee kosong. */
export function draftIssues(item: TicketDraftItem): DraftIssue[] {
  const issues: DraftIssue[] = [];
  const summary = item.summary.trim();
  if (summary === '' || summary.length > SUMMARY_MAX) issues.push('summary');
  if (item.description.trim() === '') issues.push('description');
  if ((item.assigneePn?.trim() ?? '') === '') issues.push('assignee');
  return issues;
}

export function isDraftComplete(item: TicketDraftItem): boolean {
  return draftIssues(item).length === 0;
}

export function incompleteCount(drafts: readonly TicketDraftItem[]): number {
  return drafts.filter((d) => !isDraftComplete(d)).length;
}

/** Tambah di akhir. Id sudah ada: daftar dikembalikan tanpa perubahan (salinan). */
export function addDraft(drafts: readonly TicketDraftItem[], item: TicketDraftItem): TicketDraftItem[] {
  if (drafts.some((d) => d.id === item.id)) return drafts.slice();
  return [...drafts, item];
}

/** Ubah draf berid `id`; id dan posisi tetap. */
export function updateDraft(
  drafts: readonly TicketDraftItem[],
  id: string,
  patch: Partial<TicketDraftItem>,
): TicketDraftItem[] {
  return drafts.map((d) => (d.id === id ? { ...d, ...patch, id: d.id } : d));
}

export function removeDraft(drafts: readonly TicketDraftItem[], id: string): TicketDraftItem[] {
  return drafts.filter((d) => d.id !== id);
}

/** Form untuk `buildTicketRequest`. */
export function draftToForm(
  item: TicketDraftItem,
  task: { key: string; title: string; input?: string },
): TicketForm {
  return {
    sitInput: task.input ?? task.key,
    sitKey: task.key,
    sitTitle: task.title,
    summary: item.summary,
    priority: item.priority,
    squad: item.squad,
    demand: item.demand,
    workingMonths: item.workingMonths,
    assigneePn: item.assigneePn,
    assigneeName: item.assigneeName,
    attachments: item.attachments.map((a) => ({ ...a })),
    description: item.description,
  };
}

export function canCreateAll(
  drafts: readonly TicketDraftItem[],
  ctx: { taskVerified: boolean; configReady: boolean; busy: boolean },
): boolean {
  return (
    drafts.length >= 1 &&
    drafts.every(isDraftComplete) &&
    ctx.taskVerified &&
    ctx.configReady &&
    !ctx.busy
  );
}

/** Keluarkan draf yang berhasil dibuat; urutan sisa terjaga. */
export function afterBatch(drafts: readonly TicketDraftItem[], createdIds: readonly string[]): TicketDraftItem[] {
  const created = new Set(createdIds);
  return drafts.filter((d) => !created.has(d.id));
}

export function draftPage(
  drafts: readonly TicketDraftItem[],
  page: number,
  size: number,
): { items: TicketDraftItem[]; page: number; pageCount: number; from: number; to: number; total: number } {
  const total = drafts.length;
  const count = Math.max(1, pageCount(total, size));
  const p = Math.min(Math.max(1, Math.trunc(page) || 1), count);
  const { from, to } = pageRange(p, size, total);
  const items = from === 0 ? [] : drafts.slice(from - 1, to);
  return { items, page: p, pageCount: count, from, to, total };
}

export function draftStatus(item: TicketDraftItem): DraftStatus {
  return isDraftComplete(item) ? 'draft' : 'incomplete';
}

export function draftStatusKey(status: DraftStatus): 'defect.draft.status.draft' | 'defect.draft.status.incomplete' {
  return status === 'draft' ? 'defect.draft.status.draft' : 'defect.draft.status.incomplete';
}
