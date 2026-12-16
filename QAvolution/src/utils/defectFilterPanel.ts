// Phase 10 Part 3 (task 26.2): logika murni panel filter Defect Tracker (Requirement 26, 18).
// Tanpa React, tanpa import native, tanpa request jaringan.
import { ALL, validateFilters, type DefectFilters } from './defectFilters';

/** Kunci i18n pesan validasi, atau null bila draft valid. */
export function validationMessageKey(draft: DefectFilters): 'defect.filter.error.dateOrder' | 'defect.filter.error.dateFormat' | null {
  const v = validateFilters(draft);
  if (v.ok) return null;
  // Demand tak valid tidak bisa dihasilkan UI (pilihan dari daftar tetap): tanpa pesan, tombol Terapkan tetap nonaktif.
  if (v.reason === 'demand') return null;
  return v.reason === 'dateOrder' ? 'defect.filter.error.dateOrder' : 'defect.filter.error.dateFormat';
}

/** True bila draft berbeda dari filter yang sedang diterapkan. */
export function isDraftDirty(draft: DefectFilters, applied: DefectFilters): boolean {
  return (
    draft.taskId !== applied.taskId ||
    draft.dateFrom !== applied.dateFrom ||
    draft.dateTo !== applied.dateTo ||
    draft.priority !== applied.priority ||
    draft.status !== applied.status ||
    draft.demand !== applied.demand
  );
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

/** Jumlah filter aktif: Jira Task, Dari, Sampai, Priority, Status, dan Demand yang bukan nilai bawaan (0 sampai 6). */
export function activeFilterCount(applied: DefectFilters): number {
  return (
    (applied.taskId !== ALL ? 1 : 0) +
    (applied.dateFrom !== null ? 1 : 0) +
    (applied.dateTo !== null ? 1 : 0) +
    (applied.priority !== null ? 1 : 0) +
    (applied.status !== null ? 1 : 0) +
    (applied.demand !== null ? 1 : 0)
  );
}

/** Label tombol filter: baseLabel bila tidak ada filter aktif, selain itu 'baseLabel · N'. */
export function filterButtonLabel(count: number, baseLabel: string): string {
  return count > 0 ? `${baseLabel} · ${count}` : baseLabel;
}
