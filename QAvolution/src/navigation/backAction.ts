// src/navigation/backAction.ts
// Phase 7 (Req 8, 9, 10, 11): keputusan tombol back sistem Android pada Main_Menu.
// Fungsi murni: tanpa React dan tanpa react-native, sehingga bisa diuji langsung.
// Nilai tab sama dengan MainTab di MainTabBar.tsx, ditulis ulang di sini agar
// modul ini tidak mengimpor react-native.

export type BackAction = 'none' | 'closeTopOverlay' | 'goDashboard' | 'openLogout';

export type BackInput = {
  // true bila ScenarioFlow terbuka (flow !== null). Back ditangani ScenarioFlow sendiri.
  flowOpen: boolean;
  // Jumlah modal, dialog, atau Evidence_Viewer yang sedang terbuka di OverlayStack.
  openOverlays: number;
  // Tab aktif pada Main_Menu.
  tab: 'dashboard' | 'workspace' | 'history' | 'profil';
};

// Urutan keputusan:
// 1. Scenario_Flow terbuka: 'none' (listener Main_Menu tidak menangani).
// 2. Ada overlay terbuka: tutup yang teratas, tetap di tab.
// 3. Tab bukan Dashboard: pindah ke Dashboard.
// 4. Selain itu: buka dialog logout. Tidak ada nilai yang berarti keluar aplikasi.
export function resolveBackAction(input: BackInput): BackAction {
  if (input.flowOpen) return 'none';
  if (input.openOverlays > 0) return 'closeTopOverlay';
  if (input.tab !== 'dashboard') return 'goDashboard';
  return 'openLogout';
}
