// Perbaikan temuan keamanan data lokal: salinan sementara di cache dihapus setelah dipakai.
import { pickCsvText, type CsvPickerPort } from '../csvFilePicker';
import { createEvidenceStorage, isCachePath, type EvidenceFs } from '../evidenceStorage';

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
