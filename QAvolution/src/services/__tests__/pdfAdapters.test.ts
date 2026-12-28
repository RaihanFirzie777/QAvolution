// Phase 12 task 44.8: PdfPort dengan modul expo-print, Storage Access Framework, dan intent tiruan
// (Requirement 36.2, 36.10, 38.3, 38.5, 38.6, 38.7, 40.5).
import { readFileSync, readdirSync } from 'fs';
import { join, relative, sep } from 'path';
import { createPdfPort, expoPdfPort, loadPrint, PDF_UNAVAILABLE } from '../pdfAdapters';
import { expoPdfFs } from '../expoAdapters';
import { FLAG_GRANT_READ_URI_PERMISSION, loadViewIntentLauncher, openPdfIntent } from '../openApp';
import { PDF_PAGE_SIZE } from '../../utils/scPdfHtml';

jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///data/user/0/app/cache/',
  readAsStringAsync: jest.fn(),
  getContentUriAsync: jest.fn(),
  deleteAsync: jest.fn(),
  moveAsync: jest.fn(),
  makeDirectoryAsync: jest.fn(),
  StorageAccessFramework: {
    requestDirectoryPermissionsAsync: jest.fn(),
    createFileAsync: jest.fn(),
    writeAsStringAsync: jest.fn(),
  },
}));
jest.mock('expo-print', () => ({ printToFileAsync: jest.fn() }));
jest.mock('expo-intent-launcher', () => ({ startActivityAsync: jest.fn(), openApplication: jest.fn() }));

type MockFs = {
  readAsStringAsync: jest.Mock;
  getContentUriAsync: jest.Mock;
  deleteAsync: jest.Mock;
  StorageAccessFramework: {
    requestDirectoryPermissionsAsync: jest.Mock;
    createFileAsync: jest.Mock;
    writeAsStringAsync: jest.Mock;
  };
};

const FS = jest.requireMock<MockFs>('expo-file-system/legacy');
const SAF = FS.StorageAccessFramework;
const PRINT = jest.requireMock<{ printToFileAsync: jest.Mock }>('expo-print');
const INTENT = jest.requireMock<{ startActivityAsync: jest.Mock }>('expo-intent-launcher');

const CACHE = 'file:///data/user/0/app/cache/';
const PDF_URI = `${CACHE}sc-export/SC - Login.pdf`;
const PDF_BASE64 = 'JVBERi0xLjQKJcfs';
const DIR_URI = 'content://com.android.externalstorage.documents/tree/primary%3ADownload';
const DOC_URI = `${DIR_URI}/document/primary%3ADownload%2FSC%20-%20Login.pdf`;
const CONTENT_URI = 'content://com.qavolution.app.FileSystemFileProvider/cache/sc-export/SC%20-%20Login.pdf';

beforeEach(() => {
  jest.resetAllMocks();
});

describe('printToFile', () => {
  it('loadPrint mengembalikan modul expo-print bila printToFileAsync tersedia', () => {
    expect(loadPrint()).toBe(PRINT);
  });

  it('meneruskan html, width, dan height ke printToFileAsync dan mengembalikan uri hasil', async () => {
    PRINT.printToFileAsync.mockResolvedValue({ uri: `${CACHE}Print/abc.pdf` });
    const uri = await expoPdfPort.printToFile('<p>x</p>', PDF_PAGE_SIZE);
    expect(uri).toBe(`${CACHE}Print/abc.pdf`);
    expect(PRINT.printToFileAsync).toHaveBeenCalledTimes(1);
    expect(PRINT.printToFileAsync).toHaveBeenCalledWith({ html: '<p>x</p>', width: 595, height: 842 });
  });

  it('modul expo-print tidak ada melempar galat pdf_unavailable', async () => {
    const port = createPdfPort({ loadPrint: () => null, fs: expoPdfFs, openIntent: async () => true });
    await expect(port.printToFile('<p>x</p>', PDF_PAGE_SIZE)).rejects.toThrow(PDF_UNAVAILABLE);
    expect(PRINT.printToFileAsync).not.toHaveBeenCalled();
  });

  it('hasil tanpa uri menjadi galat cetak biasa, bukan pdf_unavailable', async () => {
    const port = createPdfPort({
      loadPrint: () => ({ printToFileAsync: async () => ({ uri: '' }) }),
      fs: expoPdfFs,
      openIntent: async () => true,
    });
    const err = await port.printToFile('<p>x</p>', PDF_PAGE_SIZE).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).not.toBe(PDF_UNAVAILABLE);
  });
});

describe('saveViaSaf', () => {
  it('izin folder diberikan: membuat berkas application/pdf tanpa ".pdf" lalu menulis base64', async () => {
    SAF.requestDirectoryPermissionsAsync.mockResolvedValue({ granted: true, directoryUri: DIR_URI });
    FS.readAsStringAsync.mockResolvedValue(PDF_BASE64);
    SAF.createFileAsync.mockResolvedValue(DOC_URI);
    SAF.writeAsStringAsync.mockResolvedValue(undefined);

    await expect(expoPdfPort.saveViaSaf(PDF_URI, 'SC - Login.pdf')).resolves.toBe('saved');
    expect(FS.readAsStringAsync).toHaveBeenCalledWith(PDF_URI, { encoding: 'base64' });
    expect(SAF.createFileAsync).toHaveBeenCalledWith(DIR_URI, 'SC - Login', 'application/pdf');
    expect(SAF.writeAsStringAsync).toHaveBeenCalledWith(DOC_URI, PDF_BASE64, { encoding: 'base64' });
  });

  it('pemilih folder dibatalkan: cancelled tanpa membaca atau membuat berkas', async () => {
    SAF.requestDirectoryPermissionsAsync.mockResolvedValue({ granted: false });
    await expect(expoPdfPort.saveViaSaf(PDF_URI, 'SC - Login.pdf')).resolves.toBe('cancelled');
    expect(FS.readAsStringAsync).not.toHaveBeenCalled();
    expect(SAF.createFileAsync).not.toHaveBeenCalled();
    expect(SAF.writeAsStringAsync).not.toHaveBeenCalled();
  });

  it('tulis gagal menjadi failed tanpa melempar', async () => {
    SAF.requestDirectoryPermissionsAsync.mockResolvedValue({ granted: true, directoryUri: DIR_URI });
    FS.readAsStringAsync.mockResolvedValue(PDF_BASE64);
    SAF.createFileAsync.mockResolvedValue(DOC_URI);
    SAF.writeAsStringAsync.mockRejectedValue(new Error('EACCES'));
    await expect(expoPdfPort.saveViaSaf(PDF_URI, 'SC - Login.pdf')).resolves.toBe('failed');
  });

  it('buat berkas atau baca PDF gagal juga menjadi failed', async () => {
    SAF.requestDirectoryPermissionsAsync.mockResolvedValue({ granted: true, directoryUri: DIR_URI });
    FS.readAsStringAsync.mockResolvedValue(PDF_BASE64);
    SAF.createFileAsync.mockRejectedValue(new Error('no space'));
    await expect(expoPdfPort.saveViaSaf(PDF_URI, 'SC - Login.pdf')).resolves.toBe('failed');

    FS.readAsStringAsync.mockRejectedValue(new Error('ENOENT'));
    await expect(expoPdfPort.saveViaSaf(PDF_URI, 'SC - Login.pdf')).resolves.toBe('failed');
  });
});

describe('openPdfIntent', () => {
  it('memanggil intent VIEW dengan type application/pdf dan flags 1', async () => {
    const startActivityAsync = jest.fn().mockResolvedValue({ resultCode: 0 });
    await expect(openPdfIntent(CONTENT_URI, () => ({ startActivityAsync }))).resolves.toBe(true);
    expect(FLAG_GRANT_READ_URI_PERMISSION).toBe(1);
    expect(startActivityAsync).toHaveBeenCalledWith('android.intent.action.VIEW', {
      data: CONTENT_URI,
      type: 'application/pdf',
      flags: 1,
    });
  });

  it('tanpa aplikasi PDF (ActivityNotFoundException) mengembalikan false', async () => {
    const startActivityAsync = jest.fn().mockRejectedValue(new Error('No Activity found to handle Intent'));
    await expect(openPdfIntent(CONTENT_URI, () => ({ startActivityAsync }))).resolves.toBe(false);
  });

  it('modul intent tidak ada atau uri kosong mengembalikan false', async () => {
    await expect(openPdfIntent(CONTENT_URI, () => null)).resolves.toBe(false);
    const getLauncher = jest.fn(() => ({ startActivityAsync: jest.fn() }));
    await expect(openPdfIntent('', getLauncher)).resolves.toBe(false);
    expect(getLauncher).not.toHaveBeenCalled();
  });

  it('loadViewIntentLauncher memuat expo-intent-launcher', () => {
    expect(loadViewIntentLauncher()).toBe(INTENT);
  });
});

describe('openPdf dan remove lewat expoPdfPort', () => {
  it('openPdf memakai content uri lalu intent VIEW', async () => {
    FS.getContentUriAsync.mockResolvedValue(CONTENT_URI);
    INTENT.startActivityAsync.mockResolvedValue({ resultCode: 0 });
    await expect(expoPdfPort.openPdf(PDF_URI)).resolves.toBe(true);
    expect(FS.getContentUriAsync).toHaveBeenCalledWith(PDF_URI);
    expect(INTENT.startActivityAsync).toHaveBeenCalledWith('android.intent.action.VIEW', {
      data: CONTENT_URI,
      type: 'application/pdf',
      flags: 1,
    });
  });

  it('openPdf tanpa aplikasi PDF atau content uri gagal mengembalikan false', async () => {
    FS.getContentUriAsync.mockResolvedValue(CONTENT_URI);
    INTENT.startActivityAsync.mockRejectedValue(new Error('No Activity found'));
    await expect(expoPdfPort.openPdf(PDF_URI)).resolves.toBe(false);

    INTENT.startActivityAsync.mockClear();
    FS.getContentUriAsync.mockRejectedValue(new Error('not a file'));
    await expect(expoPdfPort.openPdf(PDF_URI)).resolves.toBe(false);
    expect(INTENT.startActivityAsync).not.toHaveBeenCalled();
  });

  it('remove hanya menghapus jalur di dalam cacheDirectory', async () => {
    FS.deleteAsync.mockResolvedValue(undefined);
    await expoPdfPort.remove('file:///data/user/0/app/files/evidence/a.jpg');
    await expoPdfPort.remove(CACHE);
    await expoPdfPort.remove(`${CACHE}../files/x.pdf`);
    expect(FS.deleteAsync).not.toHaveBeenCalled();

    await expoPdfPort.remove(`${CACHE}sc-export/`);
    expect(FS.deleteAsync).toHaveBeenCalledWith(`${CACHE}sc-export/`, { idempotent: true });
  });
});

describe('pengimpor modul native (tes sumber)', () => {
  const SRC = join(__dirname, '..', '..');

  function sourceFiles(dir: string): string[] {
    const out: string[] = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
        out.push(...sourceFiles(join(dir, entry.name)));
      } else if (/\.tsx?$/.test(entry.name)) {
        out.push(join(dir, entry.name));
      }
    }
    return out;
  }

  /** import ... from 'm', import 'm', import('m'), require('m'), export ... from 'm' dengan literal persis. */
  function importers(moduleName: string): string[] {
    const q = moduleName.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    const re = new RegExp(`(?:\\bfrom\\s*|\\bimport\\s*\\(\\s*|\\bimport\\s+|\\brequire\\s*\\(\\s*)(['"\`])${q}\\1`);
    return files
      .filter((f) => re.test(readFileSync(f, 'utf8')))
      .map((f) => relative(SRC, f).split(sep).join('/'))
      .sort();
  }

  const files = sourceFiles(SRC);

  it('menelusuri berkas .ts dan .tsx di src tanpa __tests__', () => {
    const rel = files.map((f) => relative(SRC, f).split(sep).join('/'));
    expect(rel).toContain('services/pdfAdapters.ts');
    expect(rel).toContain('services/expoAdapters.ts');
    expect(rel.some((f) => f.endsWith('.tsx'))).toBe(true);
    expect(rel.some((f) => f.includes('__tests__'))).toBe(false);
  });

  it('expo-print hanya diimpor services/pdfAdapters.ts', () => {
    expect(importers('expo-print')).toEqual(['services/pdfAdapters.ts']);
  });

  it('expo-file-system/legacy hanya diimpor services/expoAdapters.ts', () => {
    expect(importers('expo-file-system/legacy')).toEqual(['services/expoAdapters.ts']);
  });
});
