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
 * Status halaman versi Defect_Group (revisi, task 8.3):
 * - `checking`: PAT Jira sedang dibaca dari penyimpanan.
 * - `noPat`: PAT Jira belum tersimpan (Requirement 1.4).
 * - `empty`: belum ada Defect_Group bertiket; grafik dan tabel menampilkan pesan Requirement 2.2
 *   tanpa memanggil Jira (Requirement 13.3).
 * - `ready`: grafik dan tabel boleh memanggil Jira.
 */
export type DefectGroupPageStatus = 'checking' | 'noPat' | 'empty' | 'ready';

/** `patSaved` null berarti masih dibaca. PAT diperiksa lebih dulu karena tanpa PAT Jira tidak dipanggil. */
export function defectGroupPageStatus(patSaved: boolean | null, hasTicketedGroup: boolean): DefectGroupPageStatus {
  if (patSaved === null) return 'checking';
  if (!patSaved) return 'noPat';
  if (!hasTicketedGroup) return 'empty';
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

/** Masukan keputusan tombol Add Filter (Requirement 55, A49). */
export type FilterEnabledInput = {
  /** Grafik dan tabel boleh memanggil Jira (PAT ada dan ada Defect_Group bertiket). */
  querying: boolean;
  /** Pemuatan grafik sudah selesai (berhasil atau gagal). */
  chartLoaded: boolean;
  /** Pemuatan grafik gagal. */
  chartError: boolean;
  /** Jumlah tiket yang cocok dari pencarian grafik. */
  total: number;
  /** Ada filter yang diterapkan. */
  filterActive: boolean;
  /** Ada teks pencarian tabel yang aktif. */
  searchActive: boolean;
};

/**
 * Tombol Add Filter aktif hanya bila ada yang bisa difilter: false tanpa query Jira; false bila pemuatan
 * sukses dengan 0 tiket tanpa filter dan tanpa pencarian; selain itu true (termasuk galat, serta saat
 * filter atau pencarian aktif agar user bisa mengubah atau mereset walau hasil kosong).
 */
export function filterEnabled(input: FilterEnabledInput): boolean {
  if (!input.querying) return false;
  if (input.filterActive || input.searchActive) return true;
  if (input.chartError) return true;
  if (input.chartLoaded && input.total === 0) return false;
  return true;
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
