// Port PDF untuk Preview dan Export SC Page (Phase 12).
// Satu-satunya modul yang mengimpor expo-print, lewat require lambat di loadPrint(): build tanpa modul native
// (Expo Go, atau APK lama yang belum dibangun ulang dengan -Clean) tetap berjalan dan mendapat galat pdf_unavailable.
// Operasi berkas memakai expoPdfFs di expoAdapters.ts; intent VIEW memakai openPdfIntent di openApp.ts.
import { expoPdfFs, type PdfDownloadRequest, type PdfDownloadResult, type SafSaveResult } from './expoAdapters';
import { openPdfIntent } from './openApp';

export const PDF_UNAVAILABLE = 'pdf_unavailable';
export const PDF_MIME = 'application/pdf';

export type PdfPort = {
  printToFile(html: string, size: { width: number; height: number }): Promise<string>;
  readBase64(uri: string, opts?: { position: number; length: number }): Promise<string>;
  move(from: string, to: string): Promise<void>;
  ensureDir(uri: string): Promise<void>;
  remove(uri: string): Promise<void>; // hanya di dalam cacheDirectory
  download(req: PdfDownloadRequest): Promise<PdfDownloadResult>;
  saveViaSaf(uri: string, fileName: string): Promise<SafSaveResult>;
  openPdf(uri: string): Promise<boolean>;
  cacheRoot(): string | null;
};

export type PrintModule = { printToFileAsync: (o: object) => Promise<{ uri: string }> };

/** Muat expo-print secara lambat. Modul tidak ada atau bentuknya tidak sesuai mengembalikan null. */
export function loadPrint(): PrintModule | null {
  try {
    const mod = require('expo-print');
    return mod && typeof mod.printToFileAsync === 'function' ? (mod as PrintModule) : null;
  } catch {
    return null;
  }
}

/** Bagian expoPdfFs yang dipakai port; disuntikkan agar tes dapat memakai tiruan. */
export type PdfFs = Pick<
  typeof expoPdfFs,
  'cacheDirectory' | 'readBase64' | 'move' | 'ensureDir' | 'removeInCache' | 'downloadWithTimeout' | 'safCreateAndWrite' | 'contentUriOf'
>;

export function createPdfPort(deps: {
  loadPrint: () => PrintModule | null;
  fs: PdfFs;
  openIntent: (contentUri: string) => Promise<boolean>;
}): PdfPort {
  const { fs } = deps;
  return {
    async printToFile(html, size) {
      const print = deps.loadPrint();
      if (!print) throw new Error(PDF_UNAVAILABLE);
      const res = await print.printToFileAsync({ html, width: size.width, height: size.height });
      if (!res || typeof res.uri !== 'string' || res.uri === '') throw new Error('print_failed');
      return res.uri;
    },
    readBase64: (uri, opts) => fs.readBase64(uri, opts),
    move: (from, to) => fs.move(from, to),
    ensureDir: (uri) => fs.ensureDir(uri),
    remove: (uri) => fs.removeInCache(uri),
    download: (req) => fs.downloadWithTimeout(req),
    async saveViaSaf(uri, fileName) {
      // SAF menambahkan ekstensi dari mimeType, jadi ".pdf" dibuang dari nama.
      const base = fileName.replace(/\.pdf$/i, '').trim() || 'SC';
      return fs.safCreateAndWrite(base, PDF_MIME, () => fs.readBase64(uri));
    },
    async openPdf(uri) {
      try {
        const contentUri = await fs.contentUriOf(uri);
        return await deps.openIntent(contentUri);
      } catch {
        return false;
      }
    },
    cacheRoot: () => fs.cacheDirectory(),
  };
}

export const expoPdfPort: PdfPort = createPdfPort({
  loadPrint,
  fs: expoPdfFs,
  openIntent: (contentUri) => openPdfIntent(contentUri),
});
