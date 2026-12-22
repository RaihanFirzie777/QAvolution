// Phase 10 Part 3 (task 26.1): filter Defect Tracker (Requirement 26).
// Fungsi murni: tanpa React, tanpa import native, tanpa request jaringan.

import { DEMAND_FILTER_OPTIONS } from './defectChoices';
import { isValidPn } from './defectGroup';

export type DefectFilters = {
  /** YYYY-MM-DD atau null. */
  dateFrom: string | null;
  dateTo: string | null;
  /** Nama Priority Jira atau null. */
  priority: string | null;
  /** Nama Status Jira atau null. */
  status: string | null;
  /** Salah satu DEMAND_FILTER_OPTIONS atau null (Semua). */
  demand: string | null;
  /** PN assignee (angka saja, 5 sampai 12 digit) atau null (semua assignee). */
  assignee: string | null;
};

export type FilterValidation =
  | { ok: true }
  | { ok: false; reason: 'dateOrder' | 'dateFormat' | 'demand' | 'assignee' };

export function defaultFilters(): DefectFilters {
  return { dateFrom: null, dateTo: null, priority: null, status: null, demand: null, assignee: null };
}

export function isDefaultFilters(f: DefectFilters): boolean {
  return (
    f.dateFrom === null &&
    f.dateTo === null &&
    f.priority === null &&
    f.status === null &&
    f.demand === null &&
    f.assignee === null
  );
}

/** True bila Assignee kosong (null, semua assignee) atau PN valid (angka saja, 5 sampai 12 digit, spasi tepi diabaikan). */
export function isAssigneeValid(assignee: string | null): boolean {
  return assignee === null || (typeof assignee === 'string' && isValidPn(assignee));
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True bila `s` adalah tanggal kalender nyata berformat YYYY-MM-DD. */
function isRealDate(s: unknown): s is string {
  if (typeof s !== 'string') return false;
  const m = DATE_PATTERN.exec(s);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function validateFilters(f: DefectFilters): FilterValidation {
  const { dateFrom, dateTo } = f;
  if (dateFrom !== null && !isRealDate(dateFrom)) return { ok: false, reason: 'dateFormat' };
  if (dateTo !== null && !isRealDate(dateTo)) return { ok: false, reason: 'dateFormat' };
  if (dateFrom !== null && dateTo !== null && dateFrom > dateTo) return { ok: false, reason: 'dateOrder' };
  if (f.demand !== null && !(DEMAND_FILTER_OPTIONS as readonly string[]).includes(f.demand)) {
    return { ok: false, reason: 'demand' };
  }
  if (!isAssigneeValid(f.assignee)) return { ok: false, reason: 'assignee' };
  return { ok: true };
}

/** Membuang karakter kontrol, lalu escape backslash dan tanda kutip ganda untuk string JQL. */
export function escapeJqlString(s: string): string {
  let out = '';
  for (const ch of s) {
    const code = ch.codePointAt(0) as number;
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) continue;
    if (ch === '\\') out += '\\\\';
    else if (ch === '"') out += '\\"';
    else out += ch;
  }
  return out;
}

function nonBlank(v: string | null): string | null {
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
}

/** PN assignee yang sudah di-trim bila valid (angka 5 sampai 12 digit), selain itu null. */
function validAssignee(v: string | null): string | null {
  return typeof v === 'string' && isValidPn(v) ? v.trim() : null;
}

/** Klausa JQL Demand untuk field `customfield_N`; null bila ID bukan custom field. */
function demandClause(demand: string, fieldId: string): string | null {
  const m = /^customfield_(\d+)$/i.exec(fieldId.trim());
  if (m === null) return null;
  const cf = `cf[${m[1]}]`;
  return demand === 'None' ? `${cf} is EMPTY` : `${cf} = "${escapeJqlString(demand)}"`;
}

/**
 * Klausa JQL dari filter, digabung ' AND ' dengan urutan tetap: created >=, created <=, priority, status,
 * demand, assignee. Kosong ('') bila tidak ada filter. Tanggal dan Assignee tidak valid dilewati. Demand hanya
 * ikut bila terpilih dan `opts.demandFieldId` (mis. 'customfield_12345') tersedia. Assignee valid menjadi
 * `assignee = "<PN>"`.
 */
export function buildFilterJql(f: DefectFilters, opts?: { demandFieldId?: string | null }): string {
  const clauses: string[] = [];
  if (f.dateFrom !== null && isRealDate(f.dateFrom)) clauses.push(`created >= "${f.dateFrom}"`);
  if (f.dateTo !== null && isRealDate(f.dateTo)) clauses.push(`created <= "${f.dateTo} 23:59"`);
  const priority = nonBlank(f.priority);
  if (priority !== null) clauses.push(`priority = "${escapeJqlString(priority)}"`);
  const status = nonBlank(f.status);
  if (status !== null) clauses.push(`status = "${escapeJqlString(status)}"`);
  const demand = nonBlank(f.demand);
  const fieldId = opts?.demandFieldId ?? null;
  if (demand !== null && fieldId !== null && fieldId.trim() !== '') {
    const clause = demandClause(demand, fieldId);
    if (clause !== null) clauses.push(clause);
  }
  const assignee = validAssignee(f.assignee);
  if (assignee !== null) clauses.push(`assignee = "${assignee}"`);
  return clauses.join(' AND ');
}

/**
 * Menggabungkan listJql (boleh memuat ORDER BY) dengan filterJql memakai AND. ORDER BY listJql
 * dipertahankan di akhir, sama seperti buildGroupScopeJql. Salah satu kosong: yang lain dipakai apa adanya.
 */
export function combineExtraJql(listJql: string, filterJql: string): string {
  const list = (listJql ?? '').trim();
  const filter = (filterJql ?? '').trim();
  if (filter === '') return list;
  const m = /\border\s+by\b/i.exec(list);
  const cond = (m ? list.slice(0, m.index) : list).trim();
  const order = m ? list.slice(m.index).trim() : '';
  const where = cond === '' ? filter : `(${cond}) AND ${filter}`;
  return order === '' ? where : `${where} ${order}`;
}

export type FilterSummaryLabels = { all: string; from: string; to: string; assignee: string };

function displayDate(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

/** Ringkasan filter (tanpa Jira Task), bagian null dilewati, dipisah ' · '. Semua default: labels.all. */
export function filterSummary(f: DefectFilters, labels: FilterSummaryLabels): string {
  if (isDefaultFilters(f)) return labels.all;
  const parts: string[] = [];
  const from = f.dateFrom !== null && isRealDate(f.dateFrom) ? displayDate(f.dateFrom) : null;
  const to = f.dateTo !== null && isRealDate(f.dateTo) ? displayDate(f.dateTo) : null;
  if (from !== null && to !== null) parts.push(`${from} – ${to}`);
  else if (from !== null) parts.push(`${labels.from} ${from}`);
  else if (to !== null) parts.push(`${labels.to} ${to}`);
  const priority = nonBlank(f.priority);
  if (priority !== null) parts.push(priority);
  const status = nonBlank(f.status);
  if (status !== null) parts.push(status);
  const demand = nonBlank(f.demand);
  if (demand !== null) parts.push(demand);
  const assignee = validAssignee(f.assignee);
  if (assignee !== null) parts.push(`${labels.assignee} ${assignee}`);
  return parts.length > 0 ? parts.join(' · ') : labels.all;
}
