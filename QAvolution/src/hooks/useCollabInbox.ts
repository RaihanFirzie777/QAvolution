// src/hooks/useCollabInbox.ts
// Phase 11 Part 2 task 23.2 (Requirement 15.3): pengecekan berkala permintaan hapus project bersama.
//
// Dipasang sekali di MainTabNavigator. Memeriksa saat dipasang, saat tab berpindah ke Dashboard atau Workspace, saat
// aplikasi kembali 'active', dan tiap 30 detik selama aplikasi aktif, satu permintaan sekaligus, dengan jeda naik 60,
// 120, 300 detik saat semua project gagal dibaca (createSyncScheduler). Berhenti saat unmount, aplikasi di latar
// belakang, atau tidak ada project bersama. Galat jaringan dan PAT tidak menampilkan apa pun (diam).
// Hasilnya dibagikan lewat CollabInboxContext ke banner dan Detail project (useCollabInboxApi).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { collabInputOf } from '../store/collabSync';
import { checkDeleteRequests, createInboxMemory, inboxEligible, inboxItemKey } from '../store/collabInbox';
import type { InboxItem, InboxMemory } from '../store/collabInbox';
import { makePublishDeps, useStore } from '../store/StoreProvider';
import { cancelDeleteRequest, submitDecision } from '../services/scDelete';
import type { Session } from '../types/session';
import type { DeleteRequest } from '../utils/deleteApproval';
import { createSyncScheduler } from '../utils/syncScheduler';
import type { SyncScheduler } from '../utils/syncScheduler';

export type InboxActionResult = { ok: true } | { ok: false; message: string };

export type CollabInboxApi = {
  /** Item terurut menurut prioritas (sortInbox). */
  items: InboxItem[];
  /** Permintaan terbaca terakhir per projectId (null = tidak ada). Tidak ada entri bila belum terbaca. */
  requests: Record<string, DeleteRequest | null>;
  /** Memeriksa sekarang (promise yang sama bila sedang memeriksa). Tidak pernah menolak. */
  refresh: () => Promise<void>;
  /** Memperbarui permintaan di memori segera setelah dibuat atau dibatalkan dari layar lain. */
  setRequest: (projectId: string, request: DeleteRequest | null) => void;
  /** Setujui atau Tolak lewat submitDecision. */
  decide: (item: InboxItem, decision: 'approved' | 'rejected') => Promise<InboxActionResult>;
  /**
   * Menandai item sekali-tampil (rejected, expired, deletedByOther) sudah dilihat. rejected dan expired juga
   * membersihkan permintaan di halaman (cancelDeleteRequest, tanpa menunggu hasil).
   */
  dismiss: (item: InboxItem) => void;
  /** Membatalkan permintaan project ini (pengaju). */
  cancelRequest: (projectId: string) => Promise<InboxActionResult>;
  /** true sekali per (project, permintaan, status): dialog otomatis hanya dibuka pada pemanggilan pertama. */
  claimDialog: (item: InboxItem) => boolean;
};

const NO_ITEMS: InboxItem[] = [];
const NO_REQUESTS: Record<string, DeleteRequest | null> = {};

const NOOP: CollabInboxApi = {
  items: NO_ITEMS,
  requests: NO_REQUESTS,
  refresh: () => Promise.resolve(),
  setRequest: () => undefined,
  decide: () => Promise.resolve({ ok: false, message: '' }),
  dismiss: () => undefined,
  cancelRequest: () => Promise.resolve({ ok: false, message: '' }),
  claimDialog: () => false,
};

export const CollabInboxContext = createContext<CollabInboxApi>(NOOP);

/** Akses hasil useCollabInbox dari komponen di bawah MainTabNavigator. Di luar provider: semua aksi kosong. */
export function useCollabInboxApi(): CollabInboxApi {
  return useContext(CollabInboxContext);
}

/** Tab yang memicu pengecekan saat dipilih (Requirement 15.3). */
const CHECK_TABS: readonly string[] = ['dashboard', 'workspace'];

export function useCollabInbox(session: Session | null | undefined, activeTab: string): CollabInboxApi {
  const { state, loading } = useStore();
  const [items, setItems] = useState<InboxItem[]>(NO_ITEMS);
  const [requests, setRequests] = useState<Record<string, DeleteRequest | null>>(NO_REQUESTS);

  const projectsRef = useRef(state.projects);
  projectsRef.current = state.projects;
  const sessionRef = useRef(session ?? null);
  sessionRef.current = session ?? null;
  const memoryRef = useRef<InboxMemory | null>(null);
  if (memoryRef.current === null) memoryRef.current = createInboxMemory();
  const schedulerRef = useRef<SyncScheduler | null>(null);

  const personalNumber = session?.personalNumber ?? '';
  // Hanya project bersama yang diperiksa; tanpa satu pun, tidak ada timer dan tidak ada permintaan jaringan.
  const eligibleKey = state.projects
    .filter(inboxEligible)
    .map((p) => p.id)
    .join(',');
  const enabled = !loading && personalNumber !== '' && eligibleKey !== '';

  useEffect(() => {
    if (!enabled) {
      setItems((prev) => (prev.length === 0 ? prev : NO_ITEMS));
      return undefined;
    }
    let live = true;
    const scheduler = createSyncScheduler({
      run: async () => {
        const current = sessionRef.current;
        if (!current) return true;
        const out = await checkDeleteRequests(projectsRef.current, current, {
          publish: makePublishDeps(current, () => undefined),
          memory: memoryRef.current ?? undefined,
        });
        if (!live) return true;
        setItems(out.items);
        if (Object.keys(out.requests).length > 0) setRequests((prev) => ({ ...prev, ...out.requests }));
        // Galat (jaringan, PAT, izin) tidak ditampilkan; hanya menaikkan jeda bila tidak ada project yang terbaca.
        return !(out.checked > 0 && out.errors === out.checked);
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
  }, [enabled, personalNumber]);

  // Pindah ke Dashboard atau Workspace: periksa sekarang (bergabung dengan pembacaan yang sedang berjalan).
  useEffect(() => {
    if (!enabled || !CHECK_TABS.includes(activeTab)) return;
    void schedulerRef.current?.checkNow().catch(() => undefined);
  }, [activeTab, enabled]);

  const refresh = useCallback((): Promise<void> => schedulerRef.current?.checkNow() ?? Promise.resolve(), []);

  const setRequest = useCallback((projectId: string, request: DeleteRequest | null) => {
    setRequests((prev) => ({ ...prev, [projectId]: request }));
  }, []);

  const inputOf = useCallback((projectId: string) => {
    const project = projectsRef.current.find((p) => p.id === projectId);
    return project ? collabInputOf(project) : null;
  }, []);

  const decide = useCallback(
    async (item: InboxItem, decision: 'approved' | 'rejected'): Promise<InboxActionResult> => {
      const current = sessionRef.current;
      const input = inputOf(item.projectId);
      if (item.kind !== 'approvalNeeded' || !current || !input) return { ok: false, message: '' };
      const res = await submitDecision(
        input,
        { pn: current.personalNumber, decision, now: new Date() },
        makePublishDeps(current, () => undefined),
      );
      if (!res.ok) return { ok: false, message: res.message };
      setItems((prev) => prev.filter((i) => !(i.projectId === item.projectId && i.kind === 'approvalNeeded')));
      setRequests((prev) => ({ ...prev, [item.projectId]: res.request }));
      void schedulerRef.current?.checkNow().catch(() => undefined);
      return { ok: true };
    },
    [inputOf],
  );

  const dismiss = useCallback(
    (item: InboxItem) => {
      const key = inboxItemKey(item);
      memoryRef.current?.seen.mark(key);
      setItems((prev) => prev.filter((i) => inboxItemKey(i) !== key));
      const current = sessionRef.current;
      const input = inputOf(item.projectId);
      if ((item.kind === 'rejected' || item.kind === 'expired') && current && input) {
        // Membersihkan permintaan lama; gagal tidak masalah karena penanda lokal sudah mencegah tampil ulang.
        void cancelDeleteRequest(input, makePublishDeps(current, () => undefined)).then(
          (r) => {
            if (r.ok) setRequests((prev) => ({ ...prev, [item.projectId]: null }));
          },
          () => undefined,
        );
      }
    },
    [inputOf],
  );

  const cancelRequest = useCallback(
    async (projectId: string): Promise<InboxActionResult> => {
      const current = sessionRef.current;
      const input = inputOf(projectId);
      if (!current || !input) return { ok: false, message: '' };
      const res = await cancelDeleteRequest(input, makePublishDeps(current, () => undefined));
      if (!res.ok) return { ok: false, message: res.message };
      setRequests((prev) => ({ ...prev, [projectId]: null }));
      setItems((prev) => prev.filter((i) => i.projectId !== projectId || i.kind === 'deletedByOther'));
      return { ok: true };
    },
    [inputOf],
  );

  const claimDialog = useCallback((item: InboxItem): boolean => {
    const memory = memoryRef.current;
    if (!memory) return false;
    const key = `dialog|${inboxItemKey(item)}`;
    if (memory.seen.has(key)) return false;
    memory.seen.mark(key);
    return true;
  }, []);

  return useMemo(
    () => ({ items, requests, refresh, setRequest, decide, dismiss, cancelRequest, claimDialog }),
    [items, requests, refresh, setRequest, decide, dismiss, cancelRequest, claimDialog],
  );
}
