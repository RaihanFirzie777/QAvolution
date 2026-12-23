// src/utils/workspaceFab.ts
// Logika murni FAB Workspace dan Menu_FAB (Phase 11 Part 4, Requirement 25).

export type WorkspaceFabKey = 'trasher' | 'sqa';

export type WorkspaceFabItem = {
  key: WorkspaceFabKey;
  /** Id CoachTarget item. */
  targetId: string;
  /** Kunci i18n label item. */
  labelKey: string;
  /** Kunci i18n keterangan singkat di bawah label. */
  subtitleKey: string;
  /** Kunci i18n label aksesibilitas item. */
  a11yKey: string;
};

/** Id CoachTarget tombol FAB. */
export const WORKSPACE_FAB_TARGET = 'ws.fab';

/** Urutan item Menu_FAB: Doc Trasher, lalu SQA Generate. Teks keterangan Doc Trasher memakai kunci trasher.menu.*. */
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
];

/**
 * Urutan lapisan di dalam layar Workspace: penutup transparan, menu, lalu tombol FAB di paling atas (agar ketukan
 * FAB saat menu terbuka menutup menu). Semuanya di bawah overlay coachmark (zIndex 9999).
 */
export const WORKSPACE_FAB_Z = { backdrop: 40, menu: 50, fab: 60 } as const;

export type WorkspaceFabHandlers = {
  onTrasher: () => void;
  onSqa: () => void;
};

/** Menjalankan aksi item yang dipilih; pemanggil menutup menu lebih dulu. */
export function runWorkspaceFabItem(key: WorkspaceFabKey, h: WorkspaceFabHandlers): void {
  if (key === 'trasher') h.onTrasher();
  else h.onSqa();
}

/** Buka/tutup Menu_FAB: ketukan FAB membalik status. */
export function toggleFabMenu(open: boolean): boolean {
  return !open;
}

/** FAB tampil hanya bila tidak ada sub-layar Workspace (Doc Trasher atau SQA Generate) yang terbuka. */
export function isFabVisible(sub: { trasherOpen: boolean; sqaOpen: boolean }): boolean {
  return !sub.trasherOpen && !sub.sqaOpen;
}
