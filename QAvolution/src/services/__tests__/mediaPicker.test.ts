import { isAllowedEvidenceAsset, PICKER_MESSAGES, pickMedia, pickMediaAll } from '../mediaPicker';
import type { PickerPort, PickSource } from '../mediaPicker';

type LaunchResult = Awaited<ReturnType<PickerPort['launch']>>;

function fakePort(opts: {
  granted?: boolean;
  launch?: LaunchResult;
  permissionThrows?: boolean;
  launchThrows?: boolean;
}) {
  const calls: string[] = [];
  const port: PickerPort = {
    async requestPermission(source: PickSource) {
      calls.push(`permission:${source}`);
      if (opts.permissionThrows) throw new Error('boom');
      return opts.granted ?? true;
    },
    async launch(source: PickSource) {
      calls.push(`launch:${source}`);
      if (opts.launchThrows) throw new Error('boom');
      return opts.launch ?? { canceled: true };
    },
  };
  return { port, calls };
}

describe('pickMedia', () => {
  it.each(['camera', 'gallery'] as const)('returns denied and never launches when %s is refused', async (source) => {
    const { port, calls } = fakePort({ granted: false });
    const result = await pickMedia(port, source);
    expect(result).toEqual({
      status: 'denied',
      message: 'Izin kamera/galeri ditolak. Aktifkan di Pengaturan untuk melampirkan evidence.',
    });
    expect(calls).toEqual([`permission:${source}`]);
  });

  it('requests permission before launching', async () => {
    const { port, calls } = fakePort({ launch: { canceled: false, assets: [{ uri: 'file:///a.jpg', type: 'image' }] } });
    await pickMedia(port, 'camera');
    expect(calls).toEqual(['permission:camera', 'launch:camera']);
  });

  it('returns cancelled when the picker is canceled', async () => {
    const { port } = fakePort({ launch: { canceled: true, assets: [{ uri: 'file:///a.jpg', type: 'image' }] } });
    expect(await pickMedia(port, 'gallery')).toEqual({ status: 'cancelled' });
  });

  it('returns cancelled when there is no asset', async () => {
    expect(await pickMedia(fakePort({ launch: { canceled: false } }).port, 'gallery')).toEqual({ status: 'cancelled' });
    expect(await pickMedia(fakePort({ launch: { canceled: false, assets: [] } }).port, 'gallery')).toEqual({
      status: 'cancelled',
    });
  });

  it('maps an image asset', async () => {
    const { port } = fakePort({ launch: { canceled: false, assets: [{ uri: 'file:///a.jpg', type: 'image' }] } });
    expect(await pickMedia(port, 'camera')).toEqual({ status: 'picked', type: 'image', uri: 'file:///a.jpg' });
  });

  it('rejects a video asset', async () => {
    const { port } = fakePort({ launch: { canceled: false, assets: [{ uri: 'file:///a.mp4', type: 'video' }] } });
    expect(await pickMedia(port, 'camera')).toEqual({ status: 'rejected' });
  });

  it('treats a missing or null type as image', async () => {
    const a = fakePort({ launch: { canceled: false, assets: [{ uri: 'u1' }] } }).port;
    const b = fakePort({ launch: { canceled: false, assets: [{ uri: 'u2', type: null }] } }).port;
    expect(await pickMedia(a, 'gallery')).toEqual({ status: 'picked', type: 'image', uri: 'u1' });
    expect(await pickMedia(b, 'gallery')).toEqual({ status: 'picked', type: 'image', uri: 'u2' });
  });

  it('returns error when launch throws', async () => {
    const { port } = fakePort({ launchThrows: true });
    expect(await pickMedia(port, 'camera')).toEqual({ status: 'error', message: PICKER_MESSAGES.failed });
    expect(PICKER_MESSAGES.failed).toBe('Gagal membuka kamera/galeri.');
  });

  it('returns error when the permission request throws', async () => {
    const { port, calls } = fakePort({ permissionThrows: true });
    expect(await pickMedia(port, 'gallery')).toEqual({ status: 'error', message: 'Gagal membuka kamera/galeri.' });
    expect(calls).toEqual(['permission:gallery']);
  });
});

describe('pickMediaAll', () => {
  it('keeps valid images in picker order and flags rejected videos', async () => {
    const { port } = fakePort({
      launch: {
        canceled: false,
        assets: [
          { uri: 'file:///1.jpg', type: 'image' },
          { uri: 'file:///2.mp4', type: 'video' },
          { uri: 'file:///3.png' },
        ],
      },
    });
    expect(await pickMediaAll(port, 'gallery')).toEqual({
      status: 'picked',
      items: [
        { type: 'image', uri: 'file:///1.jpg' },
        { type: 'image', uri: 'file:///3.png' },
      ],
      rejected: true,
    });
  });

  it('returns cancelled when canceled or when no asset came back', async () => {
    expect(await pickMediaAll(fakePort({ launch: { canceled: true } }).port, 'gallery')).toEqual({ status: 'cancelled' });
    expect(await pickMediaAll(fakePort({ launch: { canceled: false, assets: [] } }).port, 'gallery')).toEqual({
      status: 'cancelled',
    });
  });

  it('returns denied without launching when permission is refused', async () => {
    const { port, calls } = fakePort({ granted: false });
    expect((await pickMediaAll(port, 'gallery')).status).toBe('denied');
    expect(calls).toEqual(['permission:gallery']);
  });

  it('returns error when launch throws', async () => {
    expect(await pickMediaAll(fakePort({ launchThrows: true }).port, 'gallery')).toEqual({
      status: 'error',
      message: PICKER_MESSAGES.failed,
    });
  });
});

describe('isAllowedEvidenceAsset', () => {
  it('accepts jpeg and png images', () => {
    expect(isAllowedEvidenceAsset({ uri: 'file:///a.jpg', type: 'image', mimeType: 'image/jpeg' })).toBe(true);
    expect(isAllowedEvidenceAsset({ uri: 'file:///a.png', type: 'image', mimeType: 'image/png' })).toBe(true);
  });

  it('rejects video type, video mime, gif mime and blocked extensions', () => {
    expect(isAllowedEvidenceAsset({ uri: 'file:///a.jpg', type: 'video' })).toBe(false);
    expect(isAllowedEvidenceAsset({ uri: 'file:///a', type: 'image', mimeType: 'video/mp4' })).toBe(false);
    expect(isAllowedEvidenceAsset({ uri: 'file:///a', type: 'image', mimeType: 'image/gif' })).toBe(false);
    for (const ext of ['gif', 'mp4', 'mov', 'm4v', 'webm', '3gp', 'avi', 'mkv']) {
      expect(isAllowedEvidenceAsset({ uri: 'file:///a.' + ext, type: 'image' })).toBe(false);
    }
  });

  it('is case-insensitive on extensions and checks the file name too', () => {
    expect(isAllowedEvidenceAsset({ uri: 'file:///A.MP4', type: 'image' })).toBe(false);
    expect(isAllowedEvidenceAsset({ uri: 'content://media/1', type: 'image', fileName: 'x.GIF' })).toBe(false);
    expect(isAllowedEvidenceAsset({ uri: 'file:///a.MOV?x=1', type: 'image' })).toBe(false);
  });

  it('accepts an empty mime when the extension is an image, or unknown with type image', () => {
    expect(isAllowedEvidenceAsset({ uri: 'file:///a.jpeg', type: 'image', mimeType: '' })).toBe(true);
    expect(isAllowedEvidenceAsset({ uri: 'content://media/42', type: 'image', mimeType: null })).toBe(true);
  });
});

describe('pickMediaAll image-only', () => {
  it('flags rejected when every asset is refused, with no items', async () => {
    const { port } = fakePort({
      launch: { canceled: false, assets: [{ uri: 'file:///a.mp4', type: 'video' }, { uri: 'file:///b.gif', type: 'image' }] },
    });
    expect(await pickMediaAll(port, 'gallery')).toEqual({ status: 'picked', items: [], rejected: true });
  });
});
