// src/store/scenario.ts
// Phase 4: pure project and scenario test-case commands (Req 1, 2).
//
// No React and no native import. Every function returns a new AppState and
// never mutates its inputs. When nothing changes (validation failure, locked
// project, unknown id) the returned state is the input state itself.

import { DEVICE_LABELS, PRODUCT_APPS } from '../constants/config';
import { isJiraLink, isLegacyJiraKey } from '../utils/jiraLink';
import { JIRA_EPIC_KEY_PATTERN } from '../utils/jiraEpicLink';
import { parseJiraIssueKey } from '../utils/jiraIssueLink';
import type { ConfluenceState } from '../types/confluence';
import type { TcSendOutcome } from '../services/confluencePublish';
import type {
  Project,
  ProjectInput,
  ProjectRun,
  ProjectStatus,
  RunResult,
  RunTestCaseResult,
  RunTester,
  ScenarioTestCase,
  ScenarioTestCaseInput,
  ProjectCollaborator,
  ScLastEditor,
  ScOtherEdits,
  ScPageRef,
  ScSyncState,
} from '../types/scenario';
import type { Activity, ActivityType, AppState } from '../types/workspace';
import { sanitizeCollaborators, sanitizeLastEditor, sanitizeOtherEdits } from '../utils/collaborators';
import type { ContentPatch } from '../utils/sharedSync';
import { attachmentPlan, existingNamesOf } from '../utils/confluenceBody';
import type { ExistingFilenames } from '../utils/confluenceBody';
import { FOLDER_URL_MESSAGES, parseConfluenceFolderUrl } from '../utils/confluenceFolderUrl';
import { nextId, type IdSeed } from '../utils/ids';
import { isValidShareCode } from '../utils/shareCode';
import { syncRole } from '../utils/sharedSyncView';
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
  jiraTaskInvalid: 'Jira Task tidak valid, contoh SQABRIMO26-9000 atau https://jira.bri.co.id/browse/SQABRIMO26-9000',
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

  // Jira Task opsional di sini (Phase 12 Requirement 48); layar mewajibkannya dan memeriksanya ke Jira lebih dulu.
  // Key tidak kosong yang tidak valid adalah galat; key valid disimpan dalam bentuk huruf besar bersama judulnya.
  const taskInput = typeof input.jiraTaskKey === 'string' ? input.jiraTaskKey.trim() : '';
  const taskKey = taskInput.length > 0 ? parseJiraIssueKey(taskInput) : null;
  if (taskInput.length > 0 && taskKey === null) {
    errors.jiraTaskKey = SCENARIO_MESSAGES.jiraTaskInvalid;
  }
  const taskTitle = typeof input.jiraTaskTitle === 'string' ? input.jiraTaskTitle.trim() : null;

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
    lastActivityAt: now.toISOString(),
    ...(epicKey.length > 0 && { jiraEpicKey: epicKey }),
    ...(taskKey !== null && { jiraTaskKey: taskKey }),
    ...(taskKey !== null && taskTitle !== null && { jiraTaskTitle: taskTitle }),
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

export type DraftInfoInput = {
  title: string;
  confluenceFolderUrl: string;
  /** Key Epic (sudah diambil dari link), contoh SQABRIMO26-8976. */
  jiraEpicKey: string;
  /** Key atau link Jira Task; disimpan dalam bentuk key huruf besar. */
  jiraTaskKey: string;
  /** Judul issue Jira Task; kosong atau null tidak disimpan. */
  jiraTaskTitle: string | null;
};

/**
 * Phase 13 Draft Redesign (Requirement 90): menyimpan nama, link folder Confluence, Epic, dan Jira Task project
 * Draft dalam satu perubahan. Semua field wajib. Hanya field info yang berubah. Tanpa perubahan: state yang sama.
 * Pemeriksaan ke Jira dilakukan layar sebelum memanggil fungsi ini.
 */
export function updateDraftInfo(state: AppState, projectId: string, input: DraftInfoInput): Out<Project> {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) {
    return { state, result: { ok: false, errors: { projectId: SCENARIO_MESSAGES.projectNotFound } } };
  }
  if (project.status !== 'Draft') {
    return { state, result: { ok: false, errors: { status: SCENARIO_MESSAGES.titleLocked } } };
  }
  const errors: Record<string, string> = {};
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (title === '') errors.title = SCENARIO_MESSAGES.titleBlank;
  const folder = typeof input.confluenceFolderUrl === 'string' ? input.confluenceFolderUrl.trim() : '';
  if (folder === '') errors.confluenceFolderUrl = FOLDER_URL_MESSAGES.blank;
  else {
    const parsed = parseConfluenceFolderUrl(folder);
    if (!parsed.ok) errors.confluenceFolderUrl = parsed.message;
  }
  const epicKey = typeof input.jiraEpicKey === 'string' ? input.jiraEpicKey.trim() : '';
  if (!JIRA_EPIC_KEY_PATTERN.test(epicKey)) errors.jiraEpicKey = SCENARIO_MESSAGES.jiraInvalid;
  const taskInput = typeof input.jiraTaskKey === 'string' ? input.jiraTaskKey.trim() : '';
  const taskKey = taskInput === '' ? null : parseJiraIssueKey(taskInput);
  if (taskKey === null) errors.jiraTaskKey = SCENARIO_MESSAGES.jiraTaskInvalid;
  if (Object.keys(errors).length > 0 || taskKey === null) return { state, result: { ok: false, errors } };

  const taskTitle = typeof input.jiraTaskTitle === 'string' ? input.jiraTaskTitle.trim() : '';
  const unchanged =
    project.title === title &&
    project.confluenceFolderUrl === folder &&
    project.jiraEpicKey === epicKey &&
    project.jiraTaskKey === taskKey &&
    (project.jiraTaskTitle ?? '') === taskTitle;
  if (unchanged) return { state, result: { ok: true, value: project } };

  const { jiraTaskTitle: _oldTitle, ...rest } = project;
  const updated: Project = {
    ...rest,
    title,
    confluenceFolderUrl: folder,
    jiraEpicKey: epicKey,
    jiraTaskKey: taskKey,
    ...(taskTitle !== '' && { jiraTaskTitle: taskTitle }),
  };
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
 * Phase 11 Part 2 task 20.1 (Requirement 12.1, 12.6): menyimpan kode bagikan 6 digit di project Pembuat, atau
 * membuangnya bila `code` null. Murni, tidak mengubah state masukan. State yang sama dikembalikan bila project
 * tidak ada, kode bukan 6 digit, atau nilainya sudah sama (tidak ada yang perlu disimpan).
 */
export function setProjectShareCode(state: AppState, projectId: string, code: string | null): AppState {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return state;
  if (code === null) {
    if (!('shareCode' in project)) return state;
    const { shareCode: _removed, ...rest } = project;
    void _removed;
    return { ...state, projects: state.projects.map((p) => (p.id === projectId ? (rest as Project) : p)) };
  }
  if (!isValidShareCode(code) || project.shareCode === code) return state;
  return {
    ...state,
    projects: state.projects.map((p) => (p.id === projectId ? { ...p, shareCode: code } : p)),
  };
}

/** Phase 12 (Requirement 48): Jira Task project. `key` boleh link atau key huruf kecil; disimpan huruf besar. */
export type ProjectJiraTask = { key: string; title: string };

/**
 * Menyimpan Jira Task project (key lewat `parseJiraIssueKey`, judul dipangkas), atau membuang kedua field bila
 * `task` null. Field lain project dan project lain tidak berubah. Murni. State yang sama dikembalikan bila project
 * tidak ada, key tidak valid, atau nilai sudah sama dengan yang tersimpan.
 */
export function setProjectJiraTask(state: AppState, projectId: string, task: ProjectJiraTask | null): AppState {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return state;
  if (task === null) {
    if (!('jiraTaskKey' in project) && !('jiraTaskTitle' in project)) return state;
    const { jiraTaskKey: _key, jiraTaskTitle: _title, ...rest } = project;
    void _key;
    void _title;
    return { ...state, projects: state.projects.map((p) => (p.id === projectId ? (rest as Project) : p)) };
  }
  const key = parseJiraIssueKey(task.key);
  if (key === null) return state;
  const title = typeof task.title === 'string' ? task.title.trim() : '';
  if (project.jiraTaskKey === key && project.jiraTaskTitle === title) return state;
  const updated: Project = { ...project, jiraTaskKey: key, jiraTaskTitle: title };
  return { ...state, projects: state.projects.map((p) => (p.id === projectId ? updated : p)) };
}

/** Bagian cache collaborator selain daftar. undefined: tidak diubah. null: dibuang. */
export type CollaboratorCacheExtra = {
  lastEditor?: ScLastEditor | null;
  otherEdits?: ScOtherEdits | null;
};

/**
 * Phase 11 Part 2 task 21.1 (Requirement 13.4): menyimpan cache daftar collaborator (dan opsional pengubah terakhir
 * halaman serta "Lainnya") di project. `list` menggantikan seluruh daftar lama (entri rusak dan PN ganda dibuang).
 * Murni, tidak mengubah state masukan. Hanya menulis bila isinya berubah: state yang sama (identitas objek) dikembalikan
 * bila project tidak ada atau hasilnya sama dengan yang tersimpan, sehingga pembacaan berkala tidak menyimpan ulang tiap
 * 30 detik. `at` (ISO 8601) menjadi scCollabSyncedAt hanya saat ada perubahan. Daftar kosong tanpa cache sebelumnya
 * tidak membuat field.
 */
export function setProjectCollaborators(
  state: AppState,
  projectId: string,
  list: readonly ProjectCollaborator[],
  at: string,
  extra?: CollaboratorCacheExtra,
): AppState {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return state;

  const collaborators = sanitizeCollaborators(list) ?? [];
  const lastEditor =
    extra?.lastEditor === undefined ? project.scLastEditor : (sanitizeLastEditor(extra.lastEditor) ?? undefined);
  const otherEdits =
    extra?.otherEdits === undefined ? project.scOtherEdits : (sanitizeOtherEdits(extra.otherEdits) ?? undefined);

  const hadList = project.collaborators !== undefined;
  const sameList = hadList
    ? JSON.stringify(sanitizeCollaborators(project.collaborators)) === JSON.stringify(collaborators)
    : collaborators.length === 0;
  const sameEditor = JSON.stringify(project.scLastEditor ?? null) === JSON.stringify(lastEditor ?? null);
  const sameOthers = JSON.stringify(project.scOtherEdits ?? null) === JSON.stringify(otherEdits ?? null);
  if (sameList && sameEditor && sameOthers) return state;

  const { scLastEditor: _e, scOtherEdits: _o, ...rest } = project;
  void _e;
  void _o;
  const next: Project = {
    ...rest,
    ...(hadList || collaborators.length > 0 ? { collaborators } : {}),
    scCollabSyncedAt: at,
    ...(lastEditor !== undefined && { scLastEditor: lastEditor }),
    ...(otherEdits !== undefined && { scOtherEdits: otherEdits }),
  };
  if (!hadList && collaborators.length === 0) delete next.collaborators;
  return { ...state, projects: state.projects.map((p) => (p.id === projectId ? next : p)) };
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

// ---------------------------------------------------------------------------
// Phase 11: project bersama (tertaut ke halaman SC yang sudah ada)
//
// Semua fungsi murni, tidak mengubah state masukan, dan mengembalikan state yang sama bila project
// tidak ada atau tidak ada yang berubah. Kecuali linkProjectToExistingSc, tidak ada yang berlaku
// untuk project Completed (Requirement 3.4). Hasil dan isi hanya ditulis untuk TC milik project.
// ---------------------------------------------------------------------------

/** Satu hasil dari halaman. value null berarti NOT RUN. */
export type RemoteResultItem = { tcId: string; value: RunResult | null };
/** Satu perubahan isi dari halaman. Hanya functionName, name, testData, steps, expectedResult yang dipakai. */
export type RemoteContentItem = { tcId: string; patch: ContentPatch };
export type ConflictChoice = 'remote' | 'local';

export type LinkExistingScInput = {
  page: ScPageRef;
  /** tcId -> key Jira Test dari halaman. Key yang sudah dimiliki project tidak ditimpa. */
  jiraTestKeys?: Record<string, string>;
  /** Base_Hasil awal dari halaman, per tcId. Dipakai apa adanya (nilai tidak valid dibuang). */
  baseResults: Record<string, RunResult | null>;
  /** ISO 8601, disimpan sebagai lastSyncedAt. */
  at: string;
};

export type SyncMarkersInput = {
  /** Undefined berarti penanda itu tidak diubah. */
  mismatchedTcIds?: string[];
  conflictTcIds?: string[];
  missingTcIds?: string[];
  /** Menggantikan daftar "Kirim punya saya"; hasil halaman yang tercatat untuk TC yang terbuang ikut dibuang. */
  sendLocalTcIds?: string[];
  lastSyncedAt?: string;
};

/** Hasil valid (atau null untuk NOT RUN). undefined bila nilai bukan hasil. */
function asRunResult(value: unknown): RunResult | null | undefined {
  if (value === null) return null;
  return value === 'Pass' || value === 'Fail' || value === 'Blocked' ? value : undefined;
}

function projectTcIds(state: AppState, projectId: string): Set<string> {
  const ids = new Set<string>();
  for (const t of state.scenarioTestCases) if (t.projectId === projectId) ids.add(t.id);
  return ids;
}

/**
 * Menerapkan `change` pada project yang ada dan bukan Completed. Project tidak ada, Completed, atau
 * tidak berubah (isi sama persis): state yang sama.
 */
function updateOpenProject(
  state: AppState,
  projectId: string,
  change: (project: Project) => Project,
): AppState {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project || project.status === 'Completed') return state;
  const next = change(project);
  if (next === project || JSON.stringify(next) === JSON.stringify(project)) return state;
  return { ...state, projects: state.projects.map((p) => (p.id === projectId ? next : p)) };
}

/** Salinan scSync dengan `patch` ditimpa. Tanpa scSync sebelumnya, dimulai dari Base_Hasil kosong. */
function withSync(project: Project, patch: Partial<ScSyncState>): Project {
  const scSync: ScSyncState = { baseResults: {}, ...(project.scSync ?? {}), ...patch };
  return { ...project, scSync };
}

function withoutConflicts(project: Project, tcIds: readonly string[]): Project {
  const current = project.scSync?.conflictTcIds;
  if (!current || !current.some((id) => tcIds.includes(id))) return project;
  return withSync(project, { conflictTcIds: current.filter((id) => !tcIds.includes(id)) });
}

/**
 * Menulis hasil dari halaman ke draftResults (tanpa menghapus evidence) dan ke Base_Hasil, hanya untuk
 * TC milik project dan nilai yang valid. Entri baru dibuat bila belum ada dan nilainya bukan NOT RUN.
 * draftResults tetap berurutan sesuai order TC. Tidak ada yang valid: project yang sama. Bila project belum punya
 * draftResults, daftar dibangun dari run terbaru project (hasil lama tidak hilang).
 */
function withRemoteResults(state: AppState, project: Project, items: readonly RemoteResultItem[]): Project {
  const testCases = scenarioTestCasesForProject(state, project.id);
  const position = new Map<string, number>(testCases.map((t, i) => [t.id, i]));
  const incoming = new Map<string, RunResult | null>();
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || typeof item.tcId !== 'string' || !position.has(item.tcId)) continue;
    const value = asRunResult(item.value);
    if (value !== undefined) incoming.set(item.tcId, value);
  }
  if (incoming.size === 0) return project;

  const seen = new Set<string>();
  const entries: RunTestCaseResult[] = [];
  // Phase 13 (Requirement 117): tanpa draftResults, mulai dari hasil run terbaru (sama dengan savedResultsOf di
  // projectProgress; tidak diimpor karena projectProgress mengimpor modul ini) agar hasil TC lain tidak hilang.
  let source: readonly RunTestCaseResult[] = project.draftResults ?? [];
  if (project.draftResults === undefined) {
    for (const run of state.projectRuns) if (run.projectId === project.id) source = run.results;
  }
  for (const entry of source) {
    const value = incoming.get(entry.scenarioTestCaseId);
    if (value === undefined && !incoming.has(entry.scenarioTestCaseId)) {
      entries.push(entry);
      continue;
    }
    seen.add(entry.scenarioTestCaseId);
    const updated: RunTestCaseResult = { ...entry, result: value ?? null };
    // Entri tanpa hasil dan tanpa evidence tidak disimpan (sama dengan saveProjectDraft).
    if (updated.result !== null || updated.evidence.length > 0) entries.push(updated);
  }
  for (const [tcId, value] of incoming) {
    if (seen.has(tcId) || value === null) continue;
    entries.push({ scenarioTestCaseId: tcId, result: value, evidence: [] });
  }
  const rank = (e: RunTestCaseResult) => position.get(e.scenarioTestCaseId) ?? Number.MAX_SAFE_INTEGER;
  entries.sort((a, b) => rank(a) - rank(b));

  const base = new Map<string, RunResult | null>(Object.entries(project.scSync?.baseResults ?? {}));
  for (const [tcId, value] of incoming) base.set(tcId, value);

  const next = withSync(project, { baseResults: Object.fromEntries(base) });
  if (entries.length === 0 && project.draftResults === undefined) return next;
  return { ...next, draftResults: entries };
}

/**
 * Menautkan project ke halaman SC yang sudah ada (Requirement 1.2): menyimpan scPage, menandai
 * scShared, membuat scSync dasar (Base_Hasil dari halaman, lastSyncedAt = at), dan menggabungkan key
 * Jira Test dari halaman tanpa menimpa key milik project. Status project tidak berubah. Tidak
 * dibatasi status project. baseResults dan jiraTestKeys dipakai sesuai kunci dari pemanggil.
 */
export function linkProjectToExistingSc(
  state: AppState,
  projectId: string,
  input: LinkExistingScInput,
): AppState {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project || !input || !input.page) return state;
  if (typeof input.page.pageId !== 'string' || typeof input.page.pageUrl !== 'string') return state;

  const base = new Map<string, RunResult | null>();
  for (const [tcId, value] of Object.entries(input.baseResults ?? {})) {
    const v = asRunResult(value);
    if (v !== undefined) base.set(tcId, v);
  }

  let jiraTestKeys = project.jiraTestKeys;
  const fromPage = new Map<string, string>();
  for (const [tcId, key] of Object.entries(input.jiraTestKeys ?? {})) {
    if (typeof key === 'string' && key.trim() !== '') fromPage.set(tcId, key.trim());
  }
  if (fromPage.size > 0) {
    const merged = new Map(fromPage);
    for (const [tcId, key] of Object.entries(project.jiraTestKeys ?? {})) {
      if (typeof key === 'string' && key.trim() !== '') merged.set(tcId, key);
    }
    jiraTestKeys = Object.fromEntries(merged);
  }

  const scSync: ScSyncState = { baseResults: Object.fromEntries(base), lastSyncedAt: input.at };
  const linked: Project = {
    ...project,
    scPage: { pageId: input.page.pageId, pageUrl: input.page.pageUrl },
    scShared: true,
    scSync,
    ...(jiraTestKeys !== undefined && { jiraTestKeys }),
  };
  return { ...state, projects: state.projects.map((p) => (p.id === projectId ? linked : p)) };
}

/**
 * Menerapkan hasil dari halaman (Requirement 3.1, "apply") ke draftResults dan Base_Hasil. Hanya TC
 * milik project. Evidence tidak berubah. Menerapkan hasil yang sama dua kali sama dengan sekali.
 */
export function applyRemoteResults(
  state: AppState,
  projectId: string,
  items: RemoteResultItem[],
  at: string,
): AppState {
  return updateOpenProject(state, projectId, (project) => {
    const next = withRemoteResults(state, project, items);
    if (next === project) return project;
    return typeof at === 'string' ? withSync(next, { lastSyncedAt: at }) : next;
  });
}

const CONTENT_TEXT_FIELDS = ['functionName', 'name', 'expectedResult'] as const;

/**
 * Menerapkan isi TC dari halaman (Requirement 4.2). Hanya functionName, name, testData, steps, dan
 * expectedResult; id, order, projectId, jiraKey, sourceId, dan scenarioType tetap. Nilai kosong tidak
 * menimpa field wajib (Requirement 4.5). TC yang bukan milik project diabaikan.
 */
export function applyRemoteContent(
  state: AppState,
  projectId: string,
  patches: RemoteContentItem[],
): AppState {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project || project.status === 'Completed' || !Array.isArray(patches)) return state;
  const own = projectTcIds(state, projectId);

  const updates = new Map<string, ScenarioTestCase>();
  for (const item of patches) {
    if (!item || typeof item.tcId !== 'string' || !own.has(item.tcId) || !item.patch) continue;
    const current = updates.get(item.tcId) ?? state.scenarioTestCases.find((t) => t.id === item.tcId);
    if (!current) continue;
    const next: ScenarioTestCase = { ...current };
    for (const field of CONTENT_TEXT_FIELDS) {
      const value = item.patch[field];
      if (typeof value === 'string' && value.trim() !== '') next[field] = value.trim();
    }
    if (typeof item.patch.testData === 'string') next.testData = item.patch.testData.trim();
    if (Array.isArray(item.patch.steps)) {
      const steps = item.patch.steps
        .filter((s): s is string => typeof s === 'string')
        .map((s) => s.trim())
        .filter((s) => s !== '');
      if (steps.length > 0) next.steps = steps;
    }
    updates.set(item.tcId, next);
  }

  let changed = false;
  const scenarioTestCases = state.scenarioTestCases.map((t) => {
    const next = updates.get(t.id);
    if (!next || JSON.stringify(next) === JSON.stringify(t)) return t;
    changed = true;
    return next;
  });
  return changed ? { ...state, scenarioTestCases } : state;
}

/**
 * Menyelesaikan satu bentrok hasil (Requirement 3.2). 'remote': nilai halaman ditulis ke draftResults
 * dan Base_Hasil. 'local': hasil lokal dipertahankan dan Base_Hasil tidak berubah sampai terkirim
 * (markSent); TC dicatat di scSync.sendLocalTcIds dengan hasil halaman saat itu (sendLocalRemote) agar
 * sinkronisasi tidak menandainya bentrok lagi. Pada keduanya TC dihapus dari conflictTcIds.
 */
export function resolveConflict(
  state: AppState,
  projectId: string,
  tcId: string,
  choice: ConflictChoice,
  remoteValue: RunResult | null,
): AppState {
  return updateOpenProject(state, projectId, (project) => {
    if (!projectTcIds(state, projectId).has(tcId)) return project;
    if (choice === 'remote') {
      if (asRunResult(remoteValue) === undefined) return project;
      return withoutConflicts(withRemoteResults(state, project, [{ tcId, value: remoteValue }]), [tcId]);
    }
    if (choice === 'local') {
      const cleared = withoutConflicts(project, [tcId]);
      const seen = asRunResult(remoteValue);
      if (seen === undefined) return cleared;
      // Catat pilihan "Kirim punya saya" bersama hasil halaman saat itu, supaya sinkronisasi berikutnya tidak
      // menandai bentrok yang sama lagi selama halaman belum berubah. Base_Hasil tidak berubah.
      const ids = project.scSync?.sendLocalTcIds ?? [];
      return withSync(cleared, {
        sendLocalTcIds: ids.includes(tcId) ? ids : [...ids, tcId],
        sendLocalRemote: { ...(project.scSync?.sendLocalRemote ?? {}), [tcId]: seen },
      });
    }
    return project;
  });
}

/**
 * Memperbarui Base_Hasil dengan hasil yang berhasil dikirim (Requirement 3.3). Hanya TC milik project.
 * TC yang terkirim tidak lagi bentrok. Hasil lokal (draftResults) tidak berubah.
 */
export function markSent(state: AppState, projectId: string, items: RemoteResultItem[]): AppState {
  return updateOpenProject(state, projectId, (project) => {
    const own = projectTcIds(state, projectId);
    const sent = new Map<string, RunResult | null>();
    for (const item of Array.isArray(items) ? items : []) {
      if (!item || typeof item.tcId !== 'string' || !own.has(item.tcId)) continue;
      const value = asRunResult(item.value);
      if (value !== undefined) sent.set(item.tcId, value);
    }
    if (sent.size === 0) return project;
    const base = new Map<string, RunResult | null>(Object.entries(project.scSync?.baseResults ?? {}));
    for (const [tcId, value] of sent) base.set(tcId, value);
    const patch: Partial<ScSyncState> = { baseResults: Object.fromEntries(base) };
    // Hasil terkirim: penanda "Kirim punya saya" untuk TC itu selesai.
    const sendIds = project.scSync?.sendLocalTcIds;
    if (sendIds?.some((id) => sent.has(id))) {
      patch.sendLocalTcIds = sendIds.filter((id) => !sent.has(id));
      patch.sendLocalRemote = withoutKeys(project.scSync?.sendLocalRemote, sent.keys());
    }
    return withoutConflicts(withSync(project, patch), [...sent.keys()]);
  });
}

/**
 * Mencatat status TC yang berhasil ditulis ke halaman SC pada project yang bukan `scShared` (Phase 11
 * Requirement 9.2): `sentResults`, dasar perbandingan "status berbeda dari yang terkirim". Hanya TC milik
 * project dan nilai valid; project Completed atau tanpa perubahan mengembalikan state yang sama.
 * Hasil lokal (draftResults) tidak berubah.
 */
export function recordSentResults(state: AppState, projectId: string, items: RemoteResultItem[]): AppState {
  return updateOpenProject(state, projectId, (project) => {
    const own = projectTcIds(state, projectId);
    const sent = new Map<string, RunResult | null>();
    for (const item of Array.isArray(items) ? items : []) {
      if (!item || typeof item.tcId !== 'string' || !own.has(item.tcId)) continue;
      const value = asRunResult(item.value);
      if (value !== undefined) sent.set(item.tcId, value);
    }
    if (sent.size === 0) return project;
    return { ...project, sentResults: { ...(project.sentResults ?? {}), ...Object.fromEntries(sent) } };
  });
}

/**
 * Mencatat hasil yang berhasil ditulis ke halaman SC (dipanggil setelah sendTcEvidence berhasil).
 * Project tertaut: Base_Hasil (markSent). Pembuat (syncRole 'creator', Phase 13 Requirement 117): sentResults
 * (dasar needsSend) dan Base_Hasil, supaya sinkronisasi berikutnya tidak melihat bentrok palsu pada hasil yang
 * baru dikirim. Project lain: hanya sentResults (Phase 11 Requirement 9.2).
 */
export function recordSentToPage(state: AppState, projectId: string, items: RemoteResultItem[]): AppState {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return state;
  if (project.scShared === true) return markSent(state, projectId, items);
  const recorded = recordSentResults(state, projectId, items);
  return syncRole(project) === 'creator' ? markSent(recorded, projectId, items) : recorded;
}

/** Salinan record tanpa kunci `keys`. */
function withoutKeys<T>(rec: Record<string, T> | undefined, keys: Iterable<string>): Record<string, T> {
  const drop = new Set(keys);
  return Object.fromEntries(Object.entries(rec ?? {}).filter(([k]) => !drop.has(k)));
}

/**
 * Menyimpan penanda sinkronisasi terakhir (Requirement 2.3, 3.2, 5.3). Daftar yang diberikan
 * menggantikan daftar lama, dibatasi pada TC milik project dan tanpa duplikat. Field yang tidak
 * diberikan tidak berubah.
 */
export function setSyncMarkers(state: AppState, projectId: string, markers: SyncMarkersInput): AppState {
  if (!markers) return state;
  return updateOpenProject(state, projectId, (project) => {
    const own = projectTcIds(state, projectId);
    const clean = (ids: unknown): string[] | undefined =>
      Array.isArray(ids)
        ? Array.from(new Set(ids.filter((id): id is string => typeof id === 'string' && own.has(id))))
        : undefined;
    const patch: Partial<ScSyncState> = {};
    const mismatched = clean(markers.mismatchedTcIds);
    const conflict = clean(markers.conflictTcIds);
    const missing = clean(markers.missingTcIds);
    if (mismatched) patch.mismatchedTcIds = mismatched;
    if (conflict) patch.conflictTcIds = conflict;
    if (missing) patch.missingTcIds = missing;
    const sendLocal = clean(markers.sendLocalTcIds);
    if (sendLocal) {
      patch.sendLocalTcIds = sendLocal;
      const keep = new Set(sendLocal);
      const recorded = project.scSync?.sendLocalRemote ?? {};
      patch.sendLocalRemote = Object.fromEntries(Object.entries(recorded).filter(([k]) => keep.has(k)));
    }
    if (typeof markers.lastSyncedAt === 'string') patch.lastSyncedAt = markers.lastSyncedAt;
    if (Object.keys(patch).length === 0) return project;
    return withSync(project, patch);
  });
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
    // Phase 13 Part 2 (Requirement 85.2): field tambahan (updatedAt, updatedBy) ikut tersimpan.
    draftResults.push({ ...found, scenarioTestCaseId: t.id, result, evidence: [...found.evidence] });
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
  testerPn?: string | null,
  /**
   * Opsional. Nama berkas evidence terkirim yang dipakai saat pengiriman dimulai (existingNamesOf), agar nama yang
   * dicatat sama dengan yang diunggah. Bawaan: dihitung dari project saat ini.
   */
  existingFilenames?: ExistingFilenames,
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
  // Status di draft tersimpan lebih baru daripada `results` (salinan saat kirim dimulai): tiap perubahan status
  // di layar langsung disimpan, dan hasil dari halaman SC ikut ditulis ke sini. Status yang diubah user selama
  // pengiriman tidak boleh kembali ke nilai lama; evidence tetap dari `results` (yang dipakai rencana lampiran).
  const savedById = new Map(saved.map((r) => [r.scenarioTestCaseId, r]));
  const sentResults = results
    .filter((r) => sentIds.has(r.scenarioTestCaseId))
    .map((r) => {
      const current = savedById.get(r.scenarioTestCaseId);
      return current ? { ...r, result: current.result ?? null } : r;
    });
  const merged = [...saved.filter((r) => !sentIds.has(r.scenarioTestCaseId)), ...sentResults];
  const drafted = saveProjectDraft(state, projectId, merged);
  // Evidence yang terunggah ditandai terkirim (Requirement 37). Lampiran yang gagal tidak ditandai.
  // PN harus sama dengan yang dipakai saat unggah, agar nama cocok dengan failures[].filename.
  const current = state.projects.find((p) => p.id === projectId);
  const plan = attachmentPlan({ results }, testerPn, existingFilenames ?? existingNamesOf(current, results, testerPn));
  const newlySent = new Map<string, string>(); // evidenceId -> nama berkas yang terunggah
  for (const item of outcome.items) {
    if (item.status !== 'sent' && item.status !== 'partial') continue;
    const failedNames = new Set(item.failures.map((f) => f.filename));
    for (const p of plan) {
      if (p.testCaseNo === item.testCaseNo && !failedNames.has(p.filename)) newlySent.set(p.evidenceId, p.filename);
    }
  }
  const priorSent = current?.sentEvidenceIds ?? [];
  const sentEvidenceIds = Array.from(new Set([...priorSent, ...newlySent.keys()]));
  // Nama berkas dicatat hanya untuk evidence yang baru terkirim; evidence terkirim lama tidak ditulis ulang.
  const prior = new Set(priorSent);
  const fresh = [...newlySent].filter(([id]) => !prior.has(id));
  const sentFilenames =
    fresh.length === 0 ? current?.sentFilenames : { ...(current?.sentFilenames ?? {}), ...Object.fromEntries(fresh) };
  return {
    ...drafted,
    projects: drafted.projects.map((p) =>
      p.id === projectId ? (sentFilenames ? { ...p, sentEvidenceIds, sentFilenames } : { ...p, sentEvidenceIds }) : p,
    ),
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

/**
 * Stempel interaksi terakhir project: `lastActivityAt` bila berupa tanggal valid, selain itu `createdAt`
 * (data lama tidak memiliki field itu).
 */
export function activityStampOf(project: Pick<Project, 'createdAt' | 'lastActivityAt'>): string {
  const stamp = project.lastActivityAt;
  return typeof stamp === 'string' && Number.isFinite(Date.parse(stamp)) ? stamp : project.createdAt;
}

/** Urutan project: interaksi terbaru lebih dulu, seri diurutkan id menurun. */
export function compareProjectsByActivity(a: Project, b: Project): number {
  return compareStampsNewestFirst({ id: a.id, at: activityStampOf(a) }, { id: b.id, at: activityStampOf(b) });
}

/** Draft and Approved projects of a product, most recently used first. */
export function projectsForResume(state: AppState, productId: string): Project[] {
  return state.projects
    .filter((p) => p.productId === productId && (p.status === 'Draft' || p.status === 'Approved'))
    .sort(compareProjectsByActivity);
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
