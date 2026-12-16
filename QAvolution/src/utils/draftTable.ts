// Phase 10 (task 35.2, Requirement 36.4): logika murni baris tabel draft tiket. Tanpa React atau native.
import { draftStatus, type DraftStatus, type TicketDraftItem } from './ticketDraft';

export type DraftColumnId = 'title' | 'priority' | 'squad' | 'demand' | 'workingMonths' | 'assignee' | 'attachment' | 'status';

export const DRAFT_COLUMNS: readonly { id: DraftColumnId; labelKey: string; width: number }[] = [
  { id: 'title', labelKey: 'defect.draft.col.title', width: 240 },
  { id: 'priority', labelKey: 'defect.draft.col.priority', width: 110 },
  { id: 'squad', labelKey: 'defect.draft.col.squad', width: 150 },
  { id: 'demand', labelKey: 'defect.draft.col.demand', width: 130 },
  { id: 'workingMonths', labelKey: 'defect.draft.col.workingMonths', width: 130 },
  { id: 'assignee', labelKey: 'defect.draft.col.assignee', width: 150 },
  { id: 'attachment', labelKey: 'defect.draft.col.attachment', width: 110 },
  { id: 'status', labelKey: 'defect.draft.col.status', width: 140 },
];

/** Jumlah lampiran: gambar lokal ditambah satu bila ada URL lampiran dari sheet. */
export function attachmentCount(item: Pick<TicketDraftItem, 'attachments' | 'attachmentUrl'>): number {
  const url = typeof item.attachmentUrl === 'string' ? item.attachmentUrl.trim() : '';
  return item.attachments.length + (url !== '' ? 1 : 0);
}

/** Assignee untuk tabel: nama, lalu PN, lalu '-'. */
export function draftAssigneeLabel(item: Pick<TicketDraftItem, 'assigneeName' | 'assigneePn'>): string {
  const name = item.assigneeName?.trim() ?? '';
  if (name !== '') return name;
  const pn = item.assigneePn?.trim() ?? '';
  return pn !== '' ? pn : '-';
}

export type DraftRowCells = {
  title: string;
  priority: string;
  squad: string;
  demand: string;
  workingMonths: string;
  assignee: string;
  attachment: number;
  status: DraftStatus;
};

export function draftRowCells(item: TicketDraftItem): DraftRowCells {
  return {
    title: item.summary.trim() === '' ? '-' : item.summary,
    priority: item.priority.trim() === '' ? '-' : item.priority,
    squad: item.squad,
    demand: item.demand,
    workingMonths: item.workingMonths,
    assignee: draftAssigneeLabel(item),
    attachment: attachmentCount(item),
    status: draftStatus(item),
  };
}

/** Memotong teks panjang (mis. URL) dengan "…"; hasil tidak lebih panjang dari `max`. */
export function truncateText(text: string, max = 48): string {
  const s = text.trim();
  if (max < 1) return '';
  return s.length <= max ? s : `${s.slice(0, Math.max(0, max - 1))}…`;
}

/** True bila isian form berbeda dari awal (id diabaikan). Dipakai konfirmasi buang isian. */
export function draftChanged(a: TicketDraftItem, b: TicketDraftItem): boolean {
  const norm = (d: TicketDraftItem) =>
    JSON.stringify([
      d.summary,
      d.description,
      d.priority,
      d.squad,
      d.demand,
      d.workingMonths,
      d.assigneePn ?? null,
      d.assigneeName ?? null,
      d.attachments.map((x) => x.uri),
      (d.attachmentUrl ?? '').trim(),
    ]);
  return norm(a) !== norm(b);
}
