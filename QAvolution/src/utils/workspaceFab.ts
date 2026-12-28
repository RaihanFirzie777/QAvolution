// src/utils/workspaceFab.ts
// Logika murni FAB Workspace dan Menu_FAB (Phase 11 Part 4, Requirement 25).
// Phase 12 (Requirement 34.1 sampai 34.3): item ketiga Export PDF (ws.fabExport).
// Phase 12 Part 2 (Requirement 54): tipe item, z-index, dan toggleFabMenu berasal dari utils/actionFab (FAB generik).

import { ACTION_FAB_Z, type ActionFabItem } from './actionFab';

export { toggleFabMenu } from './actionFab';

export type WorkspaceFabKey = 'trasher' | 'sqa' | 'export';

export type WorkspaceFabItem = ActionFabItem<WorkspaceFabKey>;

/** Id CoachTarget tombol FAB. */
export const WORKSPACE_FAB_TARGET = 'ws.fab';

/**
 * Urutan item Menu_FAB: Doc Trasher, SQA Generate, lalu Export PDF. Teks keterangan Doc Trasher memakai kunci
 * trasher.menu.*.
 */
export const WORKSPACE_FAB_ITEMS: readonly WorkspaceFabItem[] = [
  {
    key: 'trasher',
    targetId: 'ws.fabTrasher',
    labelKey: 'ws.fab.trasher',
    subtitleKey: 'trasher.menu.subtitle',
    a11yKey: 'trasher.menu.a11y',
  },
  {
    key: 'sqa',
    targetId: 'ws.fabSqa',
    labelKey: 'ws.fab.sqa',
    subtitleKey: 'ws.fab.sqa.subtitle',
    a11yKey: 'ws.fab.sqa.a11y',
  },
  {
    key: 'export',
    targetId: 'ws.fabExport',
    labelKey: 'ws.fab.export',
    subtitleKey: 'ws.fab.export.subtitle',
    a11yKey: 'ws.fab.export.a11y',
  },
];

/**
 * Urutan lapisan di dalam layar Workspace: penutup transparan, menu, lalu tombol FAB di paling atas (agar ketukan
 * FAB saat menu terbuka menutup menu). Semuanya di bawah overlay coachmark (zIndex 9999).
 */
export const WORKSPACE_FAB_Z = ACTION_FAB_Z;

export type WorkspaceFabHandlers = {
  onTrasher: () => void;
  onSqa: () => void;
  onExport: () => void;
};

/** Menjalankan aksi item yang dipilih; pemanggil menutup menu lebih dulu. */
export function runWorkspaceFabItem(key: WorkspaceFabKey, h: WorkspaceFabHandlers): void {
  switch (key) {
    case 'trasher':
      h.onTrasher();
      return;
    case 'sqa':
      h.onSqa();
      return;
    case 'export':
      h.onExport();
      return;
  }
}

/** FAB tampil hanya bila tidak ada sub-layar Workspace (Doc Trasher, SQA Generate, atau Export PDF) yang terbuka. */
export function isFabVisible(sub: { trasherOpen: boolean; sqaOpen: boolean; exportOpen: boolean }): boolean {
  return !sub.trasherOpen && !sub.sqaOpen && !sub.exportOpen;
}
