// src/navigation/tabHistory.ts
// Requirement 115: riwayat tab Main_Menu untuk tombol back. Fungsi murni tanpa React
// dan tanpa react-native; semua fungsi mengembalikan array baru dan tidak mengubah input.

/** Nilai sama dengan MainTab di MainTabBar.tsx, ditulis ulang agar modul ini tetap murni. */
export type HistoryTab = 'dashboard' | 'workspace' | 'history' | 'profil';

/** Riwayat tab, entri terbaru di akhir array. */
export type TabHistory = readonly HistoryTab[];

/** Jumlah entri maksimum riwayat (Requirement 115.5). */
export const TAB_HISTORY_LIMIT = 10;

/** Tab tujuan bila riwayat kosong (Requirement 115.2). */
export const TAB_HISTORY_FALLBACK: HistoryTab = 'dashboard';

/**
 * Catat perpindahan tab dari `from` ke `to` (Requirement 115.4).
 * Tab yang sama tidak mengubah riwayat; tab asal yang sama dengan entri teratas tidak
 * ditambahkan lagi. Bila melebihi batas, entri terlama dibuang.
 */
export function pushTab(history: TabHistory, from: HistoryTab, to: HistoryTab): HistoryTab[] {
  if (from === to) return [...history];
  if (history.length > 0 && history[history.length - 1] === from) {
    return history.slice(-TAB_HISTORY_LIMIT);
  }
  return [...history, from].slice(-TAB_HISTORY_LIMIT);
}

/** Tab tujuan back tanpa mengubah riwayat; 'dashboard' bila riwayat kosong. */
export function peekTab(history: TabHistory): HistoryTab {
  return history.length > 0 ? history[history.length - 1] : TAB_HISTORY_FALLBACK;
}

/**
 * Ambil tab sebelumnya saat back dan hapus entri itu dari riwayat (Requirement 115.5).
 * Riwayat kosong menghasilkan tab 'dashboard' dan riwayat tetap kosong (Requirement 115.2).
 */
export function popTab(history: TabHistory): { tab: HistoryTab; history: HistoryTab[] } {
  if (history.length === 0) return { tab: TAB_HISTORY_FALLBACK, history: [] };
  return { tab: history[history.length - 1], history: history.slice(0, -1) };
}
