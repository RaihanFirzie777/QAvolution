// Phase 10 Part 3: aturan murni bersama untuk impor dan lampiran defect, dipakai langkah Info
// (pesan galat impor) dan langkah Kirim (unduhan Screen Capture dari URL) Defect_Wizard.
// Requirement 4.5, 6.5. Tanpa React, tanpa import native, tanpa jaringan.
import { DEFECT_IMPORT_MESSAGES } from './defectImport';

/** URL Screen Capture yang boleh diunduh: hanya http atau https. */
export function isDownloadableUrl(url: string | null): url is string {
  return typeof url === 'string' && /^https?:\/\/\S+$/i.test(url.trim());
}

/** Hasil unduhan dari adapter (services/expoAdapters.ts). */
export type ScreenshotDownload = { status: number; uri: string; contentType: string | null };

/** Port unduh gambar ke cache. Adapter Expo tipis; tes memakai objek palsu. */
export type ScreenshotDownloadPort = {
  download(url: string): Promise<ScreenshotDownload>;
  remove(uri: string): Promise<void>;
};

/** Unduhan dipakai sebagai lampiran bila status 2xx dan isinya bukan halaman HTML atau teks. */
export function isUsableDownload(d: ScreenshotDownload): boolean {
  if (d.status < 200 || d.status > 299 || d.uri === '') return false;
  const ct = (d.contentType ?? '').split(';')[0].trim().toLowerCase();
  return !(ct.startsWith('text/') || ct.includes('html') || ct.includes('json'));
}

/** MIME lampiran: Content-Type gambar dari unduhan bila ada, selain itu dari ekstensi URL. */
export function downloadMimeType(d: ScreenshotDownload, fallback: string): string {
  const ct = (d.contentType ?? '').split(';')[0].trim().toLowerCase();
  return ct.startsWith('image/') ? ct : fallback;
}

export type DefectImportMessageKey =
  | 'defect.import.missingDescriptions'
  | 'defect.import.badDetected'
  | 'defect.import.badClosed';

/** Kunci i18n untuk pesan utils/defectImport. null untuk pesan lain (ditampilkan lewat tm). */
export function defectImportMessageKey(message: string): DefectImportMessageKey | null {
  if (message === DEFECT_IMPORT_MESSAGES.missingDescriptions) return 'defect.import.missingDescriptions';
  if (message === DEFECT_IMPORT_MESSAGES.badDetected) return 'defect.import.badDetected';
  if (message === DEFECT_IMPORT_MESSAGES.badClosed) return 'defect.import.badClosed';
  return null;
}
