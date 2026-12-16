// Phase 10 Part 3 (task 26.3): keputusan murni HistoryScreen untuk filter Defect Tracker (Requirement 26).
// Tanpa React, tanpa import native, tanpa request jaringan.
import { priorityChoices } from './defectChoices';
import { isDefaultFilters, type DefectFilters } from './defectFilters';
import { resolveGroupFilter, type GroupFilterOption } from './defectGroupScope';

/** Filter yang berlaku: taskId yang tidak ada di opsi kembali ke 'all' (Requirement 13.6). Objek sama bila tak berubah. */
export function effectiveApplied(applied: DefectFilters, options: ReadonlyArray<GroupFilterOption>): DefectFilters {
  const taskId = resolveGroupFilter(applied.taskId, options);
  return taskId === applied.taskId ? applied : { ...applied, taskId };
}

export const EMPTY_FILTERED_KEY = 'defect.filter.emptyMatch' as const;
export const EMPTY_DEFAULT_KEY = 'defect.table.empty' as const;

/** Kunci teks tabel kosong: pesan "tidak ada yang cocok" hanya bila ada filter aktif (Requirement 26.8). */
export function emptyTextKey(applied: DefectFilters): typeof EMPTY_FILTERED_KEY | typeof EMPTY_DEFAULT_KEY {
  return isDefaultFilters(applied) ? EMPTY_DEFAULT_KEY : EMPTY_FILTERED_KEY;
}

/** Cadangan opsi Priority bila Jira gagal: Highest, Critical, Medium, Low (satu sumber: defectChoices). */
export function fallbackPriorityNames(): string[] {
  return priorityChoices(null);
}
