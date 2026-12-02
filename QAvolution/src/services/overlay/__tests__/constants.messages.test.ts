import { OVERLAY_LIMITS } from '../../../constants/overlay';
import { OverlayMessages } from '../messages';
import { createEvidenceStorage, EVIDENCE_MESSAGES, isEvidencePath, EvidenceFs } from '../../evidenceStorage';

describe('OVERLAY_LIMITS (R8.1)', () => {
  it('recordMaxMs adalah 5 menit (300000 ms)', () => {
    expect(OVERLAY_LIMITS.recordMaxMs).toBe(300000);
  });
});

describe('OverlayMessages (teks persis sesuai requirements.md)', () => {
  it.each([
    ['R1.2', 'overlayPermissionExplanation', 'QAvolution memerlukan izin tampil di atas aplikasi lain untuk menampilkan kontrol pengujian.'],
    ['R2.1', 'overlayPermissionDenied', 'Izin overlay ditolak. Run dilanjutkan tanpa kontrol melayang.'],
    ['R5.3', 'recordingStatus', 'Merekam'],
    ['R7.2', 'recordingPartial', 'Perekaman terhenti. Video tersimpan sebagian.'],
    ['R8.3', 'lowStorage', 'Ruang penyimpanan hampir penuh.'],
    ['R10.1', 'sensitiveWarning', 'Pastikan tidak ada data sensitif yang terekam'],
    ['R11.1', 'consentDenied', 'Izin perekaman layar ditolak.'],
    ['R11.2', 'projectionFailed', 'Perekaman layar gagal dimulai.'],
    ['R11.3', 'screenshotFailed', 'Screenshot gagal diambil.'],
    ['R12.2', 'expoGoSkip', 'Fitur overlay dan perekaman hanya tersedia di APK.'],
  ] as const)('%s: %s', (_req, key, text) => {
    expect(OverlayMessages[key]).toBe(text);
  });

  it('label tombol rekam R5.1', () => {
    expect(OverlayMessages.recordStart).toBe('Rekam');
    expect(OverlayMessages.recordStop).toBe('Stop');
  });
});

describe('isEvidencePath contoh', () => {
  const root = 'file:///data/user/0/app/files/';

  it('menerima path di dalam evidence/', () => {
    expect(isEvidencePath(`${root}evidence/OVL-1-1.jpg`, root)).toBe(true);
    expect(isEvidencePath(`${root}evidence/OVL-1-1.jpg`, root.slice(0, -1))).toBe(true);
  });

  it.each([
    ['di luar evidence', `${root}other/a.jpg`],
    ['segmen ..', `${root}evidence/../secret.jpg`],
    ['direktori lain', 'file:///sdcard/evidence/a.jpg'],
    ['tanpa slash setelah evidence', `${root}evidence-x/a.jpg`],
  ])('menolak %s', (_n, uri) => {
    expect(isEvidencePath(uri, root)).toBe(false);
  });

  it('menolak bila documentDirectory null', () => {
    expect(isEvidencePath(`${root}evidence/a.jpg`, null)).toBe(false);
  });
});

describe('registerExisting contoh', () => {
  const root = 'file:///docs/';
  function makeFs(existsResult: boolean | Error) {
    const fs: EvidenceFs = {
      documentDirectory: root,
      makeDirectory: jest.fn(async () => {}),
      copy: jest.fn(async () => {}),
      delete: jest.fn(async () => {}),
      exists: jest.fn(async () => {
        if (existsResult instanceof Error) throw existsResult;
        return existsResult;
      }),
    };
    return fs;
  }

  it('ok bila path valid dan file ada', async () => {
    const fs = makeFs(true);
    const uri = `${root}evidence/a.jpg`;
    await expect(createEvidenceStorage(fs, () => 'x').registerExisting(uri)).resolves.toEqual({ ok: true, uri });
  });

  it('notFound bila file tidak ada', async () => {
    const fs = makeFs(false);
    await expect(createEvidenceStorage(fs, () => 'x').registerExisting(`${root}evidence/a.jpg`)).resolves.toEqual({
      ok: false,
      message: EVIDENCE_MESSAGES.notFound,
    });
  });

  it('invalidPath tanpa menyentuh file system', async () => {
    const fs = makeFs(true);
    const r = await createEvidenceStorage(fs, () => 'x').registerExisting(`${root}evidence/../x.jpg`);
    expect(r).toEqual({ ok: false, message: EVIDENCE_MESSAGES.invalidPath });
    expect(fs.exists).not.toHaveBeenCalled();
    expect(fs.copy).not.toHaveBeenCalled();
  });
});
