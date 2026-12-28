// Phase 10 Part 3 (task 26.2): logika murni panel filter Defect Tracker (Requirement 26, 18).
// Tanpa React, tanpa import native, tanpa request jaringan.
import { validateFilters, type DefectFilters } from './defectFilters';
import { parseJiraIssueKey } from './jiraIssueLink';

export type FilterErrorKey =
  | 'defect.filter.error.dateOrder'
  | 'defect.filter.error.dateFormat'
  | 'defect.filter.error.assignee'
  | 'defect.filter.taskKey.invalid';

/** Kunci i18n pesan validasi, atau null bila draft valid. */
export function validationMessageKey(draft: DefectFilters): FilterErrorKey | null {
  const v = validateFilters(draft);
  if (v.ok) return null;
  // Demand tak valid tidak bisa dihasilkan UI (pilihan dari daftar tetap): tanpa pesan, tombol Terapkan tetap nonaktif.
  if (v.reason === 'demand') return null;
  if (v.reason === 'assignee') return 'defect.filter.error.assignee';
  if (v.reason === 'taskKey') return 'defect.filter.taskKey.invalid';
  return v.reason === 'dateOrder' ? 'defect.filter.error.dateOrder' : 'defect.filter.error.dateFormat';
}

/** True bila draft berbeda dari filter yang sedang diterapkan. */
export function isDraftDirty(draft: DefectFilters, applied: DefectFilters): boolean {
  return (
    draft.dateFrom !== applied.dateFrom ||
    draft.dateTo !== applied.dateTo ||
    draft.priority !== applied.priority ||
    draft.status !== applied.status ||
    draft.demand !== applied.demand ||
    draft.assignee !== applied.assignee ||
    draft.projectId !== applied.projectId ||
    draft.taskKey !== applied.taskKey
  );
}

/** Teks input Assignee ke nilai filter: kosong atau spasi saja berarti null (semua assignee). */
export function assigneeFromInput(text: string): string | null {
  return text.trim() === '' ? null : text;
}

/** Teks input key Jira Task ke nilai draft: kosong atau spasi saja berarti null. Validasi tetap di validateFilters. */
export function taskKeyFromInput(text: string): string | null {
  return text.trim() === '' ? null : text;
}

/**
 * Draft yang siap diterapkan: key Jira Task disimpan sebagai key hasil parse (huruf besar, link /browse/
 * menjadi key), kosong menjadi null. Field lain tidak berubah. Dipanggil sesudah validateFilters lolos.
 */
export function normalizeDraft(draft: DefectFilters): DefectFilters {
  const raw = draft.taskKey;
  const taskKey = typeof raw === 'string' && raw.trim() !== '' ? parseJiraIssueKey(raw) : null;
  return { ...draft, taskKey };
}

/** Tombol Terapkan hanya boleh aktif bila panel tidak nonaktif dan draft lolos validateFilters. */
export function canApply(draft: DefectFilters, disabled?: boolean): boolean {
  return !disabled && validateFilters(draft).ok;
}

/** Nilai pilihan Priority/Status: null dipetakan ke 'Semua' (nilai sentinel), dan sebaliknya. */
export const ANY_OPTION = '__all__';

export function toSelectValue(v: string | null): string {
  return v === null ? ANY_OPTION : v;
}

export function fromSelectValue(v: string): string | null {
  return v === ANY_OPTION ? null : v;
}

/** Opsi Priority/Status: 'Semua' lebih dulu, tanpa duplikat dan tanpa nama kosong. Nilai terpilih yang tak ada di daftar ikut ditambahkan. */
export function nameOptions(names: readonly string[], selected: string | null, allLabel: string): { value: string; label: string }[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const n of [...names, ...(selected !== null ? [selected] : [])]) {
    if (typeof n !== 'string' || n.trim() === '' || seen.has(n)) continue;
    seen.add(n);
    list.push(n);
  }
  return [{ value: ANY_OPTION, label: allLabel }, ...list.map((n) => ({ value: n, label: n }))];
}

/**
 * Jumlah filter aktif Defect_Tracker, satu per field: Project, key Jira Task, rentang Created
 * (dateFrom atau dateTo terisi dihitung 1), Priority, Status, Demand, Assignee. Nilai 0 sampai 7.
 * Phase 12 Enhancement Filter (task 59.1, Requirement 60.4, 60.5).
 */
export function activeFilterCount(applied: DefectFilters): number {
  return (
    (applied.projectId !== null ? 1 : 0) +
    (applied.taskKey !== null ? 1 : 0) +
    (applied.dateFrom !== null || applied.dateTo !== null ? 1 : 0) +
    (applied.priority !== null ? 1 : 0) +
    (applied.status !== null ? 1 : 0) +
    (applied.demand !== null ? 1 : 0) +
    (applied.assignee !== null ? 1 : 0)
  );
}
