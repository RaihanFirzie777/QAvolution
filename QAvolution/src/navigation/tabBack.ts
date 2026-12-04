import type { MainTab } from './MainTabBar';

/** Kunci tab utama; sama dengan MainTab (import type dihapus saat kompilasi, modul tetap murni). */
export type TabKey = MainTab;

/** Tujuan tombol back layar tab: 'dashboard' untuk tab non-root, null untuk dashboard (root tanpa back). */
export function tabBackTarget(tab: TabKey): 'dashboard' | null {
  return tab === 'dashboard' ? null : 'dashboard';
}
