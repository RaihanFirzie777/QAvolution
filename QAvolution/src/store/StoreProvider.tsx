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

import type { IssueRow } from '../utils/defectIssueRow';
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
  applyJiraStatusesToGroups as applyJiraStatusesToGroupsMutation,
  deleteDefectGroup as deleteDefectGroupMutation,
  markDefectAttachment as markDefectAttachmentMutation,
  markDefectCreated as markDefectCreatedMutation,
  removeDefectByKey as removeDefectByKeyMutation,
  saveDefectGroup as saveDefectGroupMutation,
} from './defectGroups';
import type { DefectGroup } from '../utils/defectGroup';
import {
  clearSprintRange as clearSprintRangeMutation,
  setSprintRange as setSprintRangeMutation,
} from './sprintRange';
import {
  recordDefectActivity as recordDefectActivityMutation,
  type DefectActivityType,
} from './defectActivity';
import { deleteScenarioProject as deleteScenarioProjectCommand } from './deletion';
import { removeSeedRecords } from './seedCleanup';
import { createImportedProject, type ImportProjectInput } from './scenarioImport';
import type { ImportedCaseDraft } from '../utils/scenarioImport';
import {
  addScenarioTestCase as addScenarioTestCaseCommand,
  confirmProjectRun,
  createProject as createProjectCommand,
  deleteScenarioTestCase as deleteScenarioTestCaseCommand,
  markProjectCompleted as markProjectCompletedCommand,
  recordProjectActivity,
  renameProject as renameProjectCommand,
  recordTcSendDraft,
  type ProjectAction,
  SCENARIO_MESSAGES,
  saveProjectDraft,
  scenarioTestCasesForProject,
  setProjectJiraScPagePatched,
  setProjectJiraTestKey,
  setProjectJiraTestSet,
  setProjectJiraTestSetLinked,
  setProjectScPage,
  setProjectStatus,
  setRunConfluence,
  updateScenarioTestCase as updateScenarioTestCaseCommand,
  validateReadyForApproval,
} from './scenario';
import { CONFLUENCE_ALLOWED_HOST_SUFFIXES, DEVICE_LABELS } from '../constants/config';
import { confluenceClient } from '../services/confluence';
import {
  createScSkeleton,
  updateScPageJiraMacros,
  PUBLISH_MESSAGES,
  publishRun as publishRunOrchestrator,
  retryPublish as retryPublishOrchestrator,
  sendTcEvidence as sendTcEvidenceOrchestrator,
  type PublishDeps,
  type PublishOutcome,
  type TcSendOutcome,
} from '../services/confluencePublish';
import { createScPageForApproval, type ApprovalPageOutcome } from './scenarioApproval';
import {
  JIRA_SYNC_UNEXPECTED_MESSAGE,
  syncJiraTestsForProject,
  testCasesWithoutJiraTest,
  type JiraSyncOutcome,
  type JiraSyncResult,
} from './scenarioJira';
import { createJiraClient } from '../services/jiraClient';
import type { JiraFetchFn } from '../services/jira';
import { jiraCredentials } from '../utils/jiraCredentials';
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
  // Phase 4 scenario actions. `action` menentukan jenis entri Recent History (Req 26).
  createProject: (input: ProjectInput, action?: ProjectAction) => Validated<Project>;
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
  /** Menyimpan draft hasil TC project (Pass/Fail/Blocked dan evidence). Tidak mengubah status. */
  saveRunDraft: (projectId: string, results: RunTestCaseResult[]) => void;
  /** Tombol "Tandai selesai": Approved -> Completed. Satu-satunya jalan ke Completed. */
  markProjectCompleted: (projectId: string, tester: RunTester) => Validated<Project>;
  /** Mengganti nama project Draft (Req 69). Tidak mengubah status dan tidak menambah Recent History. */
  renameProject: (projectId: string, title: string) => Validated<Project>;
  // Phase 8 (Revisi R1): membuat project Draft beserta test case hasil impor dalam satu commit
  createProjectFromImport: (
    input: ImportProjectInput,
    drafts: ImportedCaseDraft[],
    action?: ProjectAction,
  ) => Validated<{ projectId: string; imported: number }>;
  // Phase 9: Rentang_Kustom sprint per produk (ISO YYYY-MM-DD)
  setSprintRange: (productId: string, start: string, end: string) => void;
  clearSprintRange: (productId: string) => void;
  // Phase 10 Part 3: Defect Tracker (Defect_Group)
  /** Upsert per id dengan updatedAt = sekarang. */
  saveDefectGroup: (group: DefectGroup) => void;
  /** true bila terhapus; false bila tidak ada, sudah punya tiket, atau data masih dimuat. */
  deleteDefectGroup: (groupId: string) => boolean;
  markDefectCreated: (groupId: string, defectId: string, jiraKey: string) => void;
  markDefectAttachment: (groupId: string, defectId: string, ok: boolean, note?: string) => void;
  applyJiraStatusesToGroups: (issues: readonly IssueRow[]) => void;
  /** Membuang catatan lokal defect ber-key itu dari semua kelompok (kelompok kosong ikut dibuang). */
  removeDefectByKey: (jiraKey: string) => void;
  /**
   * Requirement 44: satu entri Recent History pada produk aktif, satu commit.
   * Dilewati tanpa galat bila tidak ada produk aktif atau data masih dimuat.
   */
  recordDefectActivity: (type: DefectActivityType, description: string) => void;
  // Phase 4 Confluence actions (session comes from the caller)
  publishRun: (runId: string, session: Session) => Promise<PublishOutcome>;
  retryPublish: (runId: string, session: Session) => Promise<PublishOutcome>;
  // Phase 9 Requirement 15 (task 32.1): Setuju dan Lanjutkan membuat halaman SC lalu menyetujui project
  approveProjectWithSc: (projectId: string, session: Session) => Promise<ApprovalPageOutcome>;
  // Phase 9 Requirement 99.3: ulangi sinkronisasi Test Set dan Test Jira dari Continue testing
  syncJiraTestsForProjectNow: (projectId: string, session: Session) => Promise<JiraSyncResult>;
  // Phase 9 Requirement 15: kirim evidence per TC
  sendTcEvidence: (args: SendTcArgs, session: Session) => Promise<TcSendOutcome>;
};

export type SendTcArgs = {
  projectId: string;
  results: RunTestCaseResult[];
  folderUrl: string;
  testCaseNos: number[];
  /**
   * false bila aksi ini sudah dicatat sebagai Update status (hasil disimpan dalam klik yang sama),
   * supaya satu klik tidak menghasilkan dua entri (Requirement 29.4). Default true.
   */
  logActivity?: boolean;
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
export const PUBLISH_RUN_NOT_FOUND_MESSAGE = 'Hasil testing tidak ditemukan';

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

// Fetch global untuk klien Jira. Dibungkus agar sesuai dengan tipe JiraFetchFn (sama seperti komponen Jira).
const globalJiraFetch: JiraFetchFn = (url, init) => fetch(url, init);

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
  const approvingRef = useRef<Set<string>>(new Set());
  const syncingJiraRef = useRef<Set<string>>(new Set());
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

  const saveDefectGroup = useCallback(
    (group: DefectGroup) => dispatch((s) => saveDefectGroupMutation(s, group, new Date().toISOString())),
    [dispatch],
  );
  const deleteDefectGroup = useCallback(
    (groupId: string): boolean => {
      if (loadingRef.current) return false;
      const next = deleteDefectGroupMutation(stateRef.current, groupId);
      if (next === stateRef.current) return false;
      commit(next);
      return true;
    },
    [commit],
  );
  const markDefectCreated = useCallback(
    (groupId: string, defectId: string, jiraKey: string) =>
      dispatch((s) => markDefectCreatedMutation(s, groupId, defectId, jiraKey, new Date().toISOString())),
    [dispatch],
  );
  const markDefectAttachment = useCallback(
    (groupId: string, defectId: string, ok: boolean, note?: string) =>
      dispatch((s) => markDefectAttachmentMutation(s, groupId, defectId, ok, note, new Date().toISOString())),
    [dispatch],
  );
  const applyJiraStatusesToGroups = useCallback(
    (issues: readonly IssueRow[]) => dispatch((s) => applyJiraStatusesToGroupsMutation(s, issues)),
    [dispatch],
  );
  const removeDefectByKey = useCallback(
    (jiraKey: string) => dispatch((s) => removeDefectByKeyMutation(s, jiraKey)),
    [dispatch],
  );
  const recordDefectActivity = useCallback(
    (type: DefectActivityType, description: string) => {
      if (loadingRef.current) return;
      const productId = stateRef.current.activeProductId;
      if (productId === null) return;
      counterRef.current += 1; // one Activity id
      commit(recordDefectActivityMutation(stateRef.current, productId, type, description, new Date(), takeSeed()));
    },
    [commit, takeSeed],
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

  /** Menambah satu entri Recent History lalu menyimpan state; satu commit untuk perubahan dan catatannya. */
  const commitWithActivity = useCallback(
    (next: AppState, project: Pick<Project, 'productId' | 'title'>, action: ProjectAction) => {
      counterRef.current += 1; // one Activity id
      commit(recordProjectActivity(next, project, action, new Date(), takeSeed()));
    },
    [commit, takeSeed],
  );

  const createProject = useCallback(
    (input: ProjectInput, action: ProjectAction = 'create'): Validated<Project> => {
      if (loadingRef.current) return LOADING_RESULT;
      const out = createProjectCommand(stateRef.current, input, new Date(), takeSeed());
      if (out.result.ok) {
        counterRef.current += 1; // one Project id
        commitWithActivity(out.state, out.result.value, action);
      }
      return out.result;
    },
    [commitWithActivity, takeSeed],
  );

  const approveProject = useCallback(
    (projectId: string): Validated<Project> => {
      if (loadingRef.current) return LOADING_RESULT;
      const ready = validateReadyForApproval(stateRef.current, projectId);
      if (!ready.ok) return { ok: false, errors: { form: ready.message } };
      const out = setProjectStatus(stateRef.current, projectId, 'Approved');
      if (out.result.ok) commitWithActivity(out.state, out.result.value, 'approve');
      return out.result;
    },
    [commitWithActivity],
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
      const project = stateRef.current.projects.find((p) => p.id === projectId);
      const out = deleteScenarioProjectCommand(stateRef.current, projectId, expoEvidenceFs.documentDirectory);
      if (!out.result.ok || !project) return out.result;
      const { evidenceUris } = out.result.value;
      // Entri hapus dicatat di state yang sama dengan penghapusan, sehingga tersimpan bersama.
      const next = recordProjectActivity(out.state, project, 'delete', new Date(), takeSeed());
      counterRef.current += 1; // one Activity id
      // Evidence files go only after the new state is saved. A failed save keeps them,
      // so the saved data never points to a missing file. Each removal is fire-and-forget:
      // it cannot throw into the UI and does not block it.
      void saveThenRemoveEvidence(commit, (uri) => removeEvidenceRef.current(uri), next, evidenceUris);
      return out.result;
    },
    [commit, takeSeed],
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

  const saveRunDraft = useCallback(
    (projectId: string, results: RunTestCaseResult[]) => {
      // Draft disimpan setiap status atau evidence berubah. Tidak ada id baru yang dibuat di sini.
      if (loadingRef.current) return;
      commit(saveProjectDraft(stateRef.current, projectId, results));
    },
    [commit],
  );

  const markProjectCompleted = useCallback(
    (projectId: string, tester: RunTester): Validated<Project> => {
      if (loadingRef.current) return LOADING_RESULT;
      const out = markProjectCompletedCommand(stateRef.current, projectId, tester, new Date(), takeSeed());
      if (out.result.ok) {
        counterRef.current += 1; // one ProjectRun id, when a run is created (Activity id is added below)
        commitWithActivity(out.state, out.result.value, 'complete');
      }
      return out.result;
    },
    [commitWithActivity, takeSeed],
  );

  // Mengganti nama project Draft. Hanya commit: tidak ada Activity baru, status tidak berubah.
  const renameProject = useCallback(
    (projectId: string, title: string): Validated<Project> => {
      if (loadingRef.current) return LOADING_RESULT;
      const out = renameProjectCommand(stateRef.current, projectId, title);
      if (out.result.ok) commit(out.state);
      return out.result;
    },
    [commit],
  );

  const createProjectFromImport = useCallback(
    (
      input: ImportProjectInput,
      drafts: ImportedCaseDraft[],
      action: ProjectAction = 'create',
    ): Validated<{ projectId: string; imported: number }> => {
      if (loadingRef.current) return LOADING_RESULT;
      const out = createImportedProject(stateRef.current, input, drafts, takeSeed());
      if (out.result.ok) {
        counterRef.current += 1 + drafts.length; // one Project id + one id per test case
        const { projectId } = out.result.value;
        const project = out.state.projects.find((p) => p.id === projectId);
        if (project) commitWithActivity(out.state, project, action);
        else commit(out.state);
      }
      return out.result;
    },
    [commit, commitWithActivity, takeSeed],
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
            scPage: project?.scPage ?? null,
            jiraTestKeys: project?.jiraTestKeys,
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
   * Langkah Jira sebelum halaman SC dibuat (Phase 9 task 123.1, Requirement 93.6 sampai 93.8).
   * Tidak melempar dan tidak menghentikan pembuatan SC Page. Key disimpan begitu tiap langkah berhasil,
   * sehingga tekan ulang hanya mencoba TC yang belum punya key.
   */
  const syncJiraTests = useCallback(
    async (projectId: string, personalNumber: string): Promise<JiraSyncOutcome> => {
      const project = stateRef.current.projects.find((p) => p.id === projectId);
      if (!project) return { status: 'failed', message: SCENARIO_MESSAGES.projectNotFound };
      const client = createJiraClient(() => jiraCredentials.load(personalNumber), globalJiraFetch);
      try {
        // Tiap commit membaca stateRef.current yang sudah diperbarui commit sebelumnya (commit mengisi ref
        // secara sinkron), sehingga key Test Set dan key Test tidak saling menimpa.
        return await syncJiraTestsForProject(
          { project, testCases: scenarioTestCasesForProject(stateRef.current, projectId), now: new Date() },
          client,
          {
            onTestSetCreated: (key) => {
              void commit(setProjectJiraTestSet(stateRef.current, projectId, key));
            },
            onTestSetLinked: () => {
              void commit(setProjectJiraTestSetLinked(stateRef.current, projectId));
            },
            onTestCreated: (tcId, key) => {
              void commit(setProjectJiraTestKey(stateRef.current, projectId, tcId, key));
            },
          },
        );
      } catch {
        // Jalur Jira tidak boleh menggagalkan pembuatan SC Page (Requirement 93.8).
        return { status: 'failed', message: JIRA_SYNC_UNEXPECTED_MESSAGE };
      }
    },
    [commit],
  );

  /**
   * Requirement 100: setelah sinkronisasi Jira, tulis macro Test ke SC Page yang sudah ada. Membaca
   * stateRef.current setelah commit key terakhir. Tidak pernah melempar dan tidak mengubah hasil Jira;
   * kegagalan hanya menjadi scPageWarning. Penanda jiraScPagePatched diset bila semua TC punya key
   * dan halaman berhasil diperiksa atau diperbarui.
   */
  const patchScPageAfterSync = useCallback(
    async (projectId: string, session: Session): Promise<{ scPageUpdated?: boolean; scPageWarning?: string }> => {
      try {
        const project = stateRef.current.projects.find((p) => p.id === projectId);
        const pageId = project?.scPage?.pageId;
        if (!project || !pageId) return {};
        const testCases = scenarioTestCasesForProject(stateRef.current, projectId);
        const keys = project.jiraTestKeys ?? {};
        if (!testCases.some((tc) => (keys[tc.id] ?? '').trim() !== '')) return {};
        const out = await updateScPageJiraMacros(
          {
            folderUrl: project.confluenceFolderUrl,
            pageId,
            testCaseIds: testCases.map((tc) => tc.id),
            jiraTestKeys: keys,
          },
          makePublishDeps(session, () => undefined),
        );
        if (!out.ok) return { scPageWarning: out.message };
        if (out.pageError !== undefined) return { scPageWarning: out.pageError };
        if (testCasesWithoutJiraTest(testCases, keys).length === 0) {
          commit(setProjectJiraScPagePatched(stateRef.current, projectId));
        }
        if (out.missing.length > 0) {
          const list = out.missing.map((n) => `TC${String(n).padStart(2, '0')}`).join(', ');
          return { scPageUpdated: out.changed, scPageWarning: `${list} tidak ditemukan di SC Page` };
        }
        return { scPageUpdated: out.changed };
      } catch {
        return { scPageWarning: PUBLISH_MESSAGES.unexpected };
      }
    },
    [commit],
  );

  /** Sinkronisasi Jira yang sama dengan saat SC Page dibuat, dipakai tombol di Continue testing (Requirement 99.3). */
  const syncJiraTestsForProjectNow = useCallback(
    async (projectId: string, session: Session): Promise<JiraSyncResult> => {
      if (syncingJiraRef.current.has(projectId)) {
        return { status: 'failed', message: 'Sinkronisasi Jira sedang berjalan' };
      }
      syncingJiraRef.current.add(projectId);
      try {
        const jira = await syncJiraTests(projectId, session.personalNumber);
        const scPage = await patchScPageAfterSync(projectId, session);
        return { ...jira, ...scPage };
      } finally {
        syncingJiraRef.current.delete(projectId);
      }
    },
    [syncJiraTests, patchScPageAfterSync],
  );

  /**
   * Setuju dan Lanjutkan (Requirement 15, task 32.1). Urutannya: sinkronisasi Test Set dan Test Jira
   * (bila link epic ada), buat halaman SC dengan semua TC NOT RUN (judul dicek di dalamnya), simpan
   * pageId dan url di project, lalu setujui project. Bila halaman tidak dibuat, project tetap Draft.
   * Project yang sedang disetujui tidak bisa diproses dua kali.
   */
  const approveProjectWithSc = useCallback(
    async (projectId: string, session: Session): Promise<ApprovalPageOutcome> => {
      if (approvingRef.current.has(projectId)) {
        return { ok: false, reason: 'busy', message: 'Persetujuan sedang berjalan' };
      }
      approvingRef.current.add(projectId);
      try {
        const jira = await syncJiraTests(projectId, session.personalNumber);
        const made = await createScPageForApproval(stateRef.current, projectId, (input) =>
          createScSkeleton(input, makePublishDeps(session, () => undefined)),
        );
        if (!made.ok) return made;
        commit(setProjectScPage(stateRef.current, projectId, made.page));
        // SC Page dibangun dengan jiraTestKeys terbaru. Bila semua TC punya key, tandai sudah ter-update (Requirement 100.5).
        const tcs = scenarioTestCasesForProject(stateRef.current, projectId);
        const latest = stateRef.current.projects.find((p) => p.id === projectId);
        if (tcs.length > 0 && testCasesWithoutJiraTest(tcs, latest?.jiraTestKeys).length === 0) {
          commit(setProjectJiraScPagePatched(stateRef.current, projectId));
        }
        const approved = approveProject(projectId);
        if (!approved.ok) {
          const message = Object.values(approved.errors)[0] ?? SCENARIO_MESSAGES.badTransition;
          return { ok: false, reason: 'config', message };
        }
        return jira.status === 'failed' ? { ...made, jiraWarning: jira.message } : made;
      } finally {
        approvingRef.current.delete(projectId);
      }
    },
    [approveProject, commit, syncJiraTests],
  );

  /** Mengirim evidence TC yang dipilih ke halaman SC yang sudah ada. Tidak mengubah state run. */
  const sendTcEvidence = useCallback((args: SendTcArgs, session: Session): Promise<TcSendOutcome> => {
    const project = stateRef.current.projects.find((p) => p.id === args.projectId);
    if (!project) {
      return Promise.resolve({ ok: false, reason: 'config', message: SCENARIO_MESSAGES.projectNotFound });
    }
    // Project tanpa halaman SC (belum disetujui, atau data lama) tidak boleh membuat halaman. Tidak ada panggilan jaringan.
    if (!project.scPage) {
      return Promise.resolve({ ok: false, reason: 'pageMissing', message: PUBLISH_MESSAGES.scPageMissing });
    }
    return sendTcEvidenceOrchestrator(
      {
        results: args.results,
        testCases: scenarioTestCasesForProject(stateRef.current, args.projectId),
        projectTitle: project.title,
        folderUrl: args.folderUrl,
        pageId: project.scPage.pageId,
        testCaseNos: args.testCaseNos,
      },
      makePublishDeps(session, () => undefined),
    ).then((out) => {
      // Dicatat setelah pengiriman berhasil. Pengiriman gagal atau section yang hilang tidak mencatat.
      // Entri Recent History hanya ditambah bila ada TC yang terkirim (draft ikut berubah).
      if (!loadingRef.current) {
        const drafted = recordTcSendDraft(stateRef.current, args.projectId, args.results, out);
        if (drafted !== stateRef.current) {
          if (args.logActivity === false) commit(drafted);
          else commitWithActivity(drafted, project, 'send');
        }
      }
      return out;
    });
  }, [commit, commitWithActivity]);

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
      saveDefectGroup,
      deleteDefectGroup,
      markDefectCreated,
      markDefectAttachment,
      applyJiraStatusesToGroups,
      removeDefectByKey,
      recordDefectActivity,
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
      saveRunDraft,
      markProjectCompleted,
      renameProject,
      publishRun,
      retryPublish,
      approveProjectWithSc,
      syncJiraTestsForProjectNow,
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
      saveDefectGroup,
      deleteDefectGroup,
      markDefectCreated,
      markDefectAttachment,
      applyJiraStatusesToGroups,
      removeDefectByKey,
      recordDefectActivity,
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
      saveRunDraft,
      markProjectCompleted,
      renameProject,
      publishRun,
      retryPublish,
      approveProjectWithSc,
      syncJiraTestsForProjectNow,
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
