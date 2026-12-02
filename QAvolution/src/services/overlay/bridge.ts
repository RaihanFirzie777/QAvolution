// Phase 6: pembungkus modul native `qa-overlay`.
// Satu-satunya modul JavaScript yang mengakses `modules/qa-overlay`, dan hanya lewat
// loadNativePort() (lazy). Tidak ada impor modul native di tingkat modul, jadi Jest dan Expo Go aman.
// Bridge menerima port lewat parameter; test memakai port palsu.
// Semua pemanggilan dibungkus try/catch: tidak ada fungsi bridge yang melempar.
import { OVERLAY_LIMITS } from '../../constants/overlay';
import { decideOverlayMode, type OverlayModeDecision } from './availability';
import { OverlayMessages } from './messages';
import { parseOutboxEvent, type OutboxEvent } from './outbox';
import type { ProgressState } from './progress';

export type NativeResult = { ok: true } | { ok: false; reason: string; message?: string };

export type StartOverlayInput = {
  projectTitle: string;
  testCases: { id: string; name: string }[]; // urut menurut order
  initialProgress: ProgressState | null;
  runDevice: string | null;
  messages: OverlayMessages;
  recordMaxMs: number;
  lowStorageBytes: number;
};

// Bentuk modul native (sama dengan QaOverlayNativeModule, dengan input startOverlay bertipe).
export interface OverlayNativePort {
  canDrawOverlays(): Promise<boolean>;
  requestOverlayPermission(): Promise<NativeResult>;
  canPostNotifications(): Promise<boolean>;
  requestNotificationPermission(): Promise<NativeResult>;
  startOverlay(input: StartOverlayInput): Promise<NativeResult>;
  stopOverlay(): Promise<NativeResult>;
  setRunDevice(label: string): Promise<NativeResult>;
  takeScreenshot(testCaseId: string): Promise<NativeResult>;
  startRecording(testCaseId: string): Promise<NativeResult>;
  stopRecording(): Promise<NativeResult>;
  drainOutbox(afterId: string | null): Promise<unknown[]>;
  ackOutbox(lastId: string): Promise<NativeResult>;
}

// Hasil bridge: pada kegagalan, `message` selalu pesan Indonesia untuk pengguna.
export type BridgeResult = { ok: true } | { ok: false; reason: string; message: string };

export type DrainResult =
  | { ok: true; events: OutboxEvent[] }
  | { ok: false; reason: string; message: string };

const REASON_UNAVAILABLE = 'unavailable';
const REASON_ERROR = 'error';

// Pesan untuk reason native yang punya teks di messages.ts.
const REASON_MESSAGES: Readonly<Record<string, string>> = {
  'consent-denied': OverlayMessages.consentDenied,
  'projection-failed': OverlayMessages.projectionFailed,
  'screenshot-failed': OverlayMessages.screenshotFailed,
  'low-storage': OverlayMessages.lowStorage,
  'notification-missing': OverlayMessages.notificationMissing,
  partial: OverlayMessages.recordingPartial,
};

function failure(reason: string, message: string): BridgeResult {
  return { ok: false, reason, message };
}

// Pesan untuk kegagalan native. `fallback` dipakai bila reason tidak punya teks sendiri.
function messageFor(reason: string, nativeMessage: string | undefined, fallback: string): string {
  return REASON_MESSAGES[reason] ?? (nativeMessage && nativeMessage.length > 0 ? nativeMessage : fallback);
}

function toResult(result: NativeResult | null | undefined, fallback: string): BridgeResult {
  if (result && result.ok === true) return { ok: true };
  if (result && result.ok === false) {
    const reason = typeof result.reason === 'string' ? result.reason : REASON_ERROR;
    return failure(reason, messageFor(reason, result.message, fallback));
  }
  return failure(REASON_ERROR, fallback);
}

// Memuat modul native secara lazy. Null di Expo Go, iOS, atau build tanpa modul. Tidak pernah melempar.
export function loadNativePort(): OverlayNativePort | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('../../../modules/qa-overlay') as { default?: unknown };
    return (mod.default ?? null) as OverlayNativePort | null;
  } catch {
    return null;
  }
}

export interface OverlayBridge {
  /** True bila ada port native. */
  readonly available: boolean;
  canDrawOverlays(): Promise<boolean>;
  /** Izin overlay: R1.2 dijelaskan pemanggil; ditolak menghasilkan pesan R2.1. */
  ensureOverlayPermission(): Promise<BridgeResult>;
  /** Izin notifikasi untuk perekaman; kegagalan menghasilkan pesan notifikasi (O-5). */
  ensureNotificationPermission(): Promise<BridgeResult>;
  start(input: StartOverlayInput): Promise<BridgeResult>;
  stop(): Promise<BridgeResult>;
  setRunDevice(label: string): Promise<BridgeResult>;
  /** R11.3: gagal menghasilkan pesan screenshotFailed. */
  takeScreenshot(testCaseId: string): Promise<BridgeResult>;
  /** R11.1 (consent-denied) dan R11.2 (projection-failed). */
  startRecording(testCaseId: string): Promise<BridgeResult>;
  stopRecording(): Promise<BridgeResult>;
  /** Event tidak valid dibuang. Bridge tidak mengirim ack; pemanggil mengirim ack setelah event diterapkan. */
  drainOutbox(afterId: string | null): Promise<DrainResult>;
  ackOutbox(lastId: string): Promise<BridgeResult>;
}

export function createOverlayBridge(port: OverlayNativePort | null): OverlayBridge {
  // Menjalankan aksi native; error atau port kosong menjadi { ok: false, message }.
  async function run(
    fallback: string,
    action: (p: OverlayNativePort) => Promise<NativeResult>,
  ): Promise<BridgeResult> {
    if (!port) return failure(REASON_UNAVAILABLE, OverlayMessages.buildSkip);
    try {
      return toResult(await action(port), fallback);
    } catch {
      return failure(REASON_ERROR, fallback);
    }
  }

  async function safeBool(read: (p: OverlayNativePort) => Promise<boolean>): Promise<boolean> {
    if (!port) return false;
    try {
      return (await read(port)) === true;
    } catch {
      return false;
    }
  }

  return {
    available: port !== null,

    canDrawOverlays: () => safeBool((p) => p.canDrawOverlays()),

    async ensureOverlayPermission() {
      if (!port) return failure(REASON_UNAVAILABLE, OverlayMessages.buildSkip);
      if (await safeBool((p) => p.canDrawOverlays())) return { ok: true };
      const requested = await run(OverlayMessages.overlayPermissionDenied, (p) =>
        p.requestOverlayPermission(),
      );
      // Pengguna kembali dari layar pengaturan: cek ulang izin yang sebenarnya.
      if (await safeBool((p) => p.canDrawOverlays())) return { ok: true };
      return failure(
        requested.ok ? 'overlay-denied' : requested.reason,
        OverlayMessages.overlayPermissionDenied,
      );
    },

    async ensureNotificationPermission() {
      if (!port) return failure(REASON_UNAVAILABLE, OverlayMessages.buildSkip);
      if (await safeBool((p) => p.canPostNotifications())) return { ok: true };
      const requested = await run(OverlayMessages.notificationMissing, (p) =>
        p.requestNotificationPermission(),
      );
      if (await safeBool((p) => p.canPostNotifications())) return { ok: true };
      return failure(
        requested.ok ? 'notification-missing' : requested.reason,
        OverlayMessages.notificationMissing,
      );
    },

    start: (input) => run(OverlayMessages.buildSkip, (p) => p.startOverlay(input)),
    stop: () => run(OverlayMessages.projectionFailed, (p) => p.stopOverlay()),
    setRunDevice: (label) => run(OverlayMessages.buildSkip, (p) => p.setRunDevice(label)),
    takeScreenshot: (id) => run(OverlayMessages.screenshotFailed, (p) => p.takeScreenshot(id)),
    startRecording: (id) => run(OverlayMessages.projectionFailed, (p) => p.startRecording(id)),
    stopRecording: () => run(OverlayMessages.projectionFailed, (p) => p.stopRecording()),

    async drainOutbox(afterId): Promise<DrainResult> {
      if (!port) {
        return { ok: false, reason: REASON_UNAVAILABLE, message: OverlayMessages.buildSkip };
      }
      try {
        const raw = await port.drainOutbox(afterId);
        const events: OutboxEvent[] = [];
        if (Array.isArray(raw)) {
          for (const item of raw) {
            const parsed = parseOutboxEvent(item);
            if (parsed) events.push(parsed);
          }
        }
        return { ok: true, events };
      } catch {
        return { ok: false, reason: REASON_ERROR, message: OverlayMessages.buildSkip };
      }
    },

    ackOutbox: (lastId) => run(OverlayMessages.buildSkip, (p) => p.ackOutbox(lastId)),
  };
}

// Bridge default memakai modul native yang dimuat lazy (null bila tidak ada).
export function createDefaultOverlayBridge(): OverlayBridge {
  return createOverlayBridge(loadNativePort());
}

// Keputusan mode dengan ketersediaan modul dari port (R2.2, R12.2).
export function resolveOverlayMode(input: {
  platform: string;
  executionEnvironment: string | null | undefined;
  port?: OverlayNativePort | null;
}): OverlayModeDecision {
  const port = input.port === undefined ? loadNativePort() : input.port;
  return decideOverlayMode({
    platform: input.platform,
    executionEnvironment: input.executionEnvironment,
    nativeAvailable: port !== null,
  });
}

// Susun masukan startOverlay dari batas dan pesan yang sudah ada.
export function buildStartOverlayInput(args: {
  projectTitle: string;
  testCases: { id: string; name: string }[];
  initialProgress: ProgressState | null;
  runDevice: string | null;
}): StartOverlayInput {
  return {
    projectTitle: args.projectTitle,
    testCases: args.testCases,
    initialProgress: args.initialProgress,
    runDevice: args.runDevice,
    messages: OverlayMessages,
    recordMaxMs: OVERLAY_LIMITS.recordMaxMs,
    lowStorageBytes: OVERLAY_LIMITS.lowStorageBytes,
  };
}
