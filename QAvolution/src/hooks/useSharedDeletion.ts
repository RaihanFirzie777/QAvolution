// src/hooks/useSharedDeletion.ts
// Phase 11 Part 2 task 23.2 (Requirement 15.1, 15.2, 15.4, 15.5, 15.7): alur "Hapus semua" untuk satu project di
// sisi UI. Memegang status dialog (menyiapkan, konfirmasi, progres, gagal) dan merangkai klien Jira dan Confluence.
// Dipakai ProjectDetailScreen (mulai dari pilihan hapus dan tombol "Hapus sekarang") dan DeleteRequestBanner
// (pengaju mengeksekusi setelah semua setuju). Dialognya dirender oleh components/DeleteFlowDialogs.
// Logika murni dan jaringan ada di store/collabDelete (diuji dengan klien palsu).
import { useCallback, useMemo, useRef, useState } from 'react';

import { useSnackbar } from '../components/SnackbarProvider';
import { useI18n } from '../i18n/I18nProvider';
import { useBackClosable } from '../navigation/OverlayStack';
import { PUBLISH_MESSAGES } from '../services/confluencePublish';
import { fetchDisplayName } from '../services/profile';
import { createJiraClient } from '../services/jiraClient';
import type { JiraFetchFn } from '../services/jira';
import type { DeletionProgress, DeletionReport } from '../services/scDelete';
import type { ScMeta } from '../services/scCollab';
import { planCounts, runSharedDeletion, startSharedDelete } from '../store/collabDelete';
import { scenarioTestCasesForProject } from '../store/scenario';
import { makePublishDeps, useStore } from '../store/StoreProvider';
import type { Project } from '../types/scenario';
import type { Session } from '../types/session';
import type { DeleteRequest } from '../utils/deleteApproval';
import { haptic } from '../utils/haptics';
import { jiraCredentials } from '../utils/jiraCredentials';

// Fetch global untuk klien Jira (sama dengan StoreProvider).
const globalJiraFetch: JiraFetchFn = (url, init) => fetch(url, init);

export type DeletionFlow =
  | { kind: 'idle' }
  | { kind: 'preparing'; projectId: string }
  | {
      kind: 'confirm';
      projectId: string;
      title: string;
      tests: number;
      testSets: number;
      skippedTc: number;
    }
  | { kind: 'running'; projectId: string; progress: DeletionProgress | null }
  | {
      kind: 'failed';
      projectId: string;
      /** Tahap yang berhenti; 'start' berarti gagal sebelum penghapusan (collaborator, meta, atau permintaan). */
      stage: 'start' | 'tests' | 'testSet' | 'page' | 'local';
      message: string;
      report: DeletionReport | null;
    };

export type SharedDeletionRunner = {
  flow: DeletionFlow;
  /** "Hapus semua": baca collaborator lalu konfirmasi (tanpa collaborator lain) atau buat permintaan. */
  start: (projectId: string) => void;
  /** Menjalankan penghapusan langsung (permintaan yang sudah disetujui semua). Konfirmasi dilakukan pemanggil. */
  execute: (projectId: string) => void;
  /** Konfirmasi ringkasan pada jalur tanpa collaborator lain. */
  confirm: () => void;
  /** Mengulang langkah terakhir yang gagal (aman diulang). */
  retry: () => void;
  close: () => void;
};

export type UseSharedDeletionOptions = {
  session: Session | null | undefined;
  /** Permintaan hapus dibuat (existing true: sudah ada permintaan aktif, tidak ditimpa). */
  onRequested?: (projectId: string, request: DeleteRequest, existing: boolean) => void;
  /** Penghapusan selesai dan project lokal sudah dihapus. */
  onDeleted?: (projectId: string) => void;
};

function newRequestId(): string {
  return `del-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function useSharedDeletion({ session, onRequested, onDeleted }: UseSharedDeletionOptions): SharedDeletionRunner {
  const { state, deleteScenarioProject } = useStore();
  const { t } = useI18n();
  const snackbar = useSnackbar();
  const [flow, setFlow] = useState<DeletionFlow>({ kind: 'idle' });

  // Nilai terbaru untuk callback tanpa membuat ulang fungsi tiap render.
  const latest = useRef({ state, deleteScenarioProject, t, snackbar, session, onRequested, onDeleted });
  latest.current = { state, deleteScenarioProject, t, snackbar, session, onRequested, onDeleted };
  const busyRef = useRef(false);
  const retryRef = useRef<(() => void) | null>(null);
  const confirmedMetaRef = useRef<{ projectId: string; meta: ScMeta | null } | null>(null);

  // Back sistem menutup dialog hasil atau konfirmasi, tetapi tidak saat sedang bekerja.
  useBackClosable(flow.kind === 'confirm' || flow.kind === 'failed', () => setFlow({ kind: 'idle' }));

  const projectOf = (projectId: string): Project | undefined =>
    latest.current.state.projects.find((p) => p.id === projectId);

  const deps = () => {
    const { session: current } = latest.current;
    if (!current) return null;
    return {
      publish: makePublishDeps(current, () => undefined),
      jira: createJiraClient(() => jiraCredentials.load(current.personalNumber), globalJiraFetch),
      session: current,
    };
  };

  const run: (projectId: string, meta: ScMeta | null | undefined) => void = useCallback((projectId: string, meta: ScMeta | null | undefined) => {
    const project = projectOf(projectId);
    const d = deps();
    if (!project || !d || busyRef.current) return;
    busyRef.current = true;
    retryRef.current = () => run(projectId, meta);
    setFlow({ kind: 'running', projectId, progress: null });
    const tcIds = scenarioTestCasesForProject(latest.current.state, projectId).map((tc) => tc.id);
    void runSharedDeletion(
      { project, tcIds, meta },
      {
        publish: d.publish,
        jira: d.jira,
        onProgress: (progress) => setFlow({ kind: 'running', projectId, progress }),
      },
    )
      .then((res) => {
        const { t: tr, snackbar: sb, deleteScenarioProject: removeLocal, onDeleted: done } = latest.current;
        if (!res.ok) {
          haptic.error();
          if (res.stage === 'meta') {
            setFlow({ kind: 'failed', projectId, stage: 'start', message: tr('cdel.err.meta', { message: res.message }), report: null });
          } else {
            setFlow({ kind: 'failed', projectId, stage: res.stage, message: res.message, report: res.report });
          }
          return;
        }
        // Semua yang jauh sudah terhapus: hapus salinan lokal (jalur hapus yang sudah ada).
        const local = removeLocal(projectId);
        if (!local.ok) {
          haptic.error();
          setFlow({ kind: 'failed', projectId, stage: 'local', message: tr('cdel.err.local'), report: res.report });
          return;
        }
        haptic.success();
        sb.show(tr('sc.snack.projectDeleted'));
        setFlow({ kind: 'idle' });
        done?.(projectId);
      })
      .catch(() => {
        haptic.error();
        setFlow({ kind: 'failed', projectId, stage: 'start', message: PUBLISH_MESSAGES.unexpected, report: null });
      })
      .finally(() => {
        busyRef.current = false;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start: (projectId: string) => void = useCallback(
    (projectId: string) => {
      const project = projectOf(projectId);
      const d = deps();
      if (!project || !d || busyRef.current) return;
      busyRef.current = true;
      retryRef.current = () => start(projectId);
      setFlow({ kind: 'preparing', projectId });
      void (async () => {
        try {
          const { state: s, t: tr } = latest.current;
          const known = project.collaborators?.find((c) => c.pn === d.session.personalNumber)?.name?.trim() ?? '';
          let name = known;
          if (name === '') {
            try {
              name = ((await fetchDisplayName(d.session.tokenId)) ?? '').trim();
            } catch {
              name = '';
            }
          }
          const out = await startSharedDelete(
            {
              project,
              tcIds: scenarioTestCasesForProject(s, projectId).map((tc) => tc.id),
              self: { pn: d.session.personalNumber, name: name !== '' ? name : d.session.personalNumber },
              newId: newRequestId,
            },
            { publish: d.publish, jira: d.jira },
          );
          if (out.kind === 'failed') {
            haptic.error();
            const key = out.stage === 'collaborators' ? 'cdel.err.collab' : out.stage === 'meta' ? 'cdel.err.meta' : 'cdel.err.request';
            setFlow({ kind: 'failed', projectId, stage: 'start', message: tr(key, { message: out.message }), report: null });
            return;
          }
          if (out.kind === 'requested') {
            setFlow({ kind: 'idle' });
            latest.current.onRequested?.(projectId, out.request, out.existing);
            return;
          }
          confirmedMetaRef.current = { projectId, meta: out.meta };
          const counts = planCounts(out.plan);
          setFlow({
            kind: 'confirm',
            projectId,
            title: project.title.trim(),
            tests: counts.tests,
            testSets: counts.testSets,
            skippedTc: out.plan.skippedTcWithoutKey,
          });
        } catch {
          setFlow({ kind: 'failed', projectId, stage: 'start', message: PUBLISH_MESSAGES.unexpected, report: null });
        } finally {
          busyRef.current = false;
        }
      })();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const execute = useCallback(
    (projectId: string) => run(projectId, undefined),
    [run],
  );

  const flowRef = useRef(flow);
  flowRef.current = flow;

  const confirm = useCallback(() => {
    const pending = confirmedMetaRef.current;
    if (flowRef.current.kind !== 'confirm' || !pending) return;
    run(pending.projectId, pending.meta);
  }, [run]);

  const retry = useCallback(() => retryRef.current?.(), []);
  const close = useCallback(() => {
    if (busyRef.current) return;
    setFlow({ kind: 'idle' });
  }, []);

  return useMemo(
    () => ({ flow, start, execute, confirm, retry, close }),
    [flow, start, execute, confirm, retry, close],
  );
}
