// src/services/workspaceStorage.ts
// Versioned persistence adapter for the Phase 3 workspace store.
//
// The storage handle is always a parameter (StorageLike), so this module never
// imports AsyncStorage. StoreProvider passes AsyncStorage; tests pass a fake
// in-memory store.
//
// Req 2.5, 2.6, 11.1, 11.2, 11.4, 11.5, 11.6.

import { PRODUCT_APPS } from '../constants/config';
import { createSeedData, STATE_VERSION } from '../store/seed';
import { sanitizeSprintRanges } from '../store/sprintRange';
import { dropLegacyDefects, normalizeDefectGroups } from '../store/defectGroups';
import { isJiraLink, isLegacyJiraKey } from '../utils/jiraLink';
import { parseJiraIssueKey } from '../utils/jiraIssueLink';
import { sanitizeCollaborators, sanitizeLastEditor, sanitizeOtherEdits } from '../utils/collaborators';
import { sanitizeResultActivity } from '../utils/recentActivity';
import { isValidShareCode } from '../utils/shareCode';
import type { ConfluenceState, ConfluenceStatus } from '../types/confluence';
import type {
  EvidenceItem,
  Project,
  ProjectMode,
  ProjectRun,
  ProjectSource,
  ProjectStatus,
  RunResult,
  RunTestCaseResult,
  ScenarioTestCase,
  ScenarioType,
  ScPageRef,
  ScSyncState,
} from '../types/scenario';
import type {
  Activity,
  ActivityType,
  AppState,
  Evidence,
  EvidenceStatus,
  Priority,
  Requirement,
  RequirementStatus,
  TestCase,
} from '../types/workspace';

// STATE_VERSION lives in seed.ts to avoid an import cycle (seed.ts must not
// import this module, which imports the seed).
export { STATE_VERSION };

export interface StorageLike {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export const STORAGE_KEY = 'qavolution.phase3.state';

const REQUIREMENT_STATUSES: readonly RequirementStatus[] = ['Draft', 'Aktif', 'Selesai'];
const PRIORITIES: readonly Priority[] = ['Tinggi', 'Sedang', 'Rendah'];
const EVIDENCE_STATUSES: readonly EvidenceStatus[] = ['Pass', 'Fail', 'Blocked'];
const ACTIVITY_TYPES: readonly ActivityType[] = [
  'Requirement ditambahkan',
  'Test case dibuat',
  'Evidence dicatat',
  'Create scenario',
  'Update status',
  'Delete project',
  'Project disetujui',
  'Evidence dikirim',
  'Project ditandai selesai',
  'Create defect ticket',
  'Update defect ticket',
  'Delete defect ticket',
  // Jenis lama tetap diterima agar entri tersimpan tidak ditolak saat dimuat (tanpa migrasi).
  'Project dibuat',
  'Project disimpan ke Draft',
  'Project dihapus',
];

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

type Rec = Record<string, unknown>;

function isRecord(value: unknown): value is Rec {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

function hasStrings(r: Rec, keys: readonly string[]): boolean {
  return keys.every((k) => isString(r[k]));
}

function isArrayOf<T>(value: unknown, check: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every(check);
}

function isRequirement(value: unknown): value is Requirement {
  return (
    isRecord(value) &&
    hasStrings(value, ['id', 'productId', 'title', 'description', 'createdAt']) &&
    isOneOf(value.status, REQUIREMENT_STATUSES) &&
    isOneOf(value.priority, PRIORITIES)
  );
}

function isTestCase(value: unknown): value is TestCase {
  return (
    isRecord(value) &&
    hasStrings(value, ['id', 'productId', 'requirementId', 'title', 'expectedResult', 'createdAt']) &&
    isArrayOf(value.steps, isString)
  );
}

function isEvidence(value: unknown): value is Evidence {
  return (
    isRecord(value) &&
    hasStrings(value, ['id', 'productId', 'testCaseId', 'note', 'createdAt']) &&
    isOneOf(value.status, EVIDENCE_STATUSES)
  );
}

function isActivity(value: unknown): value is Activity {
  return (
    isRecord(value) &&
    hasStrings(value, ['id', 'productId', 'description', 'createdAt']) &&
    isOneOf(value.type, ACTIVITY_TYPES) &&
    typeof value.archived === 'boolean'
  );
}

// ---- Phase 4 guards ----

const PROJECT_MODES: readonly ProjectMode[] = ['manual', 'ai'];
const PROJECT_STATUSES: readonly ProjectStatus[] = ['Draft', 'Approved', 'Completed'];
const PROJECT_SOURCES: readonly ProjectSource[] = ['import', 'manual'];
const RUN_RESULTS: readonly RunResult[] = ['Pass', 'Fail', 'Blocked'];
const EVIDENCE_TYPES: readonly EvidenceItem['type'][] = ['image', 'video'];
const CONFLUENCE_STATUSES: readonly ConfluenceStatus[] = ['not_sent', 'sent', 'partial', 'failed'];
const SCENARIO_TYPES: readonly ScenarioType[] = ['Normal', 'Variasi', 'Abnormal'];

function isNonBlankString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function isStringOrNull(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isScPageRef(value: unknown): value is ScPageRef {
  return isRecord(value) && hasStrings(value, ['pageId', 'pageUrl']);
}

// ---- Phase 11: field project bersama (scShared, scSync) ----
//
// Field baru ini TIDAK ditolak oleh isProject: state lama tanpa field itu dan state dengan field yang
// rusak sama-sama diterima. Field yang rusak dibuang oleh sanitizeProjectSharing saat deserialize,
// mengikuti pola sanitizeSprintRanges (seluruh state tidak pernah ditolak karenanya).

const SC_SYNC_ID_LISTS = ['mismatchedTcIds', 'conflictTcIds', 'missingTcIds', 'sendLocalTcIds'] as const;

// Cache collaborator (Phase 11 Part 2 task 21.1). Semuanya opsional.
const COLLAB_CACHE_KEYS = ['collaborators', 'scCollabSyncedAt', 'scLastEditor', 'scOtherEdits'] as const;
const COLLAB_CACHE_SANITIZERS: Record<(typeof COLLAB_CACHE_KEYS)[number], (raw: unknown) => unknown> = {
  collaborators: sanitizeCollaborators,
  scCollabSyncedAt: (raw) => (isString(raw) ? raw : undefined),
  scLastEditor: sanitizeLastEditor,
  scOtherEdits: sanitizeOtherEdits,
};

function isBaseResults(value: unknown): value is Record<string, RunResult | null> {
  return isRecord(value) && Object.values(value).every((v) => v === null || isOneOf(v, RUN_RESULTS));
}

/**
 * scSync yang valid: baseResults wajib record tcId -> Pass/Fail/Blocked/null. Sub-field opsional yang
 * rusak dibuang satu per satu. undefined bila scSync sendiri tidak bisa dipakai. Objek masukan yang
 * sudah valid dikembalikan apa adanya.
 */
function sanitizeScSync(raw: unknown): ScSyncState | undefined {
  if (!isRecord(raw) || !isBaseResults(raw.baseResults)) return undefined;
  const out: ScSyncState = { baseResults: raw.baseResults };
  if (isString(raw.lastSyncedAt)) out.lastSyncedAt = raw.lastSyncedAt;
  for (const key of SC_SYNC_ID_LISTS) {
    const list = raw[key];
    if (isArrayOf(list, isString)) out[key] = list;
  }
  if (isBaseResults(raw.sendLocalRemote)) out.sendLocalRemote = raw.sendLocalRemote;
  const dropped = Object.keys(raw).some((k) => !(k in out));
  return dropped ? out : (raw as ScSyncState);
}

/**
 * Membuang scShared bukan boolean, scSync yang rusak, dan shareCode yang bukan string 6 digit dari tiap
 * project, tanpa menolak state.
 * Mengembalikan objek yang sama bila tidak ada yang perlu dibuang.
 */
export function sanitizeProjectSharing(state: AppState): AppState {
  let changed = false;
  const projects = state.projects.map((project) => {
    const rec = project as unknown as Rec;
    if (
      !('scShared' in rec) &&
      !('scSync' in rec) &&
      !('sentResults' in rec) &&
      !('sentFilenames' in rec) &&
      !('shareCode' in rec) &&
      !COLLAB_CACHE_KEYS.some((k) => k in rec)
    ) {
      return project;
    }
    const next: Rec = { ...rec };
    let dirty = false;
    // Cache collaborator (Phase 11 Part 2 task 21.1): entri rusak dibuang, field yang tidak bisa dipakai dibuang
    // seluruhnya, dan state tidak pernah ditolak. Hasil yang sama persis dengan isi tersimpan tidak menandai perubahan.
    for (const key of COLLAB_CACHE_KEYS) {
      if (!(key in rec)) continue;
      const clean = COLLAB_CACHE_SANITIZERS[key](rec[key]);
      if (clean === undefined) {
        delete next[key];
        dirty = true;
      } else if (JSON.stringify(clean) !== JSON.stringify(rec[key])) {
        next[key] = clean;
        dirty = true;
      }
    }
    // shareCode (Phase 11 Part 2 task 20.1): hanya string 6 digit yang dipertahankan; selain itu dibuang
    // tanpa menolak state.
    if ('shareCode' in rec && !(isString(rec.shareCode) && isValidShareCode(rec.shareCode))) {
      delete next.shareCode;
      dirty = true;
    }
    // sentFilenames (task 17.1): record evidenceId -> nama berkas. Bukan record: field dibuang. Entri bukan string
    // atau kosong dibuang satu per satu. State tidak pernah ditolak.
    if ('sentFilenames' in rec) {
      const raw = rec.sentFilenames;
      if (!isRecord(raw)) {
        delete next.sentFilenames;
        dirty = true;
      } else if (!Object.values(raw).every((v) => isString(v) && v !== '')) {
        next.sentFilenames = Object.fromEntries(Object.entries(raw).filter(([, v]) => isString(v) && v !== ''));
        dirty = true;
      }
    }
    // sentResults (task 15.1): record tcId -> Pass/Fail/Blocked/null; yang rusak dibuang, state tidak ditolak.
    if ('sentResults' in rec && !isBaseResults(rec.sentResults)) {
      delete next.sentResults;
      dirty = true;
    }
    if ('scShared' in rec && typeof rec.scShared !== 'boolean') {
      delete next.scShared;
      dirty = true;
    }
    if ('scSync' in rec) {
      const clean = sanitizeScSync(rec.scSync);
      if (clean === undefined) {
        delete next.scSync;
        dirty = true;
      } else if (clean !== rec.scSync) {
        next.scSync = clean;
        dirty = true;
      }
    }
    if (!dirty) return project;
    changed = true;
    return next as unknown as Project;
  });
  return changed ? { ...state, projects } : state;
}

/**
 * Phase 11 Part 3 findings: `lastActivityAt` opsional. Nilai yang bukan string tanggal valid dibuang dari project
 * yang bersangkutan (urutan jatuh ke `createdAt`), dan state tidak pernah ditolak. Mengembalikan objek yang sama
 * bila semua nilai valid atau tidak ada.
 */
export function sanitizeProjectActivity(state: AppState): AppState {
  let changed = false;
  const projects = state.projects.map((project) => {
    const rec = project as unknown as Rec;
    if (!('lastActivityAt' in rec)) return project;
    const stamp = rec.lastActivityAt;
    if (isString(stamp) && Number.isFinite(Date.parse(stamp))) return project;
    const next: Rec = { ...rec };
    delete next.lastActivityAt;
    changed = true;
    return next as unknown as Project;
  });
  return changed ? { ...state, projects } : state;
}

/**
 * Phase 13 Part 2 (Requirement 85.3): `updatedAt` dan `updatedBy` opsional di hasil TC (draftResults dan hasil run).
 * Nilai rusak dibuang per entri, state tidak pernah ditolak. Mengembalikan objek yang sama bila tidak ada yang dibuang.
 */
export function sanitizeResultsActivity(state: AppState): AppState {
  let changed = false;
  const cleanList = (list: RunTestCaseResult[]): RunTestCaseResult[] => {
    let listChanged = false;
    const out = list.map((entry) => {
      const next = sanitizeResultActivity(entry);
      if (next !== entry) listChanged = true;
      return next;
    });
    if (!listChanged) return list;
    changed = true;
    return out;
  };
  const projects = state.projects.map((project) => {
    if (!project.draftResults) return project;
    const draftResults = cleanList(project.draftResults);
    return draftResults === project.draftResults ? project : { ...project, draftResults };
  });
  const projectRuns = state.projectRuns.map((run) => {
    const results = cleanList(run.results);
    return results === run.results ? run : { ...run, results };
  });
  return changed ? { ...state, projects, projectRuns } : state;
}

/**
 * Phase 12 (Requirement 48): `jiraTaskKey` dan `jiraTaskTitle` opsional. Key yang bukan string atau bukan key huruf
 * besar yang valid (`parseJiraIssueKey(key) !== key`) membuang key dan judul. Judul yang bukan string, atau judul
 * tanpa key, dibuang. State tidak pernah ditolak. Mengembalikan objek yang sama bila tidak ada yang dibuang.
 */
export function sanitizeProjectJiraTask(state: AppState): AppState {
  let changed = false;
  const projects = state.projects.map((project) => {
    const rec = project as unknown as Rec;
    const hasKey = 'jiraTaskKey' in rec;
    const hasTitle = 'jiraTaskTitle' in rec;
    if (!hasKey && !hasTitle) return project;
    const key = rec.jiraTaskKey;
    const keyValid = hasKey && isString(key) && parseJiraIssueKey(key) === key;
    const titleValid = hasTitle && keyValid && isString(rec.jiraTaskTitle);
    const dropKey = hasKey && !keyValid;
    const dropTitle = hasTitle && !titleValid;
    if (!dropKey && !dropTitle) return project;
    const next: Rec = { ...rec };
    if (dropKey) delete next.jiraTaskKey;
    if (dropTitle) delete next.jiraTaskTitle;
    changed = true;
    return next as unknown as Project;
  });
  return changed ? { ...state, projects } : state;
}

function isProject(value: unknown): value is Project {
  if (
    !isRecord(value) ||
    !hasStrings(value, ['id', 'title', 'productId', 'createdAt']) ||
    !isOneOf(value.mode, PROJECT_MODES) ||
    !isOneOf(value.status, PROJECT_STATUSES) ||
    !isStringOrNull(value.confluenceFolderUrl)
  ) {
    return false;
  }
  // source opsional: hanya 'import' atau 'manual'. Data lama tanpa field ini tetap valid.
  if ('source' in value && !isOneOf(value.source, PROJECT_SOURCES)) return false;
  // scPage opsional: project tanpa field ini (data lama) tetap valid.
  if ('scPage' in value && !isScPageRef(value.scPage)) return false;
  // draftResults opsional dengan bentuk yang sama seperti hasil run (data lama tidak memilikinya).
  if ('draftResults' in value && !isArrayOf(value.draftResults, isRunTestCaseResult)) return false;
  // sentEvidenceIds opsional: daftar id evidence yang sudah terkirim (data lama tidak memilikinya).
  if ('sentEvidenceIds' in value && !isArrayOf(value.sentEvidenceIds, isString)) return false;
  // Field Jira opsional (Phase 9 Requirement 95.1). Tanpa menaikkan STATE_VERSION (95.2).
  if ('jiraEpicKey' in value && !isString(value.jiraEpicKey)) return false;
  if ('jiraTestSetKey' in value && !isString(value.jiraTestSetKey)) return false;
  if ('jiraTestSetLinked' in value && typeof value.jiraTestSetLinked !== 'boolean') return false;
  if ('jiraTestKeys' in value && !isStringRecord(value.jiraTestKeys)) return false;
  if ('jiraScPagePatched' in value && typeof value.jiraScPagePatched !== 'boolean') return false;
  if (value.mode === 'manual') return value.frdText === null && value.trdText === null;
  return isNonBlankString(value.frdText) && isStringOrNull(value.trdText);
}

function isScenarioTestCase(value: unknown): value is ScenarioTestCase {
  if (
    !isRecord(value) ||
    !hasStrings(value, ['id', 'projectId', 'functionName', 'name', 'testData', 'expectedResult']) ||
    !isArrayOf(value.steps, isString) ||
    typeof value.order !== 'number' ||
    !Number.isInteger(value.order) ||
    value.order < 1
  ) {
    return false;
  }
  // Field opsional Phase 8: data lama tanpa kedua field tetap valid (Requirement 17.4).
  if ('sourceId' in value && !isString(value.sourceId)) return false;
  if ('scenarioType' in value && !isOneOf(value.scenarioType, SCENARIO_TYPES)) return false;
  if ('jiraKey' in value) {
    // Requirement 88.1: link Jira. Kunci bentuk lama tetap diterima agar data tersimpan tidak hilang.
    return isString(value.jiraKey) && (isJiraLink(value.jiraKey) || isLegacyJiraKey(value.jiraKey));
  }
  return true;
}

function isEvidenceItem(value: unknown): value is EvidenceItem {
  return (
    isRecord(value) &&
    hasStrings(value, ['id', 'testCaseId', 'uri', 'capturedAt']) &&
    isOneOf(value.type, EVIDENCE_TYPES) &&
    isNonBlankString(value.device)
  );
}

function isRunTestCaseResult(value: unknown): value is RunTestCaseResult {
  return (
    isRecord(value) &&
    isString(value.scenarioTestCaseId) &&
    (value.result === null || isOneOf(value.result, RUN_RESULTS)) &&
    isArrayOf(value.evidence, isEvidenceItem)
  );
}

function isConfluenceState(value: unknown): value is ConfluenceState {
  if (!isRecord(value) || !isOneOf(value.status, CONFLUENCE_STATUSES)) return false;
  for (const key of ['pageId', 'pageUrl', 'publishedAt', 'lastError']) {
    if (key in value && !isString(value[key])) return false;
  }
  if ('failedAttachments' in value && !isArrayOf(value.failedAttachments, isString)) return false;
  return true;
}

function isProjectRun(value: unknown): value is ProjectRun {
  return (
    isRecord(value) &&
    hasStrings(value, [
      'id',
      'projectId',
      'title',
      'productId',
      'finishedAt',
      'confirmedAt',
      'testerPersonalNumber',
    ]) &&
    isStringOrNull(value.testerDisplayName) &&
    isNonNegativeInt(value.pass) &&
    isNonNegativeInt(value.fail) &&
    isNonNegativeInt(value.blocked) &&
    isNonNegativeInt(value.total) &&
    isArrayOf(value.results, isRunTestCaseResult) &&
    isConfluenceState(value.confluence)
  );
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every(isString);
}

/** True when `value` has the Phase 3 arrays with the expected item shapes. */
function hasPhase3Shape(value: Rec): boolean {
  return (
    isArrayOf(value.requirements, isRequirement) &&
    isArrayOf(value.testCases, isTestCase) &&
    isArrayOf(value.evidence, isEvidence) &&
    isArrayOf(value.activities, isActivity)
  );
}

/**
 * True when `value` has the AppState shape of the current STATE_VERSION:
 * matching version, `activeProductId` string or null, the four Phase 3 arrays,
 * the three Phase 4 arrays and the `lastFolderUrlByProduct` record of strings.
 */
export function validateState(value: unknown): value is AppState {
  if (!isRecord(value)) return false;
  if (value.version !== STATE_VERSION) return false;
  if (value.activeProductId !== null && !isString(value.activeProductId)) return false;
  return (
    hasPhase3Shape(value) &&
    isArrayOf(value.projects, isProject) &&
    isArrayOf(value.scenarioTestCases, isScenarioTestCase) &&
    isArrayOf(value.projectRuns, isProjectRun) &&
    isStringRecord(value.lastFolderUrlByProduct)
  );
}

/**
 * Turns a valid version-1 (Phase 3) state into a version-2 state, keeping all
 * Phase 3 fields and adding the empty Phase 4 collections. Returns null for
 * anything else (R11.3).
 */
export function migrateState(old: unknown): AppState | null {
  if (!isRecord(old) || old.version !== 1) return null;
  if (old.activeProductId !== null && !isString(old.activeProductId)) return null;
  if (!hasPhase3Shape(old)) return null;
  return {
    ...(old as unknown as Omit<AppState, 'version'>),
    version: 2,
    projects: [],
    scenarioTestCases: [],
    projectRuns: [],
    lastFolderUrlByProduct: {},
  };
}

// ---------------------------------------------------------------------------
// Serialization
// ---------------------------------------------------------------------------

/** JSON encoding of the state (Req 11.4). */
export function serialize(state: AppState): string {
  return JSON.stringify(state);
}

/** Parses and validates a stored value. Returns null on a missing, unparseable or invalid value (Req 11.5). */
export function deserialize(raw: string | null): AppState | null {
  if (raw === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  // sprintRanges is optional: a valid entry is kept, an invalid one is dropped,
  // and the state is never rejected because of it. The legacy `defects` key from
  // earlier builds is dropped without error (Phase 10 Part 3 Req 10.5).
  // scShared dan scSync (Phase 11) yang rusak dibuang dari project yang bersangkutan, bukan state-nya.
  // jiraTaskKey dan jiraTaskTitle (Phase 12) yang rusak juga dibuang per project, paling awal di rantai.
  const clean = (s: AppState) =>
    normalizeDefectGroups(
      dropLegacyDefects(
        sanitizeSprintRanges(
          sanitizeProjectActivity(sanitizeProjectSharing(sanitizeProjectJiraTask(sanitizeResultsActivity(s)))),
        ),
      ),
    );
  if (validateState(parsed)) return clean(parsed);
  const migrated = migrateState(parsed);
  return migrated !== null && validateState(migrated) ? clean(migrated) : null;
}

// ---------------------------------------------------------------------------
// Active product
// ---------------------------------------------------------------------------

/**
 * Keeps `activeProductId` when it matches a PRODUCT_APPS entry (Req 2.5) and
 * sets it to null otherwise (Req 2.6). Returns the same object when unchanged.
 */
export function resolveActiveProduct(state: AppState): AppState {
  const id = state.activeProductId;
  if (id === null) return state;
  if (PRODUCT_APPS.some((p) => p.id === id)) return state;
  return { ...state, activeProductId: null };
}

// ---------------------------------------------------------------------------
// Storage I/O
// ---------------------------------------------------------------------------

/** An App_State with no records, at the current STATE_VERSION (Req 19.4). */
export function createEmptyState(): AppState {
  return {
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
}

/**
 * Loads the persisted state.
 * - First run (no value stored): returns an empty state and does not write (Req 19.4).
 * - Valid stored data: kept as is, `seeded: false` (Req 11.2).
 * - Unparseable or invalid data: overwritten with the seed data, `seeded: true` (Req 11.5).
 *   Records with seed ids are removed afterwards by removeSeedRecords in StoreProvider.
 * The active product id is resolved against PRODUCT_APPS (Req 2.5, 2.6).
 *
 * A failed read is treated like a first run. A failed seed write is not
 * thrown: the seeded state is still returned so the app can continue, and the
 * next saveState call surfaces any persistent write failure (Req 11.6).
 */
export async function loadState(
  storage: StorageLike,
  now: Date = new Date(),
): Promise<{ state: AppState; seeded: boolean }> {
  let raw: string | null = null;
  try {
    raw = await storage.getItem(STORAGE_KEY);
  } catch {
    raw = null;
  }

  const stored = deserialize(raw);
  if (stored) {
    return { state: resolveActiveProduct(stored), seeded: false };
  }

  if (raw === null) {
    return { state: createEmptyState(), seeded: false };
  }

  const seed = createSeedData(now);
  try {
    await storage.setItem(STORAGE_KEY, serialize(seed));
  } catch {
    // Continue with the in-memory seed; see the doc comment above.
  }
  return { state: resolveActiveProduct(seed), seeded: true };
}

/** Writes the state. Rethrows any write failure so the caller can show an error (Req 11.6). */
export async function saveState(storage: StorageLike, state: AppState): Promise<void> {
  await storage.setItem(STORAGE_KEY, serialize(state));
}
