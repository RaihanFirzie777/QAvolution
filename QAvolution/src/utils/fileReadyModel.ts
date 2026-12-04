// Phase 8, Requirement 20.1 dan 20.2 (kartu "File siap", R7).
// Modul murni: tanpa React, tanpa i18n. Teks yang butuh terjemahan dipilih di komponen.

import type { ImportSummary } from './scenarioImport';

/** Sumber yang berhasil dibaca. Berkas CSV bisa tidak punya nama (null). */
export type FileReadySource =
  | { kind: 'file'; fileName: string | null }
  | { kind: 'link'; gid: string | null };

export type FileReadySummary = {
  /** Nama berkas, atau "Google Sheets" untuk link. Null bila berkas tidak memiliki nama. */
  sourceName: string | null;
  isLink: boolean;
  /** gid tab Sheets. Null bila link tidak memuat gid atau sumbernya berkas. */
  gid: string | null;
  /** Jumlah baris data yang terbaca parser: diimpor, dilewati, dan ditolak. */
  rowCount: number;
};

export const GOOGLE_SHEETS_LABEL = 'Google Sheets';

/**
 * Ringkasan kartu "File siap". Nama berkas diambil apa adanya, tanpa spasi di ujung.
 * Jumlah baris data sama dengan total diimpor, dilewati, dan ditolak, karena setiap baris data
 * masuk tepat satu kategori.
 */
export function fileReadySummary(source: FileReadySource, summary: ImportSummary): FileReadySummary {
  const rowCount = summary.imported + summary.skipped + summary.rejected;
  if (source.kind === 'link') {
    return { sourceName: GOOGLE_SHEETS_LABEL, isLink: true, gid: source.gid, rowCount };
  }
  const name = source.fileName?.trim() ?? '';
  return { sourceName: name.length > 0 ? name : null, isLink: false, gid: null, rowCount };
}
