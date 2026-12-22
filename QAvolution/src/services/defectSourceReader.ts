// Logika baca sumber defect yang dipakai bersama oleh DefectInfoStep (wizard lama) dan DefectGenerateStep
// (Requirement 38): memilih berkas CSV (dengan nama berkas), mengambil teks dari link spreadsheet, dan
// mengubah teks CSV menjadi baris impor. Modul murni: port diberikan dari luar, tanpa import expo.
import { detectDelimiter, parseCsv } from '../utils/csvParser';
import { mapDefectRows, type ImportedDefect } from '../utils/defectImport';
import { parseSpreadsheetLink } from '../utils/spreadsheetLink';
import { pickCsvText, type CsvPickerPort } from './csvFilePicker';
import { fetchSpreadsheetCsv, type FetchLike } from './spreadsheetFetch';

export type PickedCsvFile =
  | { kind: 'cancelled' }
  | { kind: 'failed'; message: string }
  | { kind: 'picked'; name: string | null; text: string };

/** Membuka pemilih CSV dan membaca teksnya saat itu juga. XLSX ditolak dengan pesan pemilih. */
export async function pickCsvFile(base: CsvPickerPort): Promise<PickedCsvFile> {
  // Port yang sama, hanya mencatat nama berkas untuk ditampilkan.
  let pickedName: string | null = null;
  const port: CsvPickerPort = {
    ...base,
    pick: async () => {
      const asset = await base.pick();
      if (!asset.canceled) pickedName = asset.name;
      return asset;
    },
  };
  const picked = await pickCsvText(port);
  if (picked.kind === 'cancelled') return { kind: 'cancelled' };
  if (picked.kind !== 'picked') return { kind: 'failed', message: picked.message };
  return { kind: 'picked', name: pickedName, text: picked.text };
}

/** Teks CSV dari link spreadsheet Google (diambil saat dipanggil). */
export async function fetchLinkText(
  link: string,
  fetchImpl?: FetchLike,
): Promise<{ ok: true; text: string } | { ok: false; message: string }> {
  const parsed = parseSpreadsheetLink(link);
  if (!parsed.ok) return { ok: false, message: parsed.message };
  const fetched = await fetchSpreadsheetCsv(parsed.link, fetchImpl);
  return fetched.ok ? { ok: true, text: fetched.text } : { ok: false, message: fetched.message };
}

export type ReadImportedResult =
  | { ok: true; drafts: ImportedDefect[]; skipped: number }
  | { ok: false; message: string };

/**
 * Teks CSV menjadi baris impor. Baris bertanggal tidak valid tetap masuk (keepInvalidDates);
 * `skipped` hanya menghitung baris tanpa Descriptions.
 */
export function readImportedDefects(text: string): ReadImportedResult {
  const parsed = parseCsv(text, detectDelimiter(text));
  if (!parsed.ok) return { ok: false, message: parsed.message };
  const mapped = mapDefectRows(parsed.rows, { keepInvalidDates: true });
  if (!mapped.ok) return { ok: false, message: mapped.message };
  return { ok: true, drafts: mapped.drafts, skipped: mapped.skipped };
}
