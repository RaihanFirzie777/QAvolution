// src/store/scenario.ts
// Phase 4: pure project and scenario test-case commands (Req 1, 2).
//
// No React and no native import. Every function returns a new AppState and
// never mutates its inputs. When nothing changes (validation failure, locked
// project, unknown id) the returned state is the input state itself.

import { DEVICE_LABELS, PRODUCT_APPS } from '../constants/config';
import { isJiraLink, isLegacyJiraKey } from '../utils/jiraLink';
import { JIRA_EPIC_KEY_PATTERN } from '../utils/jiraEpicLink';
import type { ConfluenceState } from '../types/confluence';
import type { TcSendOutcome } from '../services/confluencePublish';
import type {
  Project,
  ProjectInput,
  ProjectRun,
  ProjectStatus,
  RunTestCaseResult,
  RunTester,
  ScenarioTestCase,
  ScenarioTestCaseInput,
  ScPageRef,
} from '../types/scenario';
import type { Activity, ActivityType, AppState } from '../types/workspace';
import { attachmentPlan } from '../utils/confluenceBody';
import { parseConfluenceFolderUrl } from '../utils/confluenceFolderUrl';
import { nextId, type IdSeed } from '../utils/ids';
import type { Validated } from './mutations';

export const SCENARIO_MESSAGES = {
  titleBlank: 'Judul project wajib diisi',
  productUnknown: 'Produk tidak ditemukan',
  modeMissing: 'Pilih cara membuat scenario',
  frdBlank: 'Dokumen FRD wajib diisi',
  functionBlank: 'Function wajib diisi',
  nameBlank: 'Nama test case wajib diisi',
  stepsBlank: 'Minimal satu test step wajib diisi',
  expectedBlank: 'Expected result wajib diisi',
  projectNotFound: 'Project tidak ditemukan',
  locked: 'Test case tidak dapat diubah setelah project disetujui',
  titleLocked: 'Nama project hanya bisa diubah saat status Draft',
  badTransition: 'Perubahan status tidak diizinkan',
  notApproved: 'Project belum disetujui',
  testCaseNotFound: 'Test case tidak ditemukan',
  jiraInvalid: 'Link Jira tidak valid, contoh https://jira.bri.co.id/browse/SQABRIMO26-8934',
} as const;

export type Out<T> = { state: AppState; result: Validated<T> };

function isBlank(value: string | null | undefined): boolean {
  return typeof value !== 'string' || value.trim().length === 0;
}

/** Every id in use, Phase 3 and Phase 4. */
export function allIds(state: AppState): Set<string> {
  const ids = new Set<string>();
  for (const r of state.requirements) ids.add(r.id);
  for (const tc of state.testCases) ids.add(tc.id);
  for (const e of state.evidence) ids.add(e.id);
  for (const a of state.activities) ids.add(a.id);
  for (const p of state.projects) {
    ids.add(p.id);
    for (const result of p.draftResults ?? []) {
      for (const item of result.evidence) ids.add(item.id);
    }
  }
  for (const stc of state.scenarioTestCases) ids.add(stc.id);
  for (const run of state.projectRuns) {
    ids.add(run.id);
    for (const result of run.results) {
      for (const item of result.evidence) ids.add(item.id);
    }
  }
  return ids;
}

/**
 * Returns one id per prefix, each absent from `taken` and from the others.
 * Same algorithm as freshIds in mutations.ts (kept local so mutations.ts stays
 * untouched in this task).
 */
export function freshIds(prefixes: string[], idSeed: IdSeed, taken: Set<string>): string[] {
  const used = new Set(taken);
  const result: string[] = [];
  let counter = idSeed.counter;
  for (const prefix of prefixes) {
    let id = nextId(prefix, { counter, now: idSeed.now });
    while (used.has(id)) {
      counter += 1;
      id = nextId(prefix, { counter, now: idSeed.now });
    }
    used.add(id);
    result.push(id);
    counter += 1;
  }
  return result;
}

/**
 * Validates and creates a Project with status Draft (Req 1.5-1.9, 1.11-1.13, 1.16).
 * Validation order: title, product, mode, FRD (ai only), folder link (non-blank).
 */
export function createProject(
  state: AppState,
  input: ProjectInput,
  now: Date,
  seed: IdSeed,
): Out<Project> {
  const errors: Record<string, string> = {};

  if (isBlank(input.title)) errors.title = SCENARIO_MESSAGES.titleBlank;
  if (!PRODUCT_APPS.some((p) => p.id === input.productId)) {
    errors.productId = SCENARIO_MESSAGES.productUnknown;
  }
  if (input.mode !== 'manual' && input.mode !== 'ai') {
    errors.mode = SCENARIO_MESSAGES.modeMissing;
  } else if (input.mode === 'ai' && isBlank(input.frdText)) {
    errors.frdText = SCENARIO_MESSAGES.frdBlank;
  }

  const folderUrl = typeof input.confluenceFolderUrl === 'string' ? input.confluenceFolderUrl.trim() : '';
  if (folderUrl.length > 0) {
    const parsed = parseConfluenceFolderUrl(folderUrl);
    if (!parsed.ok) errors.confluenceFolderUrl = parsed.message;
  }

  // Key epic opsional di sini (data lama dan impor lama tidak memberinya). Wajib di layar (Requirement 92.4).
  const epicKey = typeof input.jiraEpicKey === 'string' ? input.jiraEpicKey.trim() : '';
  if (epicKey.length > 0 && !JIRA_EPIC_KEY_PATTERN.test(epicKey)) {
    errors.jiraEpicKey = SCENARIO_MESSAGES.jiraInvalid;
  }

  if (Object.keys(errors).length > 0 || (input.mode !== 'manual' && input.mode !== 'ai')) {
    return { state, result: { ok: false, errors } };
  }

  const [id] = freshIds(['PRJ'], seed, allIds(state));
  const isAi = input.mode === 'ai';
  const trd = typeof input.trdText === 'string' ? input.trdText.trim() : '';

  const project: Project = {
    id,
    title: input.title.trim(),
    productId: input.productId,
    mode: input.mode,
    frdText: isAi ? input.frdText.trim() : null,
    trdText: isAi && trd.length > 0 ? trd : null,
    confluenceFolderUrl: folderUrl.length > 0 ? folderUrl : null,
    status: 'Draft',
    createdAt: now.toISOString(),
    ...(epicKey.length > 0 && { jiraEpicKey: epicKey }),
  };

  return {
    state: { ...state, projects: [...state.projects, project] },
    result: { ok: true, value: project },
  };
}

const ALLOWED_TRANSITIONS: Record<ProjectStatus, ProjectStatus | null> = {
  Draft: 'Approved',
  Approved: 'Completed',
  Completed: null,
};

/** Only Draft -> Approved and Approved -> Completed are allowed (Req 1.14). */
export function setProjectStatus(state: AppState, projectId: string, next: ProjectStatus): Out<Project> {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) {
    return { state, result: { ok: false, errors: { projectId: SCENARIO_MESSAGES.projectNotFound } } };
  }
  if (ALLOWED_TRANSITIONS[project.status] !== next) {
    return { state, result: { ok: false, errors: { status: SCENARIO_MESSAGES.badTransition } } };
  }
  const updated: Project = { ...project, status: next };
  return {
    state: { ...state, projects: state.projects.map((p) => (p.id === projectId ? updated : p)) },
    result: { ok: true, value: updated },
  };
}

/**
 * Mengganti judul project berstatus Draft (Req 69.2). Hanya judul yang berubah: status, produk,
 * test case, dan data lain tetap. Judul kosong ditolak dan state tidak berubah. Judul yang sama
 * dengan yang sudah tersimpan juga mengembalikan state yang sama, sehingga tidak ada simpan ulang.
 */
export function renameProject(state: AppState, projectId: string, title: string): Out<Project> {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) {
    return { state, result: { ok: false, errors: { projectId: SCENARIO_MESSAGES.projectNotFound } } };
  }
  if (project.status !== 'Draft') {
    return { state, result: { ok: false, errors: { status: SCENARIO_MESSAGES.titleLocked } } };
  }
  if (isBlank(title)) {
    return { state, result: { ok: false, errors: { title: SCENARIO_MESSAGES.titleBlank } } };
  }
  const next = title.trim();
  if (next === project.title) return { state, result: { ok: true, value: project } };
  const updated: Project = { ...project, title: next };
  return {
    state: { ...state, projects: state.projects.map((p) => (p.id === projectId ? updated : p)) },
    result: { ok: true, value: updated },
  };
}

/** Menyimpan id dan url halaman SC di project. Mengembalikan state yang sama bila project tidak ada. */
export function setProjectScPage(state: AppState, projectId: string, page: ScPageRef): AppState {
  if (!state.projects.some((p) => p.id === projectId)) return state;
  const scPage: ScPageRef = { pageId: page.pageId, pageUrl: page.pageUrl };
  return {
    ...state,
    projects: state.projects.map((p) => (p.id === projectId ? { ...p, scPage } : p)),
  };
}

/** Menyimpan key Test Set Jira di project (Requirement 93.7, 95.1). Project tidak ada: state sama. */
export function setProjectJiraTestSet(state: AppState, projectId: string, testSetKey: string): AppState {
  if (!state.projects.some((p) => p.id === projectId)) return state;
  return {
    ...state,
    projects: state.projects.map((p) => (p.id === projectId ? { ...p, jiraTestSetKey: testSetKey } : p)),
  };
}

/** Menandai Test Set project sudah tertaut ke epic (Requirement 98.4). Project tidak ada: state sama. */
export function setProjectJiraTestSetLinked(state: AppState, projectId: string): AppState {
  if (!state.projects.some((p) => p.id === projectId)) return state;
  return {
    ...state,
    projects: state.projects.map((p) => (p.id === projectId ? { ...p, jiraTestSetLinked: true } : p)),
  };
}

/** Menandai SC Page project sudah memuat macro Test (Requirement 100). Project tidak ada: state sama. */
export function setProjectJiraScPagePatched(state: AppState, projectId: string): AppState {
  if (!state.projects.some((p) => p.id === projectId)) return state;
  return {
    ...state,
    projects: state.projects.map((p) => (p.id === projectId ? { ...p, jiraScPagePatched: true } : p)),
  };
}

/**
 * Menyimpan key issue Test Jira untuk satu TC (Requirement 93.5, 95.1). Key TC lain tidak berubah.
 * Project tidak ada: state sama.
 */
export function setProjectJiraTestKey(state: AppState, projectId: string, tcId: string, key: string): AppState {
  if (!state.projects.some((p) => p.id === projectId)) return state;
  return {
    ...state,
    projects: state.projects.map((p) =>
      p.id === projectId ? { ...p, jiraTestKeys: { ...(p.jiraTestKeys ?? {}), [tcId]: key } } : p,
    ),
  };
}

type NormalizedTestCase = Omit<ScenarioTestCase, 'id' | 'projectId' | 'order'>;

/** Validates and normalizes a test case input (Req 2.4-2.8, 2.13, 2.14). */
function normalizeTestCase(
  input: ScenarioTestCaseInput,
): { ok: true; value: NormalizedTestCase } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};

  const jiraKey = typeof input.jiraKey === 'string' ? input.jiraKey.trim() : '';
  // Form TC tidak lagi punya field Jira, tetapi Ubah meneruskan jiraKey TC lama. Kunci polos
  // bentuk lama (SQABRIMO26-7385) tetap diterima agar TC lama bisa disimpan; nilai lain harus link Jira.
  if (jiraKey.length > 0 && !isJiraLink(jiraKey) && !isLegacyJiraKey(jiraKey)) {
    errors.jiraKey = SCENARIO_MESSAGES.jiraInvalid;
  }

  if (isBlank(input.functionName)) errors.functionName = SCENARIO_MESSAGES.functionBlank;
  if (isBlank(input.name)) errors.name = SCENARIO_MESSAGES.nameBlank;

  const steps = (Array.isArray(input.steps) ? input.steps : [])
    .filter((s): s is string => typeof s === 'string')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (steps.length === 0) errors.steps = SCENARIO_MESSAGES.stepsBlank;

  if (isBlank(input.expectedResult)) errors.expectedResult = SCENARIO_MESSAGES.expectedBlank;

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const value: NormalizedTestCase = {
    functionName: input.functionName.trim(),
    name: input.name.trim(),
    testData: typeof input.testData === 'string' ? input.testData.trim() : '',
    steps,
    expectedResult: input.expectedResult.trim(),
  };
  if (jiraKey.length > 0) value.jiraKey = jiraKey; // omitted, never undefined
  return { ok: true, value };
}

/** Adds a test case at the end of a Draft project (Req 2.1, 2.2, 2.10). */
export function addScenarioTestCase(
  state: AppState,
  projectId: string,
  input: ScenarioTestCaseInput,
  seed: IdSeed,
): Out<ScenarioTestCase> {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) {
    return { state, result: { ok: false, errors: { projectId: SCENARIO_MESSAGES.projectNotFound } } };
  }
  if (project.status !== 'Draft') {
    return { state, result: { ok: false, errors: { projectId: SCENARIO_MESSAGES.locked } } };
  }
  const normalized = normalizeTestCase(input);
  if (!normalized.ok) return { state, result: { ok: false, errors: normalized.errors } };

  const count = state.scenarioTestCases.filter((t) => t.projectId === projectId).length;
  const [id] = freshIds(['STC'], seed, allIds(state));
  const testCase: ScenarioTestCase = { id, projectId, order: count + 1, ...normalized.value };

  return {
    state: { ...state, scenarioTestCases: [...state.scenarioTestCases, testCase] },
    result: { ok: true, value: testCase },
  };
}

/** Updates a test case of a Draft project; keeps id, projectId and order (Req 2.9, 2.10). */
export function updateScenarioTestCase(
  state: AppState,
  testCaseId: string,
  input: ScenarioTestCaseInput,
): Out<ScenarioTestCase> {
  const existing = state.scenarioTestCases.find((t) => t.id === testCaseId);
  if (!existing) {
    return { state, result: { ok: false, errors: { testCaseId: SCENARIO_MESSAGES.testCaseNotFound } } };
  }
  const project = state.projects.find((p) => p.id === existing.projectId);
  if (!project || project.status !== 'Draft') {
    return { state, result: { ok: false, errors: { testCaseId: SCENARIO_MESSAGES.locked } } };
  }
  const normalized = normalizeTestCase(input);
  if (!normalized.ok) return { state, result: { ok: false, errors: normalized.errors } };

  const updated: ScenarioTestCase = {
    id: existing.id,
    projectId: existing.projectId,
    order: existing.order,
    ...normalized.value,
  };
  // Import metadata is kept from the stored case; optional fields are omitted when absent.
  if (existing.sourceId !== undefined) updated.sourceId = existing.sourceId;
  if (existing.scenarioType !== undefined) updated.scenarioType = existing.scenarioType;
  return {
    state: {
      ...state,
      scenarioTestCases: state.scenarioTestCases.map((t) => (t.id === testCaseId ? updated : t)),
    },
    result: { ok: true, value: updated },
  };
}

/** Deletes a test case of a Draft project and renumbers the rest to 1..N (Req 2.9, 2.10). */
export function deleteScenarioTestCase(state: AppState, testCaseId: string): Out<null> {
  const existing = state.scenarioTestCases.find((t) => t.id === testCaseId);
  if (!existing) {
    return { state, result: { ok: false, errors: { testCaseId: SCENARIO_MESSAGES.testCaseNotFound } } };
  }
  const project = state.projects.find((p) => p.id === existing.projectId);
  if (!project || project.status !== 'Draft') {
    return { state, result: { ok: false, errors: { testCaseId: SCENARIO_MESSAGES.locked } } };
  }

  const siblings = state.scenarioTestCases
    .filter((t) => t.projectId === existing.projectId && t.id !== testCaseId)
    .sort((a, b) => a.order - b.order);
  const newOrder = new Map<string, number>();
  siblings.forEach((t, i) => newOrder.set(t.id, i + 1));

  const scenarioTestCases = state.scenarioTestCases
    .filter((t) => t.id !== testCaseId)
    .map((t) => {
      const order = newOrder.get(t.id);
      return order === undefined || order === t.order ? t : { ...t, order };
    });

  return { state: { ...state, scenarioTestCases }, result: { ok: true, value: null } };
}

// ---------------------------------------------------------------------------
// Approval, run building, confirmation and selectors (task 2.2)
// ---------------------------------------------------------------------------

function byOrder(a: ScenarioTestCase, b: ScenarioTestCase): number {
  return a.order - b.order;
}

/** A project may be approved only with a title and at least one complete test case (Req 4.2). */
export function validateReadyForApproval(
  state: AppState,
  projectId: string,
): { ok: true } | { ok: false; message: string } {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return { ok: false, message: SCENARIO_MESSAGES.projectNotFound };
  if (isBlank(project.title)) return { ok: false, message: SCENARIO_MESSAGES.titleBlank };
  const testCases = state.scenarioTestCases.filter((t) => t.projectId === projectId);
  if (testCases.length === 0) return { ok: false, message: 'Tambahkan minimal satu test case sebelum menyetujui' };
  for (const t of [...testCases].sort(byOrder)) {
    if (isBlank(t.functionName)) return { ok: false, message: `Test case ${t.order}: ${SCENARIO_MESSAGES.functionBlank}` };
    if (isBlank(t.name)) return { ok: false, message: `Test case ${t.order}: ${SCENARIO_MESSAGES.nameBlank}` };
    if (!Array.isArray(t.steps) || !t.steps.some((s) => typeof s === 'string' && s.trim().length > 0)) {
      return { ok: false, message: `Test case ${t.order}: ${SCENARIO_MESSAGES.stepsBlank}` };
    }
    if (isBlank(t.expectedResult)) return { ok: false, message: `Test case ${t.order}: ${SCENARIO_MESSAGES.expectedBlank}` };
  }
  return { ok: true };
}

/** Number of results without a Pass, Fail or Blocked value. */
export function countUnfinished(results: RunTestCaseResult[]): number {
  return results.filter((r) => r.result === null || r.result === undefined).length;
}

/**
 * Builds a ProjectRun. The only place that computes counts (Req 7.6, 7.9, 7.10).
 * One result per test case sorted by order; a missing entry is "not run";
 * an entry for an unknown test case id is ignored.
 */
export function buildProjectRun(
  project: Project,
  testCases: ScenarioTestCase[],
  results: RunTestCaseResult[],
  finishedAt: Date,
  confirmedAt: Date,
  tester: RunTester,
  runId: string,
): ProjectRun {
  const byId = new Map<string, RunTestCaseResult>();
  for (const r of results) if (!byId.has(r.scenarioTestCaseId)) byId.set(r.scenarioTestCaseId, r);

  const ordered = [...testCases].sort(byOrder);
  const runResults: RunTestCaseResult[] = ordered.map((t) => {
    const found = byId.get(t.id);
    return found
      ? { scenarioTestCaseId: t.id, result: found.result ?? null, evidence: [...found.evidence] }
      : { scenarioTestCaseId: t.id, result: null, evidence: [] };
  });

  return {
    id: runId,
    projectId: project.id,
    title: project.title,
    productId: project.productId,
    finishedAt: finishedAt.toISOString(),
    confirmedAt: confirmedAt.toISOString(),
    testerPersonalNumber: tester.personalNumber,
    testerDisplayName: tester.displayName,
    results: runResults,
    pass: runResults.filter((r) => r.result === 'Pass').length,
    fail: runResults.filter((r) => r.result === 'Fail').length,
    blocked: runResults.filter((r) => r.result === 'Blocked').length,
    total: ordered.length,
    confluence: { status: 'not_sent' },
  };
}

/** Awalan id ProjectRun pratinjau. Id ini tidak pernah ada di store. */
export const PREVIEW_RUN_PREFIX = 'preview-';

/**
 * ProjectRun pratinjau di memori untuk project yang belum punya run. Murni: tidak mengubah input dan
 * tidak menyentuh store. Id memakai awalan PREVIEW_RUN_PREFIX.
 */
export function previewRunFor(
  project: Project,
  testCases: ScenarioTestCase[],
  results: RunTestCaseResult[],
  tester: RunTester,
  now: Date,
): ProjectRun {
  return buildProjectRun(project, testCases, results, now, now, tester, `${PREVIEW_RUN_PREFIX}${project.id}`);
}

/**
 * Menyimpan hasil TC yang sedang dikerjakan sebagai draft milik project (Req 10.1). Dipanggil setiap
 * status atau evidence berubah. Hanya test case milik project yang disimpan, berurutan sesuai order.
 * Entri tanpa status dan tanpa evidence dibuang. Project tidak berubah status.
 * Mengembalikan state yang sama bila project tidak ada.
 */
export function saveProjectDraft(state: AppState, projectId: string, results: RunTestCaseResult[]): AppState {
  if (!state.projects.some((p) => p.id === projectId)) return state;
  const testCases = scenarioTestCasesForProject(state, projectId);
  const byId = new Map<string, RunTestCaseResult>();
  for (const r of results) if (!byId.has(r.scenarioTestCaseId)) byId.set(r.scenarioTestCaseId, r);

  const draftResults: RunTestCaseResult[] = [];
  for (const t of testCases) {
    const found = byId.get(t.id);
    if (!found) continue;
    const result = found.result ?? null;
    if (result === null && found.evidence.length === 0) continue;
    draftResults.push({ scenarioTestCaseId: t.id, result, evidence: [...found.evidence] });
  }
  return {
    ...state,
    projects: state.projects.map((p) => (p.id === projectId ? { ...p, draftResults } : p)),
  };
}

/**
 * Mencatat draft setelah pengiriman evidence berhasil (Phase 9 task 38.1). Draft disimpan hanya bila
 * ada TC yang evidence-nya terunggah (status sent atau partial). Pengiriman yang gagal (ok false),
 * TC yang tidak punya section di halaman SC (not_found), dan TC tanpa evidence tidak dicatat.
 * Mengembalikan state yang sama bila tidak ada yang dicatat. Results harus berisi semua TC project,
 * karena saveProjectDraft menggantikan seluruh draft.
 */
export function recordTcSendDraft(
  state: AppState,
  projectId: string,
  results: RunTestCaseResult[],
  outcome: TcSendOutcome,
): AppState {
  if (!outcome.ok) return state;
  const testCases = scenarioTestCasesForProject(state, projectId);
  const sentIds = new Set<string>();
  for (const item of outcome.items) {
    if (item.status !== 'sent' && item.status !== 'partial') continue;
    const id = testCases[item.testCaseNo - 1]?.id;
    if (id !== undefined) sentIds.add(id);
  }
  if (sentIds.size === 0) return state;
  // Draft TC lain tidak diubah. Hanya TC yang terunggah yang diambil dari hasil kirim.
  const saved = state.projects.find((p) => p.id === projectId)?.draftResults ?? [];
  const merged = [
    ...saved.filter((r) => !sentIds.has(r.scenarioTestCaseId)),
    ...results.filter((r) => sentIds.has(r.scenarioTestCaseId)),
  ];
  const drafted = saveProjectDraft(state, projectId, merged);
  // Evidence yang terunggah ditandai terkirim (Requirement 37). Lampiran yang gagal tidak ditandai.
  const plan = attachmentPlan({ results });
  const newlySent = new Set<string>();
  for (const item of outcome.items) {
    if (item.status !== 'sent' && item.status !== 'partial') continue;
    const failedNames = new Set(item.failures.map((f) => f.filename));
    for (const p of plan) {
      if (p.testCaseNo === item.testCaseNo && !failedNames.has(p.filename)) newlySent.add(p.evidenceId);
    }
  }
  const priorSent = state.projects.find((p) => p.id === projectId)?.sentEvidenceIds ?? [];
  const sentEvidenceIds = Array.from(new Set([...priorSent, ...newlySent]));
  return {
    ...drafted,
    projects: drafted.projects.map((p) => (p.id === projectId ? { ...p, sentEvidenceIds } : p)),
  };
}

/**
 * Persists a confirmed run in one state: stores the run and remembers the folder link per product
 * (Req 7.6, 7.13, 10.10). The project keeps its status. Only the user completes a project, through
 * markProjectCompleted. A project that already has a run gets that run replaced, so there is one run per project.
 * Appends one Activity.
 */
export function confirmProjectRun(
  state: AppState,
  projectId: string,
  results: RunTestCaseResult[],
  finishedAt: Date,
  confirmedAt: Date,
  tester: RunTester,
  folderUrl: string,
  seed: IdSeed,
): Out<ProjectRun> {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) {
    return { state, result: { ok: false, errors: { projectId: SCENARIO_MESSAGES.projectNotFound } } };
  }
  if (project.status !== 'Approved') {
    return { state, result: { ok: false, errors: { projectId: SCENARIO_MESSAGES.notApproved } } };
  }
  const link = typeof folderUrl === 'string' ? folderUrl.trim() : '';
  const parsed = parseConfluenceFolderUrl(link);
  if (!parsed.ok) {
    return { state, result: { ok: false, errors: { confluenceFolderUrl: parsed.message } } };
  }

  const taken = allIds(state);
  for (const r of results) for (const item of r.evidence) taken.add(item.id);
  const existing = state.projectRuns.find((r) => r.projectId === projectId);
  const [freshRunId, activityId] = freshIds(['RUN', 'ACT'], seed, taken);
  const runId = existing ? existing.id : freshRunId;

  const testCases = state.scenarioTestCases.filter((t) => t.projectId === projectId);
  const built = buildProjectRun(project, testCases, results, finishedAt, confirmedAt, tester, runId);
  // Status Confluence tidak ikut berubah saat run diperbarui; publikasi dilakukan terpisah.
  const run: ProjectRun = existing ? { ...built, confluence: existing.confluence } : built;

  const activity: Activity = {
    id: activityId,
    productId: project.productId,
    type: 'Update status',
    description: `Scenario "${project.title}": ${run.pass} Pass, ${run.fail} Fail, ${run.blocked} Blocked dari ${run.total} test case`,
    createdAt: confirmedAt.toISOString(),
    archived: false,
  };

  const savedProject: Project = { ...project, confluenceFolderUrl: link };
  return {
    state: {
      ...state,
      projects: state.projects.map((p) => (p.id === projectId ? savedProject : p)),
      projectRuns: existing
        ? state.projectRuns.map((r) => (r.projectId === projectId ? run : r))
        : [...state.projectRuns, run],
      activities: [...state.activities, activity],
      lastFolderUrlByProduct: { ...state.lastFolderUrlByProduct, [project.productId]: link },
    },
    result: { ok: true, value: run },
  };
}

/**
 * Menandai project Completed. Hanya dipanggil oleh tombol "Tandai selesai" (Req 20.5).
 * Tidak memeriksa apakah semua TC sudah dicatat; keputusan ada di user.
 *
 * Bila project belum punya ProjectRun, run dibuat dari draftResults (atau daftar kosong) lewat
 * buildProjectRun, dengan finishedAt dan confirmedAt = now, status Confluence not_sent (Req 91.1, 91.3).
 * Bila run sudah ada, tidak ada run baru yang dibuat dan run lama dipertahankan (Req 91.2).
 * Bila status tidak bisa diubah, state dikembalikan apa adanya.
 */
export function markProjectCompleted(
  state: AppState,
  projectId: string,
  tester: RunTester,
  now: Date,
  seed: IdSeed,
): Out<Project> {
  const completed = setProjectStatus(state, projectId, 'Completed');
  if (!completed.result.ok) return completed;
  if (state.projectRuns.some((r) => r.projectId === projectId)) return completed;

  const project = completed.result.value;
  const [runId] = freshIds(['RUN'], seed, allIds(state));
  const run = buildProjectRun(
    project,
    scenarioTestCasesForProject(state, projectId),
    project.draftResults ?? [],
    now,
    now,
    tester,
    runId,
  );
  return {
    state: { ...completed.state, projectRuns: [...completed.state.projectRuns, run] },
    result: completed.result,
  };
}

/** Aksi user pada project yang dicatat ke Recent History (Phase 9 Requirement 26). */
export type ProjectAction = 'create' | 'draft' | 'approve' | 'send' | 'complete' | 'delete';

/**
 * Jenis entri per aksi. Simpan ke Draft juga membuat project, jadi memakai label yang sama
 * dengan create (Requirement 29.1). Hasil TC disimpan dicatat oleh confirmProjectRun (Update status).
 */
export const PROJECT_ACTIVITY_TYPE: Record<ProjectAction, ActivityType> = {
  create: 'Create scenario',
  draft: 'Create scenario',
  approve: 'Project disetujui',
  send: 'Evidence dikirim',
  complete: 'Project ditandai selesai',
  delete: 'Delete project',
};

/**
 * Menambah satu Activity ke Recent History untuk aksi user pada project (Req 26.1, 26.3).
 * Description berisi judul project, sehingga nama project ikut tersimpan. Activity baru
 * diurutkan lewat createdAt oleh quickHistory (Req 26.2). Project tidak perlu ada di state,
 * karena aksi hapus mencatat setelah project dihapus.
 */
export function recordProjectActivity(
  state: AppState,
  project: Pick<Project, 'productId' | 'title'>,
  action: ProjectAction,
  at: Date,
  seed: IdSeed,
): AppState {
  const [activityId] = freshIds(['ACT'], seed, allIds(state));
  const activity: Activity = {
    id: activityId,
    productId: project.productId,
    type: PROJECT_ACTIVITY_TYPE[action],
    description: project.title,
    createdAt: at.toISOString(),
    archived: false,
  };
  return { ...state, activities: [...state.activities, activity] };
}

/** Replaces the Confluence state of one run; the input state for an unknown run. */
export function setRunConfluence(state: AppState, runId: string, confluence: ConfluenceState): AppState {
  if (!state.projectRuns.some((r) => r.id === runId)) return state;
  return {
    ...state,
    projectRuns: state.projectRuns.map((r) => (r.id === runId ? { ...r, confluence } : r)),
  };
}

/**
 * Moves one evidence item to another device label. Returns a new array, or the
 * input array when the label is not allowed or the item is not found (Req 6.13, 6.14).
 */
export function retagEvidenceDevice(
  results: RunTestCaseResult[],
  testCaseId: string,
  evidenceId: string,
  device: string,
  labels: readonly string[] = DEVICE_LABELS,
): RunTestCaseResult[] {
  if (!labels.includes(device)) return results;
  const exists = results.some(
    (r) => r.scenarioTestCaseId === testCaseId && r.evidence.some((e) => e.id === evidenceId),
  );
  if (!exists) return results;
  return results.map((r) =>
    r.scenarioTestCaseId === testCaseId
      ? { ...r, evidence: r.evidence.map((e) => (e.id === evidenceId ? { ...e, device } : e)) }
      : r,
  );
}

/** Folder link shown on the confirmation screen (Req 13.2). */
export function folderUrlPrefill(state: AppState, project: Project): string {
  return project.confluenceFolderUrl ?? state.lastFolderUrlByProduct[project.productId] ?? '';
}

/** Test cases of one project, ascending by order. */
export function scenarioTestCasesForProject(state: AppState, projectId: string): ScenarioTestCase[] {
  return state.scenarioTestCases.filter((t) => t.projectId === projectId).sort(byOrder);
}

function timeOf(iso: string): number {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? Number.NEGATIVE_INFINITY : t;
}

function compareStampsNewestFirst(a: { id: string; at: string }, b: { id: string; at: string }): number {
  const ta = timeOf(a.at);
  const tb = timeOf(b.at);
  if (ta !== tb) return ta > tb ? -1 : 1;
  if (a.id === b.id) return 0;
  return a.id > b.id ? -1 : 1;
}

/** Draft and Approved projects of a product, newest first. */
export function projectsForResume(state: AppState, productId: string): Project[] {
  return state.projects
    .filter((p) => p.productId === productId && (p.status === 'Draft' || p.status === 'Approved'))
    .sort((a, b) => compareStampsNewestFirst({ id: a.id, at: a.createdAt }, { id: b.id, at: b.createdAt }));
}

/** Runs by non-increasing finishedAt, ties by id descending. */
export function projectRunsNewestFirst(state: AppState): ProjectRun[] {
  return [...state.projectRuns].sort((a, b) =>
    compareStampsNewestFirst({ id: a.id, at: a.finishedAt }, { id: b.id, at: b.finishedAt }),
  );
}

export function projectRunCounts(run: ProjectRun): {
  pass: number;
  fail: number;
  blocked: number;
  notRun: number;
  total: number;
} {
  return {
    pass: run.pass,
    fail: run.fail,
    blocked: run.blocked,
    notRun: run.total - run.pass - run.fail - run.blocked,
    total: run.total,
  };
}
