// src/utils/actionFab.ts
// Logika murni FAB generik (Phase 12 Part 2, Requirement 54): dipakai ActionFab untuk FAB Workspace dan FAB Defect.

export type ActionFabItem<K extends string> = {
  key: K;
  /** Id CoachTarget item. */
  targetId: string;
  /** Kunci i18n label item. */
  labelKey: string;
  /** Kunci i18n keterangan singkat di bawah label. */
  subtitleKey: string;
  /** Kunci i18n label aksesibilitas item. */
  a11yKey: string;
};

/**
 * Urutan lapisan di dalam layar: penutup transparan, menu, lalu tombol FAB di paling atas (agar ketukan FAB saat
 * menu terbuka menutup menu). Semuanya di bawah overlay coachmark (zIndex 9999).
 */
export const ACTION_FAB_Z = { backdrop: 40, menu: 50, fab: 60 } as const;

/** Buka/tutup menu FAB: ketukan FAB membalik status. */
export function toggleFabMenu(open: boolean): boolean {
  return !open;
}

/** Item boleh dijalankan: tidak sedang tur dan tidak nonaktif. */
export function canPickFabItem(input: { coachBusy: boolean; disabled: boolean }): boolean {
  return !input.coachBusy && !input.disabled;
}
