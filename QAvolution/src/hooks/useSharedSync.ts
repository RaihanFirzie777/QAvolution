// src/hooks/useSharedSync.ts
// Phase 11 task 7.1: pembacaan berkala halaman SC untuk project tertaut (Requirement 5.1, 5.2, 5.5, 5.6).
//
// Dipasang di layar testing (ScenarioRunScreen) dan Detail project (ProjectDetailScreen). "Layar terbuka" berarti
// komponen yang memasang hook ini sedang terpasang. Hook membaca saat dipasang, lalu tiap 30 detik selama aplikasi
// aktif (AppState 'active'), satu permintaan sekaligus, dengan jeda naik 60, 120, 300 detik saat gagal. Berhenti saat
// unmount, aplikasi di latar belakang, project Completed, atau project tidak tertaut. Semua timer dibersihkan.
// Logika jadwal ada di utils/syncScheduler, logika sinkronisasi di store/sharedSyncEngine (keduanya diuji tanpa React).
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useStore } from '../store/StoreProvider';
import type { SyncOutcome } from '../store/sharedSyncEngine';
import type { RunResult } from '../types/scenario';
import type { Session } from '../types/session';
import { isPageGone, syncRole } from '../utils/sharedSyncView';
import { createSyncScheduler, type SyncScheduler } from '../utils/syncScheduler';

export type SharedSyncStatus = 'idle' | 'checking' | 'synced' | 'changed' | 'error';

export type SharedSyncInfo = {
  /**
   * idle: belum membaca atau tidak berlaku (bukan project tertaut, Completed). checking: sedang membaca.
   * synced: terbaca tanpa perubahan. changed: ada pembaruan, bentrok, atau perbedaan isi. error: gagal membaca.
   */
  status: SharedSyncStatus;
  /** ISO 8601, pembacaan terakhir yang berhasil (atau nilai tersimpan di project). null bila belum pernah. */
  lastSyncedAt: string | null;
  /** tcId yang bentrok (dari scSync.conflictTcIds). */
  conflicts: string[];
  /** tcId dengan nomor sama tetapi nama Scenario berbeda (scSync.mismatchedTcIds). */
  mismatched: string[];
  /** tcId lokal yang tidak ada di halaman (scSync.missingTcIds). */
  missing: string[];
  /** Pesan galat pembacaan terakhir, hanya bila status error. */
  error?: string;
  /**
   * Hasil halaman (null = NOT RUN) per tcId bentrok, dari pembacaan berhasil terakhir. Kosong sebelum pembacaan
   * pertama berhasil; UI memakainya sebagai nilai `remoteValue` pada resolveSyncConflict.
   */
  conflictRemote: Record<string, RunResult | null>;
  /** Hasil pembacaan terakhir (berganti objek tiap pembacaan), mis. untuk snackbar "diperbarui dari Confluence". */
  lastOutcome: SyncOutcome | null;
  /** Membaca sekarang. Saat pembacaan berjalan, mengembalikan promise yang sama. Tidak pernah menolak. */
  checkNow: () => Promise<void>;
  /**
   * Phase 13 (Requirement 119): pembacaan manual untuk tarik-untuk-segarkan. null bila tidak berlaku; selain itu
   * menunggu pembacaan selesai lalu mengembalikan hasilnya. Tidak pernah menolak.
   */
  refreshNow: () => Promise<SyncOutcome | null>;
};

const NONE: string[] = [];
const NO_REMOTE: Record<string, RunResult | null> = {};

export function useSharedSync(projectId: string | null | undefined, session: Session | null | undefined): SharedSyncInfo {
  const { state, loading, syncSharedProject } = useStore();
  const project = projectId ? state.projects.find((p) => p.id === projectId) : undefined;
  const eligible = !loading && !!session && !!project && syncRole(project) !== null;

  const [status, setStatus] = useState<SharedSyncStatus>('idle');
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>(undefined);
  const [lastOutcome, setLastOutcome] = useState<SyncOutcome | null>(null);
  const [conflictRemote, setConflictRemote] = useState<Record<string, RunResult | null>>(NO_REMOTE);

  // Nilai terbaru untuk dipakai penjadwal tanpa memasang ulang timer tiap render.
  const latest = useRef({ syncSharedProject, session });
  latest.current = { syncSharedProject, session };
  const schedulerRef = useRef<SyncScheduler | null>(null);
  const lastOutcomeRef = useRef<SyncOutcome | null>(null);
  const eligibleRef = useRef(eligible);
  eligibleRef.current = eligible;

  useEffect(() => {
    if (!eligible || !projectId) {
      setStatus('idle');
      return undefined;
    }
    let live = true;
    const scheduler = createSyncScheduler({
      run: async () => {
        const { syncSharedProject: sync, session: current } = latest.current;
        if (!current) return true;
        if (live) setStatus('checking');
        const out = await sync(projectId, current);
        lastOutcomeRef.current = out;
        if (!live) return out.ok;
        setLastOutcome(out);
        if (out.ok) {
          setConflictRemote(out.conflictRemote);
          setStatus(out.changed ? 'changed' : 'synced');
          setSyncedAt(new Date().toISOString());
          setError(undefined);
          return true;
        }
        if (out.reason === 'skipped') {
          // Project tidak lagi berlaku (mis. baru Completed): bukan galat, jeda tidak naik.
          setStatus('idle');
          return true;
        }
        setStatus('error');
        setError(out.message);
        if (isPageGone(out.reason)) {
          // Halaman SC sudah dihapus (Requirement 15.6): berhenti membaca untuk project ini tanpa galat berulang.
          schedulerRef.current?.stop();
          return true;
        }
        return false;
      },
    });
    schedulerRef.current = scheduler;
    scheduler.setActive(AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', (next) => scheduler.setActive(next === 'active'));
    scheduler.start();
    return () => {
      live = false;
      subscription.remove();
      scheduler.stop();
      if (schedulerRef.current === scheduler) schedulerRef.current = null;
    };
  }, [eligible, projectId]);

  const checkNow = useCallback((): Promise<void> => schedulerRef.current?.checkNow() ?? Promise.resolve(), []);

  const refreshNow = useCallback(async (): Promise<SyncOutcome | null> => {
    if (!eligibleRef.current) return null;
    lastOutcomeRef.current = null;
    await checkNow();
    return lastOutcomeRef.current;
  }, [checkNow]);

  return {
    status: eligible ? status : 'idle',
    lastSyncedAt: syncedAt ?? project?.scSync?.lastSyncedAt ?? null,
    conflicts: project?.scSync?.conflictTcIds ?? NONE,
    mismatched: project?.scSync?.mismatchedTcIds ?? NONE,
    missing: project?.scSync?.missingTcIds ?? NONE,
    ...(status === 'error' && eligible && error !== undefined && { error }),
    conflictRemote: eligible ? conflictRemote : NO_REMOTE,
    lastOutcome,
    checkNow,
    refreshNow,
  };
}
