import { OVERLAY_LIMITS } from '../../../constants/overlay';
import {
  buildStartOverlayInput,
  createOverlayBridge,
  resolveOverlayMode,
  type OverlayNativePort,
} from '../bridge';
import { OverlayMessages } from '../messages';

const OK = { ok: true } as const;

function makePort(overrides: Partial<Record<keyof OverlayNativePort, jest.Mock>> = {}) {
  const port = {
    canDrawOverlays: jest.fn().mockResolvedValue(true),
    requestOverlayPermission: jest.fn().mockResolvedValue(OK),
    canPostNotifications: jest.fn().mockResolvedValue(true),
    requestNotificationPermission: jest.fn().mockResolvedValue(OK),
    startOverlay: jest.fn().mockResolvedValue(OK),
    stopOverlay: jest.fn().mockResolvedValue(OK),
    setRunDevice: jest.fn().mockResolvedValue(OK),
    takeScreenshot: jest.fn().mockResolvedValue(OK),
    startRecording: jest.fn().mockResolvedValue(OK),
    stopRecording: jest.fn().mockResolvedValue(OK),
    drainOutbox: jest.fn().mockResolvedValue([]),
    ackOutbox: jest.fn().mockResolvedValue(OK),
    ...overrides,
  };
  return port as unknown as OverlayNativePort & typeof port;
}

const startInput = buildStartOverlayInput({
  projectTitle: 'Proyek Dummy',
  testCases: [{ id: 'TC-1', name: 'Login' }],
  initialProgress: null,
  runDevice: null,
});

describe('bridge tanpa port (null)', () => {
  const bridge = createOverlayBridge(null);

  it('available false dan semua aksi gagal dengan pesan Indonesia tanpa melempar', async () => {
    expect(bridge.available).toBe(false);
    expect(await bridge.canDrawOverlays()).toBe(false);
    const results = await Promise.all([
      bridge.ensureOverlayPermission(),
      bridge.ensureNotificationPermission(),
      bridge.start(startInput),
      bridge.stop(),
      bridge.setRunDevice('Samsung'),
      bridge.takeScreenshot('TC-1'),
      bridge.startRecording('TC-1'),
      bridge.stopRecording(),
      bridge.ackOutbox('1'),
    ]);
    for (const r of results) {
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.reason).toBe('unavailable');
        expect(r.message).toBe(OverlayMessages.buildSkip);
        expect(r.message.length).toBeGreaterThan(0);
      }
    }
    const drained = await bridge.drainOutbox(null);
    expect(drained).toEqual({ ok: false, reason: 'unavailable', message: OverlayMessages.buildSkip });
  });
});

describe('ensureOverlayPermission', () => {
  it('sudah diberi izin: ok tanpa meminta izin', async () => {
    const port = makePort();
    expect(await createOverlayBridge(port).ensureOverlayPermission()).toEqual({ ok: true });
    expect(port.requestOverlayPermission).not.toHaveBeenCalled();
  });

  it('diminta lalu diberikan: ok', async () => {
    const port = makePort({
      canDrawOverlays: jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
    });
    expect(await createOverlayBridge(port).ensureOverlayPermission()).toEqual({ ok: true });
    expect(port.requestOverlayPermission).toHaveBeenCalledTimes(1);
  });

  it('diminta lalu ditolak: pesan R2.1', async () => {
    const port = makePort({ canDrawOverlays: jest.fn().mockResolvedValue(false) });
    const r = await createOverlayBridge(port).ensureOverlayPermission();
    expect(r).toEqual({
      ok: false,
      reason: 'overlay-denied',
      message: 'Izin overlay ditolak. Run dilanjutkan tanpa kontrol melayang.',
    });
  });

  it('permintaan izin melempar: tetap hasil gagal R2.1', async () => {
    const port = makePort({
      canDrawOverlays: jest.fn().mockResolvedValue(false),
      requestOverlayPermission: jest.fn().mockRejectedValue(new Error('boom')),
    });
    const r = await createOverlayBridge(port).ensureOverlayPermission();
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toBe(OverlayMessages.overlayPermissionDenied);
  });
});

describe('ensureNotificationPermission', () => {
  it('sudah diberi izin: ok', async () => {
    const port = makePort();
    expect(await createOverlayBridge(port).ensureNotificationPermission()).toEqual({ ok: true });
    expect(port.requestNotificationPermission).not.toHaveBeenCalled();
  });

  it('diminta lalu diberikan: ok', async () => {
    const port = makePort({
      canPostNotifications: jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
    });
    expect(await createOverlayBridge(port).ensureNotificationPermission()).toEqual({ ok: true });
  });

  it('ditolak: pesan notifikasi', async () => {
    const port = makePort({ canPostNotifications: jest.fn().mockResolvedValue(false) });
    const r = await createOverlayBridge(port).ensureNotificationPermission();
    expect(r).toEqual({
      ok: false,
      reason: 'notification-missing',
      message: OverlayMessages.notificationMissing,
    });
  });
});

describe('pemetaan reason native ke pesan', () => {
  it.each([
    ['consent-denied', 'Izin perekaman layar ditolak.'],
    ['projection-failed', 'Perekaman layar gagal dimulai.'],
    ['screenshot-failed', 'Screenshot gagal diambil.'],
    ['low-storage', 'Ruang penyimpanan hampir penuh.'],
    ['notification-missing', OverlayMessages.notificationMissing],
    ['partial', 'Perekaman terhenti. Video tersimpan sebagian.'],
  ])('reason %s menghasilkan pesan yang sesuai', async (reason, message) => {
    const port = makePort({ startRecording: jest.fn().mockResolvedValue({ ok: false, reason }) });
    const r = await createOverlayBridge(port).startRecording('TC-1');
    expect(r).toEqual({ ok: false, reason, message });
  });

  it('reason tidak dikenal memakai pesan native bila ada', async () => {
    const port = makePort({
      takeScreenshot: jest.fn().mockResolvedValue({ ok: false, reason: 'x', message: 'Pesan native' }),
    });
    const r = await createOverlayBridge(port).takeScreenshot('TC-1');
    expect(r).toEqual({ ok: false, reason: 'x', message: 'Pesan native' });
  });

  it('reason tidak dikenal tanpa pesan memakai fallback R11.3 untuk screenshot', async () => {
    const port = makePort({ takeScreenshot: jest.fn().mockResolvedValue({ ok: false, reason: 'x' }) });
    const r = await createOverlayBridge(port).takeScreenshot('TC-1');
    expect(r).toEqual({ ok: false, reason: 'x', message: OverlayMessages.screenshotFailed });
  });

  it('hasil native tidak valid (undefined) menjadi gagal dengan fallback', async () => {
    const port = makePort({ stopRecording: jest.fn().mockResolvedValue(undefined) });
    const r = await createOverlayBridge(port).stopRecording();
    expect(r).toEqual({ ok: false, reason: 'error', message: OverlayMessages.projectionFailed });
  });
});

describe('port yang melempar', () => {
  it('setiap aksi menjadi { ok: false } dan tidak melempar', async () => {
    const boom = () => jest.fn().mockRejectedValue(new Error('native crash'));
    const port = makePort({
      canDrawOverlays: boom(),
      canPostNotifications: boom(),
      startOverlay: boom(),
      stopOverlay: boom(),
      setRunDevice: boom(),
      takeScreenshot: boom(),
      startRecording: boom(),
      stopRecording: boom(),
      drainOutbox: boom(),
      ackOutbox: boom(),
    });
    const bridge = createOverlayBridge(port);
    expect(await bridge.canDrawOverlays()).toBe(false);
    const results = await Promise.all([
      bridge.start(startInput),
      bridge.stop(),
      bridge.setRunDevice('Samsung'),
      bridge.takeScreenshot('TC-1'),
      bridge.startRecording('TC-1'),
      bridge.stopRecording(),
      bridge.ackOutbox('1'),
    ]);
    for (const r of results) {
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message.length).toBeGreaterThan(0);
    }
    const screenshot = results[3];
    if (!screenshot.ok) expect(screenshot.message).toBe(OverlayMessages.screenshotFailed);
    expect((await bridge.drainOutbox(null)).ok).toBe(false);
    expect((await bridge.ensureOverlayPermission()).ok).toBe(false);
    expect((await bridge.ensureNotificationPermission()).ok).toBe(false);
  });

  it('start meneruskan input ke port', async () => {
    const port = makePort();
    await createOverlayBridge(port).start(startInput);
    expect(port.startOverlay).toHaveBeenCalledWith(startInput);
  });
});

describe('drainOutbox', () => {
  const validProgress = {
    id: '1-1',
    type: 'progress',
    revision: 1,
    index: 1,
    done: ['TC-1'],
    sensitiveWarningShown: false,
  };
  const validCapture = { id: '1-2', type: 'capture', status: 'failed', reason: 'screenshot-failed' };

  it('menyaring event tidak valid dan tidak mengirim ack', async () => {
    const port = makePort({
      drainOutbox: jest
        .fn()
        .mockResolvedValue([validProgress, null, 'x', 42, { id: '9', type: 'unknown' }, { type: 'progress' }, validCapture]),
    });
    const r = await createOverlayBridge(port).drainOutbox('0-0');
    expect(port.drainOutbox).toHaveBeenCalledWith('0-0');
    expect(r).toEqual({ ok: true, events: [validProgress, validCapture] });
    expect(port.ackOutbox).not.toHaveBeenCalled();
  });

  it('hasil bukan array menghasilkan daftar kosong', async () => {
    const port = makePort({ drainOutbox: jest.fn().mockResolvedValue({ not: 'array' }) });
    expect(await createOverlayBridge(port).drainOutbox(null)).toEqual({ ok: true, events: [] });
  });

  it('gagal tidak mengirim ack', async () => {
    const port = makePort({ drainOutbox: jest.fn().mockRejectedValue(new Error('x')) });
    const r = await createOverlayBridge(port).drainOutbox(null);
    expect(r.ok).toBe(false);
    expect(port.ackOutbox).not.toHaveBeenCalled();
  });
});

describe('buildStartOverlayInput', () => {
  it('mengisi messages, recordMaxMs, dan lowStorageBytes', () => {
    const progress = {
      projectId: 'P',
      revision: 0,
      index: 0,
      total: 1,
      testCaseIds: ['TC-1'],
      done: [],
      runDevice: null,
      sensitiveWarningShown: false,
      updatedAt: '2024-01-01T00:00:00.000Z',
    };
    const input = buildStartOverlayInput({
      projectTitle: 'Judul',
      testCases: [{ id: 'TC-1', name: 'Login' }],
      initialProgress: progress,
      runDevice: 'Samsung',
    });
    expect(input).toEqual({
      projectTitle: 'Judul',
      testCases: [{ id: 'TC-1', name: 'Login' }],
      initialProgress: progress,
      runDevice: 'Samsung',
      messages: OverlayMessages,
      recordMaxMs: OVERLAY_LIMITS.recordMaxMs,
      lowStorageBytes: OVERLAY_LIMITS.lowStorageBytes,
    });
    expect(input.recordMaxMs).toBe(300000);
  });
});

describe('resolveOverlayMode', () => {
  const port = makePort();

  it('Expo Go (storeClient) melewati dengan pesan R12.2', () => {
    expect(resolveOverlayMode({ platform: 'android', executionEnvironment: 'storeClient', port })).toEqual({
      mode: 'skip',
      message: 'Fitur overlay dan perekaman hanya tersedia di APK.',
    });
  });

  it('iOS melewati', () => {
    expect(resolveOverlayMode({ platform: 'ios', executionEnvironment: 'bare', port })).toEqual({
      mode: 'skip',
      message: OverlayMessages.iosSkip,
    });
  });

  it('Android tanpa modul melewati', () => {
    expect(resolveOverlayMode({ platform: 'android', executionEnvironment: 'bare', port: null })).toEqual({
      mode: 'skip',
      message: OverlayMessages.buildSkip,
    });
  });

  it('Android dengan modul native memakai mode native', () => {
    expect(resolveOverlayMode({ platform: 'android', executionEnvironment: 'bare', port })).toEqual({
      mode: 'native',
    });
  });
});
