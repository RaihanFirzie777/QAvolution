// Phase 6: hook yang menghubungkan satu run dengan overlay native.
// Tanggung jawab: start/stop overlay, poll outbox, terapkan kejadian ke draft, ack setelah diterapkan,
// simpan progres, terjemahkan kejadian `capture` ke pesan, dan peringatan data sensitif (R10.1).
// Semua akses native lewat OverlayBridge (default createDefaultOverlayBridge), jadi hook ini
// tidak mengimpor modul native secara langsung. Hook ini tidak diuji otomatis (lihat design.md).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { OVERLAY_LIMITS } from '../constants/overlay';
import {
  buildStartOverlayInput,
  createDefaultOverlayBridge,
  type BridgeResult,
  type OverlayBridge,
} from '../services/overlay/bridge';
import { OverlayMessages } from '../services/overlay/messages';
import {
  applyOutboxEvents,
  type OutboxDraft,
  type OutboxEvent,
} from '../services/overlay/outbox';
import type { ProgressState } from '../services/overlay/progress';
import { chooseInitialProgress } from '../services/overlay/progressRestore';
import {
  createProgressStorage,
  type ProgressStoragePort,
} from '../services/overlay/progressStorage';
import { createEvidenceStorage } from '../services/evidenceStorage';
import { expoEvidenceFs } from '../services/expoAdapters';

// USULAN (O-5, belum disetujui): tidak ada teks di requirements.md untuk reason `device-missing`.
const DEVICE_MISSING_MESSAGE = 'Pilih perangkat run sebelum mengambil screenshot atau merekam.';

// Batas tunggu finalisasi perekaman saat run diakhiri.
const FINISH_WAIT_MS = 10000;

export type UseRunOverlayOptions = {
  projectId: string;
  projectTitle: string;
  /** Urut menurut order. */
  testCases: { id: string; name: string }[];
  /** Draft hasil yang dimiliki ScenarioFlow. */
  results: OutboxDraft;
  onResultsChange: (next: OutboxDraft) => void;
  /** Bridge native; default createDefaultOverlayBridge(). Beri port palsu untuk tes. */
  bridge?: OverlayBridge;
  /** Penyimpanan progres; default AsyncStorage. */
  storage?: ProgressStoragePort;
  /** Verifikasi path evidence (Property 6); default evidenceStorage di documentDirectory. */
  evidence?: { registerExisting(uri: string): Promise<{ ok: boolean }> };
};

export type StartRunOverlayResult = { ok: true } | { ok: false; message: string };

export type UseRunOverlay = {
  /** Overlay sedang berjalan untuk run ini. */
  active: boolean;
  /** Snapshot progres terakhir (null sebelum overlay dimulai). */
  progress: ProgressState | null;
  /** Pesan terbaru untuk pengguna (kejadian capture atau kegagalan), atau null. */
  message: string | null;
  dismissMessage(): void;
  /** R10.1: teks peringatan data sensitif; muncul sekali per run, null bila belum/sudah ditutup. */
  sensitiveWarning: string | null;
  dismissSensitiveWarning(): void;
  /** True saat native melaporkan perekaman berjalan. */
  recording: boolean;
  /** Cek izin overlay tanpa memintanya (pemanggil menampilkan penjelasan R1.2 bila false). */
  canDrawOverlays(): Promise<boolean>;
  /**
   * Minta izin overlay (R2.1 bila ditolak) dan izin notifikasi, lalu mulai overlay.
   * Penjelasan R1.2 ditampilkan pemanggil sebelum memanggil fungsi ini.
   * Izin overlay ditolak menghasilkan { ok: false, message }; run tetap berjalan tanpa overlay.
   */
  startOverlay(args?: { runDevice?: string | null }): Promise<StartRunOverlayResult>;
  /** Hentikan overlay tanpa menunggu perekaman (dipakai saat leaveRun). Hapus progres tersimpan. Tidak melempar. */
  stopOverlay(): Promise<void>;
  /**
   * Urutan akhir run: stopRecording, tunggu capture `stopped`, terapkan outbox terakhir, stopOverlay.
   * Pemanggil memanggil onFinish setelah promise ini selesai. Tidak melempar.
   */
  finishRun(): Promise<void>;
  /** Teruskan perangkat run ke native dan simpan. */
  setRunDevice(label: string): Promise<BridgeResult>;
  /** Poll outbox sekarang (opsional; polling berkala sudah otomatis). */
  pollNow(): Promise<void>;
};

function freshProgress(
  projectId: string,
  testCases: { id: string }[],
  runDevice: string | null,
): ProgressState {
  return {
    projectId,
    revision: 0,
    index: 0,
    total: Math.max(testCases.length, 1),
    testCaseIds: testCases.map((t) => t.id),
    done: [],
    runDevice,
    sensitiveWarningShown: false,
    updatedAt: new Date().toISOString(),
  };
}

// Pesan untuk kejadian capture. `started` tidak menampilkan pesan; `stopped` hanya untuk `partial`.
function captureMessage(event: Extract<OutboxEvent, { type: 'capture' }>): string | null {
  if (event.status === 'started') return null;
  if (event.status === 'stopped') {
    return event.reason === 'partial' ? OverlayMessages.recordingPartial : null;
  }
  switch (event.reason) {
    case 'consent-denied':
      return OverlayMessages.consentDenied;
    case 'projection-failed':
      return OverlayMessages.projectionFailed;
    case 'screenshot-failed':
      return OverlayMessages.screenshotFailed;
    case 'low-storage':
      return OverlayMessages.lowStorage;
    case 'notification-missing':
      return OverlayMessages.notificationMissing;
    case 'partial':
      return OverlayMessages.recordingPartial;
    case 'device-missing':
      return DEVICE_MISSING_MESSAGE;
    default:
      return null;
  }
}

// Kegagalan yang berarti perekaman tidak berjalan; low-storage dan screenshot tidak menghentikannya.
const RECORDING_ENDING_FAILURES: readonly string[] = [
  'consent-denied',
  'projection-failed',
  'notification-missing',
  'device-missing',
  'partial',
  'system',
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function defaultEvidence(): { registerExisting(uri: string): Promise<{ ok: boolean }> } {
  return createEvidenceStorage(expoEvidenceFs, () => '');
}

export function useRunOverlay(options: UseRunOverlayOptions): UseRunOverlay {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  // Dependensi bawaan dibuat sekali per instance hook.
  const defaults = useRef<{
    bridge: OverlayBridge;
    storage: ReturnType<typeof createProgressStorage>;
    evidence: { registerExisting(uri: string): Promise<{ ok: boolean }> };
  } | null>(null);
  if (defaults.current === null) {
    defaults.current = {
      bridge: options.bridge ?? createDefaultOverlayBridge(),
      storage: createProgressStorage(options.storage ?? AsyncStorage),
      evidence: options.evidence ?? defaultEvidence(),
    };
  }
  const bridge = defaults.current.bridge;
  const storage = defaults.current.storage;
  const evidence = defaults.current.evidence;

  const [active, setActive] = useState(false);
  const [progress, setProgress] = useState<ProgressState | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [sensitiveWarning, setSensitiveWarning] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);

  const activeRef = useRef(false);
  const pollingRef = useRef(false);
  const progressRef = useRef<ProgressState | null>(null);
  const appliedRef = useRef<ReadonlySet<string>>(new Set());
  const lastIdRef = useRef<string | null>(null);
  const warningShownRef = useRef(false); // sekali per run (R10.1)
  const recordingRef = useRef(false);

  const showSensitiveWarningOnce = useCallback(() => {
    if (warningShownRef.current) return;
    warningShownRef.current = true;
    setSensitiveWarning(OverlayMessages.sensitiveWarning);
  }, []);

  const setRecordingFlag = useCallback((value: boolean) => {
    recordingRef.current = value;
    setRecording(value);
  }, []);

  const saveProgress = useCallback(
    (next: ProgressState) => {
      progressRef.current = next;
      setProgress(next);
      storage.save(next).catch(() => {
        // gagal menyimpan tidak boleh mengganggu run
      });
    },
    [storage],
  );

  const poll = useCallback(async (): Promise<void> => {
    if (!activeRef.current || pollingRef.current) return;
    pollingRef.current = true;
    try {
      const drained = await bridge.drainOutbox(lastIdRef.current);
      if (!drained.ok || drained.events.length === 0 || !activeRef.current) return;

      const events = drained.events;
      const lastEventId = events[events.length - 1].id;
      const fresh = events.filter((e) => !appliedRef.current.has(e.id));

      // Verifikasi path evidence (Property 6). Evidence dengan path tidak valid dilewati.
      const rejected = new Set<string>();
      const toApply: OutboxEvent[] = [];
      for (const event of fresh) {
        if (event.type === 'evidence') {
          let ok = false;
          try {
            ok = (await evidence.registerExisting(event.path)).ok;
          } catch {
            ok = false;
          }
          if (!ok) {
            rejected.add(event.id);
            continue;
          }
        }
        toApply.push(event);
      }
      if (!activeRef.current) return;

      const opts = optionsRef.current;
      const known = opts.testCases.map((t) => t.id);
      const result = applyOutboxEvents(opts.results, toApply, appliedRef.current, known);
      const applied = new Set(result.applied);
      rejected.forEach((id) => applied.add(id));
      appliedRef.current = applied;
      if (result.draft !== opts.results) {
        opts.onResultsChange(result.draft);
        // Salinan segera, agar poll berikutnya sebelum render ulang tidak memakai draft usang.
        optionsRef.current = { ...opts, results: result.draft };
      }

      for (const event of toApply) {
        if (event.type === 'progress') {
          const current = progressRef.current;
          if (current && event.revision > current.revision) {
            const ids = current.testCaseIds;
            const doneSet = new Set(event.done);
            saveProgress({
              ...current,
              revision: event.revision,
              index: Math.min(Math.max(event.index, 0), current.total - 1),
              done: ids.filter((id) => doneSet.has(id)),
              sensitiveWarningShown: event.sensitiveWarningShown || current.sensitiveWarningShown,
              updatedAt: new Date().toISOString(),
            });
          }
        } else if (event.type === 'capture') {
          if (event.status === 'started') {
            setRecordingFlag(true);
            showSensitiveWarningOnce();
          } else if (
            event.status === 'stopped' ||
            RECORDING_ENDING_FAILURES.includes(event.reason)
          ) {
            setRecordingFlag(false);
          }
          const text = captureMessage(event);
          if (text) setMessage(text);
        }
      }

      // Ack hanya setelah semua kejadian diterapkan. Kegagalan ack tidak masalah: id sudah tercatat.
      lastIdRef.current = lastEventId;
      await bridge.ackOutbox(lastEventId);
    } finally {
      pollingRef.current = false;
    }
  }, [bridge, evidence, saveProgress, setRecordingFlag, showSensitiveWarningOnce]);

  // Polling berkala dan saat AppState menjadi active, selama overlay aktif.
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => {
      poll().catch(() => undefined);
    }, OVERLAY_LIMITS.outboxPollMs);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') poll().catch(() => undefined);
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [active, poll]);

  const stopOverlay = useCallback(async (): Promise<void> => {
    if (!activeRef.current) return;
    activeRef.current = false;
    setActive(false);
    setRecordingFlag(false);
    await bridge.stop();
    try {
      await storage.clear();
    } catch {
      // abaikan
    }
  }, [bridge, storage, setRecordingFlag]);

  // Hentikan overlay bila layar run dilepas saat masih aktif (leaveRun).
  useEffect(
    () => () => {
      if (activeRef.current) {
        activeRef.current = false;
        bridge.stop().catch(() => undefined);
      }
    },
    [bridge],
  );

  const startOverlay = useCallback(
    async (args?: { runDevice?: string | null }): Promise<StartRunOverlayResult> => {
      if (activeRef.current) return { ok: true };
      const opts = optionsRef.current;

      const permission = await bridge.ensureOverlayPermission();
      if (!permission.ok) {
        setMessage(permission.message);
        return { ok: false, message: permission.message };
      }
      // Izin notifikasi hanya untuk perekaman; kegagalannya tidak menghalangi overlay.
      const notification = await bridge.ensureNotificationPermission();
      if (!notification.ok) setMessage(notification.message);

      const ids = opts.testCases.map((t) => t.id);
      const saved = await storage.load();
      // Setelah finishRun, snapshot tersimpan dihapus tetapi progres terakhir masih ada di memori
      // (progressRef). Dipakai bila tester kembali dari konfirmasi lewat "Ubah hasil", supaya
      // hitungan x/N tidak mulai dari 0 lagi. Hook hidup selama ScenarioFlow, jadi tidak bocor
      // ke run lain.
      const restored = chooseInitialProgress(saved, progressRef.current, opts.projectId, ids);
      const runDevice = args?.runDevice ?? restored?.runDevice ?? null;
      const base = restored ?? freshProgress(opts.projectId, opts.testCases, runDevice);
      const initial: ProgressState = { ...base, runDevice };

      const started = await bridge.start(
        buildStartOverlayInput({
          projectTitle: opts.projectTitle,
          testCases: opts.testCases,
          initialProgress: restored ? initial : null,
          runDevice,
        }),
      );
      if (!started.ok) {
        setMessage(started.message);
        return { ok: false, message: started.message };
      }

      appliedRef.current = new Set();
      lastIdRef.current = null;
      // Sekali per run (R10.1): tidak diulang saat overlay dimulai lagi setelah "Ubah hasil".
      warningShownRef.current = warningShownRef.current || (restored?.sensitiveWarningShown ?? false);
      saveProgress(initial);
      activeRef.current = true;
      setActive(true);
      // Perekaman dimulai dari tombol native, jadi peringatan R10.1 tampil di JS saat run dimulai,
      // sebelum perekaman pertama mungkin terjadi (sekali per run).
      showSensitiveWarningOnce();
      return { ok: true };
    },
    [bridge, saveProgress, showSensitiveWarningOnce, storage],
  );

  const finishRun = useCallback(async (): Promise<void> => {
    if (!activeRef.current) return;
    try {
      await poll(); // status perekaman terbaru
      if (recordingRef.current) {
        const stopped = await bridge.stopRecording();
        if (stopped.ok) {
          const deadline = Date.now() + FINISH_WAIT_MS;
          while (recordingRef.current && Date.now() < deadline) {
            await sleep(OVERLAY_LIMITS.outboxPollMs);
            await poll();
          }
        } else {
          setMessage(stopped.message);
        }
      }
      await poll(); // evidence terakhir
    } catch {
      // lanjut menghentikan overlay
    }
    await stopOverlay();
  }, [bridge, poll, stopOverlay]);

  const setRunDevice = useCallback(
    async (label: string): Promise<BridgeResult> => {
      const current = progressRef.current;
      if (current) saveProgress({ ...current, runDevice: label, updatedAt: new Date().toISOString() });
      if (!activeRef.current) return { ok: true };
      const result = await bridge.setRunDevice(label);
      if (!result.ok) setMessage(result.message);
      return result;
    },
    [bridge, saveProgress],
  );

  return useMemo(
    () => ({
      active,
      progress,
      message,
      dismissMessage: () => setMessage(null),
      sensitiveWarning,
      dismissSensitiveWarning: () => setSensitiveWarning(null),
      recording,
      canDrawOverlays: () => bridge.canDrawOverlays(),
      startOverlay,
      stopOverlay,
      finishRun,
      setRunDevice,
      pollNow: poll,
    }),
    [
      active,
      progress,
      message,
      sensitiveWarning,
      recording,
      bridge,
      startOverlay,
      stopOverlay,
      finishRun,
      setRunDevice,
      poll,
    ],
  );
}
