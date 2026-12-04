// src/store/StoreProvider.tsx
// React context for the Phase 3 workspace store.
//
// - Loads the persisted state once on mount via loadState (Req 2.5, 2.6, 11.1, 11.2).
// - dispatch(reduce) applies a pure change to the in-memory state and then
//   persists it with saveState (Req 2.4, 11.3, 11.7).
// - A failed save keeps the in-memory state and sets saveError; the next
//   successful save clears it (Req 11.6).
// - The storage handle defaults to AsyncStorage and can be injected for tests.
//
// The current state is mirrored in a ref so that consecutive dispatches in the
// same tick each build on the latest state instead of a stale render snapshot.
// Saves run through a promise chain so writes reach storage in dispatch order.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { IdSeed } from '../utils/ids';
import {
  archiveActivity,
  createTestCase as createTestCaseMutation,
  recordEvidence as recordEvidenceMutation,
  restoreActivity,
  setActiveProduct as setActiveProductMutation,
  type Validated,
} from './mutations';
import {
  clearSprintRange as clearSprintRangeMutation,
  setSprintRange as setSprintRangeMutation,
} from './sprintRange';
import { deleteScenarioProject as deleteScenarioProjectCommand } from './deletion';
import { removeSeedRecords } from './seedCleanup';
import { createImportedProject, type ImportProjectInput } from './scenarioImport';
import type { ImportedCaseDraft } from '../utils/scenarioImport';
import {
  addScenarioTestCase as addScenarioTestCaseCommand,
  confirmProjectRun,
  createProject as createProjectCommand,
  deleteScenarioTestCase as deleteScenarioTestCaseCommand,
  SCENARIO_MESSAGES,
  scenarioTestCasesForProject,
  setProjectStatus,
  setRunConfluence,
  updateScenarioTestCase as updateScenarioTestCaseCommand,
  validateReadyForApproval,
} from './scenario';
import { CONFLUENCE_ALLOWED_HOST_SUFFIXES, DEVICE_LABELS } from '../constants/config';
import { confluenceClient } from '../services/confluence';
import {
  checkScTitleFree,
  publishRun as publishRunOrchestrator,
  retryPublish as retryPublishOrchestrator,
  sendTcEvidence as sendTcEvidenceOrchestrator,
  type PublishDeps,
  type PublishOutcome,
  type ScTitleCheck,
  type TcSendOutcome,
} from '../services/confluencePublish';
import { evidenceExists, evidenceFileSize } from '../services/evidenceFiles';
import { createEvidenceStorage } from '../services/evidenceStorage';
import { expoEvidenceFs } from '../services/expoAdapters';
import { confluenceCredentials } from '../utils/confluenceCredentials';
import type { Session } from '../types/session';
import { loadState, saveState, STATE_VERSION, type StorageLike } from '../services/workspaceStorage';
import type { AppState, Evidence, EvidenceInput, TestCase, TestCaseInput } from '../types/workspace';
import type {
  Project,
  ProjectInput,
  ProjectRun,
  RunTestCaseResult,
  RunTester,
  ScenarioTestCase,
  ScenarioTestCaseInput,
} from '../types/scenario';

/** Indonesian message shown when a save fails (Req 11.6). */
export const SAVE_ERROR_MESSAGE = 'Data gagal disimpan.';

// Penghapusan file evidence. remove tidak pernah melempar dan hanya menghapus uri di folder evidence.
const defaultEvidenceStorage = createEvidenceStorage(expoEvidenceFs, () => '');

/**
 * Urutan hapus project: simpan state baru dulu, lalu hapus file evidence hanya bila simpan berhasil.
 * Resolve false tanpa memanggil removeEvidence bila simpan gagal (file tetap ada, data tersimpan
 * tidak menunjuk file yang hilang). Setiap uri dipanggil tepat sekali. removeEvidence yang
 * melempar tidak membatalkan hasil: error ditelan agar UI tidak terganggu.
 */
export async function saveThenRemoveEvidence(
  save: (next: AppState) => Promise<boolean>,
  removeEvidence: (uri: string) => Promise<void>,
  next: AppState,
  evidenceUris: readonly string[],
): Promise<boolean> {
  const saved = await save(next);
  if (!saved) return false;
  await Promise.all(
    evidenceUris.map((uri) =>
      Promise.resolve()
        .then(() => removeEvidence(uri))
        .catch(() => undefined),
    ),
  );
  return true;
}

export type StoreContextValue = {
  state: AppState;
  loading: boolean;
  saveError: string | null; // Indonesian message when a save fails (Req 11.6)
  dispatch: (reduce: (s: AppState) => AppState) => void; // applies, then persists
  setActiveProduct: (productId: string | null) => void;
  createTestCase: (productId: string, input: TestCaseInput) => Validated<TestCase>;
  recordEvidence: (testCaseId: string, input: EvidenceInput) => Validated<Evidence>;
  archive: (activityId: string) => void;
  restore: (activityId: string) => void;
  // Phase 4 scenario actions
  createProject: (input: ProjectInput) => Validated<Project>;
  approveProject: (projectId: string) => Validated<Project>;
  addScenarioTestCase: (projectId: string, input: ScenarioTestCaseInput) => Validated<ScenarioTestCase>;
  updateScenarioTestCase: (testCaseId: string, input: ScenarioTestCaseInput) => Validated<ScenarioTestCase>;
  deleteScenarioTestCase: (testCaseId: string) => Validated<null>;
  deleteScenarioProject: (projectId: string) => Validated<{ evidenceUris: string[] }>;
  confirmRun: (
    projectId: string,
    results: RunTestCaseResult[],
    finishedAt: Date,
    tester: RunTester,
    folderUrl: string,
  ) => Validated<ProjectRun>;
  // Phase 8 (Revisi R1): membuat project Draft beserta test case hasil impor dalam satu commit
  createProjectFromImport: (
    input: ImportProjectInput,
    drafts: ImportedCaseDraft[],
  ) => Validated<{ projectId: string; imported: number }>;
  // Phase 9: Rentang_Kustom sprint per produk (ISO YYYY-MM-DD)
  setSprintRange: (productId: string, start: string, end: string) => void;
  clearSprintRange: (productId: string) => void;
  // Phase 4 Confluence actions (session comes from the caller)
  publishRun: (runId: string, session: Session) => Promise<PublishOutcome>;
  retryPublish: (runId: string, session: Session) => Promise<PublishOutcome>;
  // Phase 9 Requirement 15: cek judul SC sebelum persetujuan, dan kirim evidence per TC
  checkScTitle: (projectId: string, session: Session) => Promise<ScTitleCheck>;
  sendTcEvidence: (args: SendTcArgs, session: Session) => Promise<TcSendOutcome>;
};

export type SendTcArgs = {
  projectId: string;
  results: RunTestCaseResult[];
  folderUrl: string;
  testCaseNos: number[];
};

/** Dependensi publikasi dari store. Sesi dari pemanggil; kredensial dibaca dari penyimpanan aman. */
function makePublishDeps(session: Session, save: PublishDeps['save']): PublishDeps {
  return {
    client: confluenceClient,
    allowedHostSuffixes: CONFLUENCE_ALLOWED_HOST_SUFFIXES,
    deviceLabels: DEVICE_LABELS,
    session: { tokenId: session.tokenId },
    loadToken: () => confluenceCredentials.load(session.personalNumber),
    onPatRejected: () => confluenceCredentials.markExpired(session.personalNumber),
    fileExists: evidenceExists,
    fileSize: evidenceFileSize,
    uploadRetries: 2,
    save,
    now: () => new Date(),
  };
}

export const PUBLISH_BUSY_MESSAGE = 'Sedang mengirim ke Confluence';
export const PUBLISH_RUN_NOT_FOUND_MESSAGE = 'Hasil run tidak ditemukan';

const LOADING_RESULT = { ok: false, errors: { form: 'Data masih dimuat' } } as const;

const EMPTY_STATE: AppState = {
  version: STATE_VERSION,
  activeProductId: null,
  requirements: [],
  testCases: [],
  evidence: [],
  activities: [],
  projects: [],
  scenarioTestCases: [],
  projectRuns: [],
  lastFolderUrlByProduct: {},
};

const StoreContext = createContext<StoreContextValue | null>(null);

type Props = {
  children?: React.ReactNode;
  /** Storage handle; defaults to AsyncStorage. Tests pass an in-memory fake. */
  storage?: StorageLike;
  /** Menghapus satu file evidence; default evidenceStorage.remove. Tests pass a fake. */
  removeEvidence?: (uri: string) => Promise<void>;
};

export function StoreProvider({
  children,
  storage = AsyncStorage,
  removeEvidence = defaultEvidenceStorage.remove,
}: Props) {
  const [state, setState] = useState<AppState>(EMPTY_STATE);
  const [loading, setLoading] = useState(true);
  const [saveError, setSaveError] = useState<string | null>(null);

  const stateRef = useRef<AppState>(EMPTY_STATE);
  const loadingRef = useRef(true);
  const mountedRef = useRef(true);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const counterRef = useRef(0);
  const publishingRef = useRef<Set<string>>(new Set());
  const storageRef = useRef<StorageLike>(storage);
  storageRef.current = storage;
  const removeEvidenceRef = useRef(removeEvidence);
  removeEvidenceRef.current = removeEvidence;

  /** Saves `next` after earlier saves. Resolves true when the save succeeded, false when it failed. */
  const persist = useCallback((next: AppState): Promise<boolean> => {
    const target = storageRef.current;
    const saved = saveChainRef.current
      .then(() => saveState(target, next))
      .then(
        () => {
          if (mountedRef.current) setSaveError(null);
          return true;
        },
        () => {
          if (mountedRef.current) setSaveError(SAVE_ERROR_MESSAGE);
          return false;
        },
      );
    saveChainRef.current = saved.then(() => undefined);
    return saved;
  }, []);

  // Load once on mount. Seed copies saved by an earlier install are removed here,
  // and the result is saved only when something was removed (Req 19.5, 19.7).
  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    loadState(storageRef.current)
      .then(({ state: loaded }) => {
        if (cancelled) return;
        const cleaned = removeSeedRecords(loaded);
        stateRef.current = cleaned;
        setState(cleaned);
        if (cleaned !== loaded) void persist(cleaned);
      })
      .catch(() => {
        // loadState does not normally throw; keep the empty state if it does.
      })
      .finally(() => {
        if (cancelled) return;
        loadingRef.current = false;
        setLoading(false);
      });
    return () => {
      cancelled = true;
      mountedRef.current = false;
    };
  }, [persist]);

  /**
   * Applies `next` to memory and persists it. Resolves true when the save succeeded.
   * An unchanged state has nothing to save and resolves true.
   */
  const commit = useCallback(
    (next: AppState): Promise<boolean> => {
      if (next === stateRef.current) return Promise.resolve(true);
      stateRef.current = next;
      setState(next);
      return persist(next);
    },
    [persist],
  );

  const dispatch = useCallback(
    (reduce: (s: AppState) => AppState) => {
      // Changes before the load finishes would be overwritten by the loaded state.
      if (loadingRef.current) return;
      commit(reduce(stateRef.current));
    },
    [commit],
  );

  const takeSeed = useCallback((): IdSeed => ({ counter: counterRef.current, now: Date.now() }), []);

  const setActiveProduct = useCallback(
    (productId: string | null) => dispatch((s) => setActiveProductMutation(s, productId)),
    [dispatch],
  );

  const setSprintRange = useCallback(
    (productId: string, start: string, end: string) =>
      dispatch((s) => setSprintRangeMutation(s, productId, start, end)),
    [dispatch],
  );

  const clearSprintRange = useCallback(
    (productId: string) => dispatch((s) => clearSprintRangeMutation(s, productId)),
    [dispatch],
  );

  const createTestCase = useCallback(
    (productId: string, input: TestCaseInput): Validated<TestCase> => {
      if (loadingRef.current) return { ok: false, errors: { form: 'Data masih dimuat' } };
      const out = createTestCaseMutation(stateRef.current, productId, input, new Date(), takeSeed());
      if (out.result.ok) {
        counterRef.current += 2; // one Test_Case id + one Activity id
        commit(out.state);
      }
      return out.result;
    },
    [commit, takeSeed],
  );

  const recordEvidence = useCallback(
    (testCaseId: string, input: EvidenceInput): Validated<Evidence> => {
      if (loadingRef.current) return { ok: false, errors: { form: 'Data masih dimuat' } };
      const out = recordEvidenceMutation(stateRef.current, testCaseId, input, new Date(), takeSeed());
      if (out.result.ok) {
        counterRef.current += 2; // one Evidence id + one Activity id
        commit(out.state);
      }
      return out.result;
    },
    [commit, takeSeed],
  );

  const archive = useCallback(
    (activityId: string) => dispatch((s) => archiveActivity(s, activityId)),
    [dispatch],
  );

  const restore = useCallback(
    (activityId: string) => dispatch((s) => restoreActivity(s, activityId)),
    [dispatch],
  );

  const createProject = useCallback(
    (input: ProjectInput): Validated<Project> => {
      if (loadingRef.current) return LOADING_RESULT;
      const out = createProjectCommand(stateRef.current, input, new Date(), takeSeed());
      if (out.result.ok) {
        counterRef.current += 1; // one Project id
        commit(out.state);
      }
      return out.result;
    },
    [commit, takeSeed],
  );

  const approveProject = useCallback(
    (projectId: string): Validated<Project> => {
      if (loadingRef.current) return LOADING_RESULT;
      const ready = validateReadyForApproval(stateRef.current, projectId);
      if (!ready.ok) return { ok: false, errors: { form: ready.message } };
      const out = setProjectStatus(stateRef.current, projectId, 'Approved');
      if (out.result.ok) commit(out.state);
      return out.result;
    },
    [commit],
  );

  const addScenarioTestCase = useCallback(
    (projectId: string, input: ScenarioTestCaseInput): Validated<ScenarioTestCase> => {
      if (loadingRef.current) return LOADING_RESULT;
      const out = addScenarioTestCaseCommand(stateRef.current, projectId, input, takeSeed());
      if (out.result.ok) {
        counterRef.current += 1; // one test case id
        commit(out.state);
      }
      return out.result;
    },
    [commit, takeSeed],
  );

  const updateScenarioTestCase = useCallback(
    (testCaseId: string, input: ScenarioTestCaseInput): Validated<ScenarioTestCase> => {
      if (loadingRef.current) return LOADING_RESULT;
      const out = updateScenarioTestCaseCommand(stateRef.current, testCaseId, input);
      if (out.result.ok) commit(out.state);
      return out.result;
    },
    [commit],
  );

  const deleteScenarioTestCase = useCallback(
    (testCaseId: string): Validated<null> => {
      if (loadingRef.current) return LOADING_RESULT;
      const out = deleteScenarioTestCaseCommand(stateRef.current, testCaseId);
      if (out.result.ok) commit(out.state);
      return out.result;
    },
    [commit],
  );

  const deleteScenarioProject = useCallback(
    (projectId: string): Validated<{ evidenceUris: string[] }> => {
      if (loadingRef.current) return LOADING_RESULT;
      const out = deleteScenarioProjectCommand(stateRef.current, projectId, expoEvidenceFs.documentDirectory);
      if (!out.result.ok) return out.result;
      const { evidenceUris } = out.result.value;
      // Evidence files go only after the new state is saved. A failed save keeps them,
      // so the saved data never points to a missing file. Each removal is fire-and-forget:
      // it cannot throw into the UI and does not block it.
      void saveThenRemoveEvidence(commit, (uri) => removeEvidenceRef.current(uri), out.state, evidenceUris);
      return out.result;
    },
    [commit],
  );

  const confirmRun = useCallback(
    (
      projectId: string,
      results: RunTestCaseResult[],
      finishedAt: Date,
      tester: RunTester,
      folderUrl: string,
    ): Validated<ProjectRun> => {
      if (loadingRef.current) return LOADING_RESULT;
      const out = confirmProjectRun(
        stateRef.current,
        projectId,
        results,
        finishedAt,
        new Date(),
        tester,
        folderUrl,
        takeSeed(),
      );
      if (out.result.ok) {
        counterRef.current += 2; // one run id + one Activity id
        commit(out.state);
      }
      return out.result;
    },
    [commit, takeSeed],
  );

  const createProjectFromImport = useCallback(
    (
      input: ImportProjectInput,
      drafts: ImportedCaseDraft[],
    ): Validated<{ projectId: string; imported: number }> => {
      if (loadingRef.current) return LOADING_RESULT;
      const out = createImportedProject(stateRef.current, input, drafts, takeSeed());
      if (out.result.ok) {
        counterRef.current += 1 + drafts.length; // one Project id + one id per test case
        commit(out.state);
      }
      return out.result;
    },
    [commit, takeSeed],
  );

  /**
   * Runs one Confluence publish for a run. The in-flight guard keeps a double tap
   * from starting a second publish (and a second page). The session comes from the
   * caller; the BRIAM session is never read from storage here.
   */
  const runPublish = useCallback(
    async (
      runId: string,
      session: Session,
      orchestrator: typeof publishRunOrchestrator,
    ): Promise<PublishOutcome> => {
      const run = stateRef.current.projectRuns.find((r) => r.id === runId);
      if (!run) {
        return { confluence: { status: 'not_sent' }, message: PUBLISH_RUN_NOT_FOUND_MESSAGE };
      }
      if (publishingRef.current.has(runId)) {
        return { confluence: run.confluence, message: PUBLISH_BUSY_MESSAGE };
      }
      const project = stateRef.current.projects.find((p) => p.id === run.projectId);
      const testCases = stateRef.current.scenarioTestCases.filter((t) => t.projectId === run.projectId);
      const store = (c: PublishOutcome['confluence']) => commit(setRunConfluence(stateRef.current, runId, c));
      const deps = makePublishDeps(session, store);
      publishingRef.current.add(runId);
      try {
        const outcome = await orchestrator(
          {
            run,
            testCases,
            projectTitle: project?.title ?? '',
            folderUrl: project?.confluenceFolderUrl ?? null,
          },
          deps,
        );
        store(outcome.confluence);
        return outcome;
      } finally {
        publishingRef.current.delete(runId);
      }
    },
    [commit],
  );

  /**
   * Judul SC di folder project harus belum ada sebelum project disetujui (Requirement 15.4).
   * Hanya dipanggil untuk project Draft oleh layar tinjauan. Simpan Draft tidak memanggilnya (A15).
   */
  const checkScTitle = useCallback((projectId: string, session: Session): Promise<ScTitleCheck> => {
    const project = stateRef.current.projects.find((p) => p.id === projectId);
    if (!project) {
      return Promise.resolve({ ok: false, reason: 'searchFailed', message: SCENARIO_MESSAGES.projectNotFound });
    }
    return checkScTitleFree(
      { projectTitle: project.title, folderUrl: project.confluenceFolderUrl },
      makePublishDeps(session, () => undefined),
    );
  }, []);

  /** Mengirim evidence TC yang dipilih ke halaman SC yang sudah ada. Tidak mengubah state run. */
  const sendTcEvidence = useCallback((args: SendTcArgs, session: Session): Promise<TcSendOutcome> => {
    const project = stateRef.current.projects.find((p) => p.id === args.projectId);
    if (!project) {
      return Promise.resolve({ ok: false, reason: 'config', message: SCENARIO_MESSAGES.projectNotFound });
    }
    return sendTcEvidenceOrchestrator(
      {
        results: args.results,
        testCases: scenarioTestCasesForProject(stateRef.current, args.projectId),
        projectTitle: project.title,
        folderUrl: args.folderUrl,
        testCaseNos: args.testCaseNos,
      },
      makePublishDeps(session, () => undefined),
    );
  }, []);

  const publishRun = useCallback(
    (runId: string, session: Session) => runPublish(runId, session, publishRunOrchestrator),
    [runPublish],
  );

  const retryPublish = useCallback(
    (runId: string, session: Session) => runPublish(runId, session, retryPublishOrchestrator),
    [runPublish],
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      state,
      loading,
      saveError,
      dispatch,
      setActiveProduct,
      setSprintRange,
      clearSprintRange,
      createTestCase,
      recordEvidence,
      archive,
      restore,
      createProject,
      approveProject,
      addScenarioTestCase,
      updateScenarioTestCase,
      deleteScenarioTestCase,
      deleteScenarioProject,
      createProjectFromImport,
      confirmRun,
      publishRun,
      retryPublish,
      checkScTitle,
      sendTcEvidence,
    }),
    [
      state,
      loading,
      saveError,
      dispatch,
      setActiveProduct,
      setSprintRange,
      clearSprintRange,
      createTestCase,
      recordEvidence,
      archive,
      restore,
      createProject,
      approveProject,
      addScenarioTestCase,
      updateScenarioTestCase,
      deleteScenarioTestCase,
      deleteScenarioProject,
      createProjectFromImport,
      confirmRun,
      publishRun,
      retryPublish,
      checkScTitle,
      sendTcEvidence,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

/** Access the store. Must be used inside StoreProvider. */
export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore harus dipakai di dalam StoreProvider');
  return ctx;
}

export default StoreProvider;
