// src/utils/defectFab.ts
// Logika murni FAB Defect Tracker (Phase 12 Part 2, Requirement 54): tombol melayang yang menggantikan tombol
// "Buat Tiket Temuan" dan "Generate Tiket Defect". Item membuka DefectTicketModal dengan entry yang sama dengan kunci.

import type { ActionFabItem } from './actionFab';

export type DefectFabKey = 'manual' | 'generate';

/** Id CoachTarget tombol FAB Defect (Requirement 54.1). */
export const DEFECT_FAB_TARGET = 'hist.fab';

/** Urutan item menu: Manual lalu Generate (Requirement 54.2). */
export const DEFECT_FAB_ITEMS: readonly ActionFabItem<DefectFabKey>[] = [
  {
    key: 'manual',
    targetId: 'hist.fabManual',
    labelKey: 'defect.fab.manual',
    subtitleKey: 'defect.fab.manual.subtitle',
    a11yKey: 'defect.fab.manual.a11y',
  },
  {
    key: 'generate',
    targetId: 'hist.fabGenerate',
    labelKey: 'defect.fab.generate',
    subtitleKey: 'defect.fab.generate.subtitle',
    a11yKey: 'defect.fab.generate.a11y',
  },
];

/**
 * Membuka Modal_Tiket dengan entry item yang dipilih (Requirement 54.3). Tanpa izin aksi (`canAct` salah), modal
 * tidak dibuka dan hasilnya false (Requirement 54.4).
 */
export function runDefectFabItem(key: DefectFabKey, canAct: boolean, open: (entry: DefectFabKey) => void): boolean {
  if (!canAct) return false;
  open(key);
  return true;
}
