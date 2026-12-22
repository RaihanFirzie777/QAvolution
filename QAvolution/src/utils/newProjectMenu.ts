// src/utils/newProjectMenu.ts
// Logika murni menu "+ New Project" di Dashboard (Phase 11 Part 3b, Req 22).

export type NewProjectMenuKey = 'manual' | 'generate' | 'collab' | 'restore';

export type NewProjectMenuItem = {
  key: NewProjectMenuKey;
  /** Id CoachTarget item. */
  targetId: string;
  /** Kunci i18n label item. */
  labelKey: string;
};

/** Urutan item menu: Manual, Generate, Collab - Join Project, Restore From SC Page (Creator). */
export const NEW_PROJECT_MENU_ITEMS: readonly NewProjectMenuItem[] = [
  { key: 'manual', targetId: 'dash.menuManual', labelKey: 'dash.menuManual' },
  { key: 'generate', targetId: 'dash.menuGenerate', labelKey: 'dash.menuGenerate' },
  { key: 'collab', targetId: 'dash.menuCollab', labelKey: 'dash.menuCollab' },
  { key: 'restore', targetId: 'dash.menuRestore', labelKey: 'dash.menuRestore' },
];

export type NewProjectMenuHandlers = {
  onManual: () => void;
  onGenerate: () => void;
  onShareImport: (mode: 'collab' | 'restore') => void;
};

/** Menjalankan aksi item yang dipilih; pemanggil menutup menu. */
export function runNewProjectMenuItem(key: NewProjectMenuKey, h: NewProjectMenuHandlers): void {
  if (key === 'manual') h.onManual();
  else if (key === 'generate') h.onGenerate();
  else h.onShareImport(key);
}

/** Buka/tutup menu: ketukan tombol membalik status. */
export function toggleMenu(open: boolean): boolean {
  return !open;
}
