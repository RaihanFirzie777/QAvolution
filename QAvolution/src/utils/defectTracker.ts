// Phase 10 Part 3 (task 6.1): keputusan murni halaman Defect Tracker (screens/DefectTrackerScreen.tsx).
// Requirement 1.4, 2.2, 7.1, 13.3. Tanpa React, tanpa import native, dan tanpa request jaringan.

/** Jumlah tiket terbaru untuk grafik (Requirement 7.1, A5). */
export const CHART_ISSUE_LIMIT = 100;

/**
 * Status halaman:
 * - `checking`: PAT Jira sedang dibaca dari penyimpanan.
 * - `noPat`: PAT Jira belum tersimpan (Requirement 1.4).
 * - `noSit`: belum ada SIT_Task yang cocok dengan filter, JQL null (Requirement 2.2, 13.3).
 * - `ready`: grafik dan tabel boleh memanggil Jira.
 */
export type DefectPageStatus = 'checking' | 'noPat' | 'noSit' | 'ready';

/** `patSaved` null berarti masih dibaca. PAT diperiksa lebih dulu karena tanpa PAT Jira tidak dipanggil. */
export function defectPageStatus(patSaved: boolean | null, jql: string | null): DefectPageStatus {
  if (patSaved === null) return 'checking';
  if (!patSaved) return 'noPat';
  if (jql === null) return 'noSit';
  return 'ready';
}

/**
 * Status halaman Defect Tracker (revisi task 8.3, Phase 12 task 54.1):
 * - `checking`: PAT Jira sedang dibaca dari penyimpanan.
 * - `noPat`: PAT Jira belum tersimpan (Requirement 1.4).
 * - `empty`: Cakupan_Aktif kosong (`scopeKeysFor(...).keys` tanpa key, utils/defectScope); grafik dan
 *   tabel menampilkan keadaan kosong tanpa memanggil Jira (Requirement 51.6, 51.7, 51.8).
 * - `ready`: grafik dan tabel boleh memanggil Jira.
 */
export type DefectGroupPageStatus = 'checking' | 'noPat' | 'empty' | 'ready';

/** `patSaved` null berarti masih dibaca. PAT diperiksa lebih dulu karena tanpa PAT Jira tidak dipanggil. */
export function defectGroupPageStatus(patSaved: boolean | null, hasScope: boolean): DefectGroupPageStatus {
  if (patSaved === null) return 'checking';
  if (!patSaved) return 'noPat';
  if (!hasScope) return 'empty';
  return 'ready';
}

/** Grafik dan tabel hanya memanggil Jira saat status `ready`. */
export function canQueryJira(status: DefectPageStatus | DefectGroupPageStatus): boolean {
  return status === 'ready';
}

/**
 * Aksi pembuatan tiket butuh PAT; tanpa SIT (`noSit`) atau tanpa kelompok bertiket (`empty`) tetap aktif
 * karena user justru perlu membuat defect (Requirement 1.5).
 */
export function actionsEnabled(status: DefectPageStatus | DefectGroupPageStatus): boolean {
  return status === 'ready' || status === 'noSit' || status === 'empty';
}

/**
 * Tombol Add Filter aktif tepat saat PAT Jira tersimpan (Phase 12 Requirement 52.9), termasuk saat
 * Cakupan_Aktif kosong atau hasil 0 tiket, agar user bisa memilih Project atau key Jira Task lain.
 */
export function filterEnabled(input: { patSaved: boolean | null }): boolean {
  return input.patSaved === true;
}

/** Masukan pencarian grafik: satu halaman 100 tiket terbaru. */
export function chartSearchInput(jql: string): { jql: string; startAt: number; maxResults: number } {
  return { jql, startAt: 0, maxResults: CHART_ISSUE_LIMIT };
}

/**
 * Catatan "grafik memakai 100 tiket terbaru" hanya tampil bila tiket yang cocok (total dari
 * searchIssues) lebih banyak dari yang dipakai grafik (Requirement 7.5).
 */
export function showChartLimitNote(total: number, limit: number = CHART_ISSUE_LIMIT): boolean {
  return total > limit;
}

/**
 * Token permintaan: `next()` memulai permintaan baru dan mengembalikan tokennya, `isCurrent(t)`
 * true hanya untuk token terbaru. Respons dengan token lama diabaikan.
 */
export function createRequestToken(): { next: () => number; isCurrent: (token: number) => boolean } {
  let current = 0;
  return {
    next: () => {
      current += 1;
      return current;
    },
    isCurrent: (token) => token === current,
  };
}
