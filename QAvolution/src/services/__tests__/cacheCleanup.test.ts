// Perbaikan temuan keamanan data lokal: salinan sementara di cache dihapus setelah dipakai.
// Phase 12 task 47.1: removeInCache, clearExportCache (Cache_Export), dan fetcher.cleanup() (Cache_Preview)
// dengan expo-file-system/legacy tiruan, plus tes sumber pembersih saat unmount (Requirement 33.13, 40.1, 40.2).
import { readFileSync } from 'fs';
import { join } from 'path';
import { CONFLUENCE_ALLOWED_HOST_SUFFIXES } from '../../constants/config';
import { createConfluenceAttachmentFetcher, type CacheDownloadPort } from '../confluenceAttachments';
import { pickCsvText, type CsvPickerPort } from '../csvFilePicker';
import { createEvidenceStorage, isCachePath, type EvidenceFs } from '../evidenceStorage';
import { removeInCache, scPreviewDir } from '../expoAdapters';
import { expoPdfPort } from '../pdfAdapters';
import { clearExportCache } from '../scPdfExport';

jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///data/user/0/app/cache/',
  documentDirectory: 'file:///data/user/0/app/files/',
  deleteAsync: jest.fn(),
}));

const FS = jest.requireMock<{ deleteAsync: jest.Mock }>('expo-file-system/legacy');

const DOCS = 'file:///data/user/0/app/files/';
const CACHE = 'file:///data/user/0/app/cache/';

function makeFs(over: Partial<EvidenceFs> = {}) {
  const calls: string[] = [];
  const fs: EvidenceFs = {
    documentDirectory: DOCS,
    cacheDirectory: CACHE,
    makeDirectory: async (uri) => void calls.push(`mkdir:${uri}`),
    copy: async (from, to) => void calls.push(`copy:${from}->${to}`),
    delete: async (uri) => void calls.push(`delete:${uri}`),
    exists: async () => true,
    ...over,
  };
  return { fs, calls };
}

describe('isCachePath', () => {
  it('benar hanya untuk berkas di dalam folder cache', () => {
    expect(isCachePath(`${CACHE}ImagePicker/a.jpg`, CACHE)).toBe(true);
    expect(isCachePath(`${CACHE}ImagePicker/a.jpg`, CACHE.slice(0, -1))).toBe(true); // tanpa garis miring akhir
  });

  it('salah untuk folder cache itu sendiri, berkas di luar cache, dan jalur dengan ".."', () => {
    expect(isCachePath(CACHE, CACHE)).toBe(false);
    expect(isCachePath('file:///storage/emulated/0/DCIM/photo.jpg', CACHE)).toBe(false);
    expect(isCachePath(`${DOCS}evidence/x.jpg`, CACHE)).toBe(false);
    expect(isCachePath(`${CACHE}../files/evidence/x.jpg`, CACHE)).toBe(false);
    expect(isCachePath('file:///data/user/0/app/cachefake/a.jpg', CACHE)).toBe(false); // awalan mirip
  });

  it('salah bila folder cache tidak diketahui', () => {
    expect(isCachePath(`${CACHE}a.jpg`, null)).toBe(false);
    expect(isCachePath(`${CACHE}a.jpg`, undefined)).toBe(false);
    expect(isCachePath(`${CACHE}a.jpg`, '')).toBe(false);
  });
});

describe('importMedia menghapus salinan cache', () => {
  it('berkas sumber di cache dihapus setelah evidence disalin', async () => {
    const { fs, calls } = makeFs();
    const out = await createEvidenceStorage(fs, () => 'EV1').importMedia(`${CACHE}ImagePicker/cam.jpg`, 'image');
    expect(out).toEqual({ ok: true, uri: `${DOCS}evidence/EV1.jpg` });
    const copyIdx = calls.findIndex((c) => c.startsWith('copy:'));
    const delIdx = calls.indexOf(`delete:${CACHE}ImagePicker/cam.jpg`);
    expect(copyIdx).toBeGreaterThan(-1);
    expect(delIdx).toBeGreaterThan(copyIdx); // hapus hanya sesudah salin berhasil
  });

  it('berkas sumber di luar cache (mis. foto asli di galeri) tidak pernah dihapus', async () => {
    const { fs, calls } = makeFs();
    await createEvidenceStorage(fs, () => 'EV2').importMedia('file:///storage/emulated/0/DCIM/Camera/a.jpg', 'image');
    expect(calls.filter((c) => c.startsWith('delete:'))).toEqual([]);
  });

  it('tanpa cacheDirectory (port lama) tidak ada yang dihapus', async () => {
    const { fs, calls } = makeFs({ cacheDirectory: undefined });
    await createEvidenceStorage(fs, () => 'EV3').importMedia(`${CACHE}ImagePicker/cam.jpg`, 'image');
    expect(calls.filter((c) => c.startsWith('delete:'))).toEqual([]);
  });

  it('salin gagal: berkas sumber tidak dihapus dan hasil gagal', async () => {
    const { fs, calls } = makeFs({
      copy: async () => {
        throw new Error('disk penuh');
      },
    });
    const out = await createEvidenceStorage(fs, () => 'EV4').importMedia(`${CACHE}ImagePicker/cam.jpg`, 'image');
    expect(out.ok).toBe(false);
    expect(calls.filter((c) => c.startsWith('delete:'))).toEqual([]);
  });

  it('hapus salinan gagal: impor tetap berhasil', async () => {
    const { fs } = makeFs({
      delete: async () => {
        throw new Error('terkunci');
      },
    });
    const out = await createEvidenceStorage(fs, () => 'EV5').importMedia(`${CACHE}ImagePicker/cam.jpg`, 'image');
    expect(out).toEqual({ ok: true, uri: `${DOCS}evidence/EV5.jpg` });
  });
});

describe('pickCsvText menghapus salinan CSV', () => {
  function csvPort(over: Partial<CsvPickerPort> = {}, name = 'data.csv', mimeType: string | null = 'text/csv') {
    const removed: string[] = [];
    const port: CsvPickerPort = {
      pick: async () => ({ canceled: false, uri: `${CACHE}DocumentPicker/${name}`, name, mimeType }),
      readText: async () => 'a,b\n1,2\n',
      remove: async (uri) => void removed.push(uri),
      ...over,
    };
    return { port, removed };
  }

  it('dihapus setelah dibaca', async () => {
    const { port, removed } = csvPort();
    const out = await pickCsvText(port);
    expect(out).toEqual({ kind: 'picked', text: 'a,b\n1,2\n' });
    expect(removed).toEqual([`${CACHE}DocumentPicker/data.csv`]);
  });

  it('dihapus juga saat baca gagal dan saat format ditolak', async () => {
    const failing = csvPort({
      readText: async () => {
        throw new Error('x');
      },
    });
    expect((await pickCsvText(failing.port)).kind).toBe('unreadable');
    expect(failing.removed).toHaveLength(1);

    const xlsx = csvPort({}, 'data.xlsx', 'application/vnd.ms-excel');
    expect((await pickCsvText(xlsx.port)).kind).toBe('unsupported');
    expect(xlsx.removed).toHaveLength(1);

    const other = csvPort({}, 'data.pdf', 'application/pdf');
    expect((await pickCsvText(other.port)).kind).toBe('unsupported');
    expect(other.removed).toHaveLength(1);
  });

  it('dibatalkan: tidak ada yang dihapus', async () => {
    const { port, removed } = csvPort({ pick: async () => ({ canceled: true }) });
    expect((await pickCsvText(port)).kind).toBe('cancelled');
    expect(removed).toEqual([]);
  });

  it('remove yang melempar tidak mengubah hasil, dan port tanpa remove tetap berjalan', async () => {
    const throwing = csvPort({
      remove: async () => {
        throw new Error('x');
      },
    });
    expect(await pickCsvText(throwing.port)).toEqual({ kind: 'picked', text: 'a,b\n1,2\n' });
    const { port } = csvPort();
    delete (port as { remove?: unknown }).remove;
    expect((await pickCsvText(port)).kind).toBe('picked');
  });
});

describe('removeInCache (expo-file-system/legacy tiruan)', () => {
  beforeEach(() => {
    FS.deleteAsync.mockReset();
    FS.deleteAsync.mockResolvedValue(undefined);
  });

  it('menolak jalur di luar cache, folder cache itu sendiri, dan jalur dengan ".."', async () => {
    const rejected = [
      `${DOCS}evidence/x.jpg`,
      'file:///storage/emulated/0/DCIM/photo.jpg',
      'file:///data/user/0/app/cachefake/a.jpg',
      CACHE,
      CACHE.slice(0, -1),
      `${CACHE}..`,
      `${CACHE}../files/evidence/x.jpg`,
      `${CACHE}sc-preview/123/../../files/`,
      `${CACHE}sc-export\\..\\..\\files`,
      '',
    ];
    for (const uri of rejected) await removeInCache(uri);
    expect(FS.deleteAsync).not.toHaveBeenCalled();
  });

  it('menghapus (idempotent) jalur di dalam cache', async () => {
    await removeInCache(`${CACHE}sc-preview/123/`);
    expect(FS.deleteAsync).toHaveBeenCalledTimes(1);
    expect(FS.deleteAsync).toHaveBeenCalledWith(`${CACHE}sc-preview/123/`, { idempotent: true });
  });
});

describe('clearExportCache menghapus Cache_Export', () => {
  beforeEach(() => {
    FS.deleteAsync.mockReset();
    FS.deleteAsync.mockResolvedValue(undefined);
  });

  it('hanya cache/sc-export/ yang dihapus, lewat expoPdfPort', async () => {
    await clearExportCache(expoPdfPort);
    expect(FS.deleteAsync).toHaveBeenCalledTimes(1);
    expect(FS.deleteAsync).toHaveBeenCalledWith(`${CACHE}sc-export/`, { idempotent: true });
  });

  it('hapus gagal tidak melempar', async () => {
    FS.deleteAsync.mockRejectedValue(new Error('terkunci'));
    await expect(clearExportCache(expoPdfPort)).resolves.toBeUndefined();
  });
});

describe('fetcher.cleanup() menghapus Cache_Preview', () => {
  beforeEach(() => {
    FS.deleteAsync.mockReset();
    FS.deleteAsync.mockResolvedValue(undefined);
  });

  it('scPreviewDir hanya untuk pageId angka', () => {
    expect(scPreviewDir('12345')).toBe(`${CACHE}sc-preview/12345/`);
    expect(scPreviewDir('')).toBeNull();
    expect(scPreviewDir('12a')).toBeNull();
    expect(scPreviewDir('../1')).toBeNull();
  });

  it('menghapus cache/sc-preview/<pageId>/ dengan removeInCache sebagai removeDir', async () => {
    const dir = scPreviewDir('12345');
    if (dir === null) throw new Error('scPreviewDir null');
    const targets: string[] = [];
    const port: CacheDownloadPort = async (req) => {
      targets.push(req.target);
      return { status: 200, uri: req.target };
    };
    const fetcher = createConfluenceAttachmentFetcher({
      base: 'https://confluence.bri.co.id',
      pageId: '12345',
      auth: { kind: 'pat', token: 'conf-pat-Hk7Qw3Zt' },
      allowedHostSuffixes: CONFLUENCE_ALLOWED_HOST_SUFFIXES,
      dir,
      port,
      removeDir: removeInCache,
    });
    expect(await fetcher.fetch('TC1_Android_1.png')).toEqual({ ok: true, uri: `${dir}TC1_Android_1.png` });
    expect(targets.every((t) => t.startsWith(dir))).toBe(true);
    expect(FS.deleteAsync).not.toHaveBeenCalled();

    await fetcher.cleanup();
    expect(FS.deleteAsync).toHaveBeenCalledTimes(1);
    expect(FS.deleteAsync).toHaveBeenCalledWith(`${CACHE}sc-preview/12345/`, { idempotent: true });
  });
});

describe('pembersih dipanggil saat unmount (tes sumber)', () => {
  const SRC = join(__dirname, '..', '..');
  const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');
  /** Isi fungsi cleanup `return () => { ... }` dari useEffect mount (`}, []);`) yang memuat `marker`. */
  function unmountCleanup(src: string, marker: string): string {
    const re = /useEffect\(\(\) => \{([\s\S]*?)\n {2}\}, \[\]\);/g;
    for (const m of src.matchAll(re)) {
      const body = m[1];
      const ret = body.indexOf('return () => {');
      if (ret >= 0 && body.slice(ret).includes(marker)) return body.slice(ret);
    }
    return '';
  }

  it('ScPreviewScreen memanggil fetcher.cleanup() saat unmount', () => {
    const cleanup = unmountCleanup(read('screens/ScPreviewScreen.tsx'), 'fetcher.cleanup()');
    expect(cleanup).toContain('fetcherRef.current = null;');
    expect(cleanup).toContain('if (fetcher) void fetcher.cleanup();');
  });

  it('ScExportScreen memanggil clearExportCache(expoPdfPort) saat unmount', () => {
    const src = read('screens/ScExportScreen.tsx');
    expect(src).toMatch(/import \{[^}]*\bexpoPdfPort\b[^}]*\} from '\.\.\/services\/pdfAdapters';/);
    expect(unmountCleanup(src, 'clearExportCache')).toContain('void clearExportCache(expoPdfPort);');
  });

  it('fetcher Versi_Confluence memakai scPreviewDir dan removeInCache', () => {
    const store = read('store/StoreProvider.tsx');
    expect(store).toContain('scPreviewDir(');
    expect(store).toContain('removeDir: removeInCache,');
  });
});
