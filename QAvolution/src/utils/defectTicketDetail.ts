// Phase 10 Part 3 task 22.2: normalisasi detail tiket Jira untuk layar Lihat (Requirement 19.4, 21.5).
// Murni: tanpa React, tanpa jaringan. Tahan terhadap field null atau hilang.
import type { JiraAttachment, JiraIssueDetail } from '../services/jiraClient';

export type TicketDetailView = {
  key: string;
  title: string;
  status: string;
  priority: string;
  squad: string | null;
  demand: string | null;
  workingMonths: string | null;
  assigneeName: string | null;
  assigneePn: string | null;
  reporter: string;
  created: string;
  updated: string;
  description: string;
  /** Hanya nama berkas (kompatibilitas). */
  attachments: string[];
  /** Lampiran lengkap yang diteruskan ke galeri. */
  attachmentItems: JiraAttachment[];
};

export type DetailFieldIds = { squadFieldId: string; demandFieldId: string; workingMonthsFieldId: string };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad2 = (n: number): string => String(n).padStart(2, '0');

function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function nonEmpty(v: unknown): string | null {
  return typeof v === 'string' && v.trim() !== '' ? v : null;
}

/** '-' bila nilai kosong, null, atau hanya spasi. */
export function fieldOrDash(value: string | null | undefined): string {
  return typeof value === 'string' && value.trim() !== '' ? value : '-';
}

/** 'DD MMM YYYY HH:mm' di zona waktu perangkat (sama dengan tabel). Tidak valid -> '-'. */
export function formatDetailDate(iso: string | null | undefined): string {
  if (typeof iso !== 'string' || iso.trim() === '') return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return `${pad2(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function customValue(detail: JiraIssueDetail, id: string): string | null {
  if (typeof id !== 'string' || id.trim() === '') return null;
  const fields = detail.customFields;
  if (typeof fields !== 'object' || fields === null) return null;
  return nonEmpty(fields[id]);
}

/** Detail Jira menjadi tampilan layar Lihat. Tidak pernah melempar. */
export function toDetailView(detail: JiraIssueDetail, config: DetailFieldIds): TicketDetailView {
  const assignee = detail.assignee;
  const attachments = (Array.isArray(detail.attachments) ? detail.attachments : []).filter(
    (a) => a && typeof a.filename === 'string' && a.filename.trim() !== '',
  );
  return {
    key: str(detail.key),
    title: str(detail.summary),
    status: str(detail.status),
    priority: str(detail.priority),
    squad: customValue(detail, config.squadFieldId),
    demand: customValue(detail, config.demandFieldId),
    workingMonths: customValue(detail, config.workingMonthsFieldId),
    assigneeName: assignee ? nonEmpty(assignee.displayName) ?? nonEmpty(assignee.name) : null,
    assigneePn: assignee ? nonEmpty(assignee.name) : null,
    reporter: str(detail.reporter),
    created: str(detail.created),
    updated: str(detail.updated),
    description: str(detail.description),
    attachments: attachments.map((a) => a.filename),
    attachmentItems: attachments.map((a) => ({
      id: typeof a.id === 'string' ? a.id : '',
      filename: a.filename,
      mimeType: nonEmpty(a.mimeType),
      content: nonEmpty(a.content),
      size: typeof a.size === 'number' ? a.size : null,
      thumbnail: nonEmpty(a.thumbnail),
    })),
  };
}
