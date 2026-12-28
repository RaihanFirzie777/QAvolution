// Phase 10 Part 3 (task 26.3, 46.1): keputusan murni DefectTrackerScreen untuk filter Defect Tracker (Requirement 26, 45).
// Cakupan tabel dan grafik (Cakupan_Aktif) ditentukan utils/defectScope dari Jira_Task project serta filter
// Project dan key Jira Task (Phase 12, Requirement 51, 52).
// Tanpa React, tanpa import native, tanpa request jaringan.
import { priorityChoices } from './defectChoices';
import { isDefaultFilters, type DefectFilters } from './defectFilters';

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
