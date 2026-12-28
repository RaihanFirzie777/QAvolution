// src/utils/defectPull.ts
// Logika murni tarik untuk refresh di Defect Tracker (Phase 12 Part 2, Requirement 56). Indikator tarik memakai
// `pullKey` (refreshKey yang akan dimuat oleh tarikan) dan `loadedKey` grafik (refreshKey yang terakhir selesai dimuat,
// berhasil atau gagal). Membandingkan kunci mencegah indikator berhenti sebelum pemuatan tarikan itu dimulai.

/** Tarikan baru dimulai hanya saat Jira boleh dipanggil dan belum ada tarikan aktif (Requirement 56.3, 56.5). */
export function shouldStartPull(querying: boolean, pullKey: number | null): boolean {
  return querying && pullKey === null;
}

/**
 * Tarikan selesai bila tidak ada tarikan aktif, atau pemuatan grafik dengan kunci tarikan itu atau sesudahnya sudah
 * selesai (Requirement 56.4, 56.9).
 */
export function isPullDone(pullKey: number | null, loadedKey: number): boolean {
  return pullKey === null || loadedKey >= pullKey;
}
