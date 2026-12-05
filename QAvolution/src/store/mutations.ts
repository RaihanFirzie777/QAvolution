// src/store/mutations.ts
// Pure state changes for the Phase 3 workspace store (Req 2.2, 7, 8, 9).
//
// Every function returns a new AppState and never mutates the state or input it
// receives. When a call changes nothing (validation failure, unknown id), the
// returned state is the input state itself.
//
// Ids come from nextId (src/utils/ids.ts) with the caller-supplied IdSeed, so
// results are deterministic in tests. Starting at idSeed.counter, the counter
// is advanced past every id that already exists in the state (or was already
// handed out in the same call), so a new id never collides with an existing
// one, even when the caller reuses a seed.

import { nextId, type IdSeed } from '../utils/ids';
import type {
  Activity,
  AppState,
  Evidence,
  EvidenceInput,
  EvidenceStatus,
  TestCase,
  TestCaseInput,
} from '../types/workspace';

export type Validated<T> =
  | { ok: true; value: T }
  | { ok: false; errors: Record<string, string> }; // Indonesian messages

/** Indonesian validation messages, keyed by input field. */
export const VALIDATION_MESSAGES = {
  requirementMissing: 'Pilih requirement terlebih dahulu',
  requirementNotFound: 'Requirement tidak ditemukan untuk produk ini',
  titleBlank: 'Judul wajib diisi',
  stepsBlank: 'Isi minimal satu langkah',
  expectedResultBlank: 'Hasil yang diharapkan wajib diisi',
  testCaseNotFound: 'Test case tidak ditemukan',
  statusMissing: 'Pilih status hasil',
} as const;

const EVIDENCE_STATUSES: readonly EvidenceStatus[] = ['Pass', 'Fail', 'Blocked'];

function isBlank(value: string | null | undefined): boolean {
  return typeof value !== 'string' || value.trim().length === 0;
}

function existingIds(state: AppState): Set<string> {
  const ids = new Set<string>();
  for (const r of state.requirements) ids.add(r.id);
  for (const tc of state.testCases) ids.add(tc.id);
  for (const e of state.evidence) ids.add(e.id);
  for (const a of state.activities) ids.add(a.id);
  return ids;
}

/**
 * Returns one id per prefix, each absent from `taken` and from the others.
 * The counter starts at idSeed.counter and skips every colliding id.
 */
function freshIds(prefixes: string[], idSeed: IdSeed, taken: Set<string>): string[] {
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
 * Validates and creates a Test_Case for `productId` plus an Activity of type
 * "Test case dibuat" (Req 7.4, 7.5, 7.6, 7.7, 7.8). On failure it returns one
 * Indonesian message per invalid field and the unchanged state.
 */
export function createTestCase(
  state: AppState,
  productId: string,
  input: TestCaseInput,
  now: Date,
  idSeed: IdSeed,
): { state: AppState; result: Validated<TestCase> } {
  const errors: Record<string, string> = {};

  const requirementId = typeof input.requirementId === 'string' ? input.requirementId.trim() : '';
  if (requirementId.length === 0) {
    errors.requirementId = VALIDATION_MESSAGES.requirementMissing;
  } else if (
    !state.requirements.some((r) => r.id === requirementId && r.productId === productId)
  ) {
    errors.requirementId = VALIDATION_MESSAGES.requirementNotFound;
  }

  if (isBlank(input.title)) errors.title = VALIDATION_MESSAGES.titleBlank;

  const steps = (Array.isArray(input.steps) ? input.steps : [])
    .filter((s): s is string => typeof s === 'string')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (steps.length === 0) errors.steps = VALIDATION_MESSAGES.stepsBlank;

  if (isBlank(input.expectedResult)) errors.expectedResult = VALIDATION_MESSAGES.expectedResultBlank;

  if (Object.keys(errors).length > 0) {
    return { state, result: { ok: false, errors } };
  }

  const createdAt = now.toISOString();
  const [testCaseId, activityId] = freshIds(['TC', 'ACT'], idSeed, existingIds(state));

  const testCase: TestCase = {
    id: testCaseId,
    productId,
    requirementId,
    title: input.title.trim(),
    steps,
    expectedResult: input.expectedResult.trim(),
    createdAt,
  };

  const activity: Activity = {
    id: activityId,
    productId,
    type: 'Test case dibuat',
    description: `${testCase.id} ${testCase.title}`,
    createdAt,
    archived: false,
  };

  return {
    state: {
      ...state,
      testCases: [...state.testCases, testCase],
      activities: [...state.activities, activity],
    },
    result: { ok: true, value: testCase },
  };
}

/**
 * Validates and records Evidence for the Test_Case plus an Activity of type
 * "Evidence dicatat" (Req 8.2, 8.3, 8.4, 8.7). The Evidence and Activity take
 * the productId of the Test_Case. The note is stored as entered.
 */
export function recordEvidence(
  state: AppState,
  testCaseId: string,
  input: EvidenceInput,
  now: Date,
  idSeed: IdSeed,
): { state: AppState; result: Validated<Evidence> } {
  const errors: Record<string, string> = {};

  const testCase = state.testCases.find((tc) => tc.id === testCaseId);
  if (!testCase) errors.testCaseId = VALIDATION_MESSAGES.testCaseNotFound;

  const status = input.status;
  if (status === null || status === undefined || !EVIDENCE_STATUSES.includes(status)) {
    errors.status = VALIDATION_MESSAGES.statusMissing;
  }

  if (!testCase || Object.keys(errors).length > 0 || status === null) {
    return { state, result: { ok: false, errors } };
  }

  const createdAt = now.toISOString();
  const note = typeof input.note === 'string' ? input.note : '';
  const [evidenceId, activityId] = freshIds(['EV', 'ACT'], idSeed, existingIds(state));

  const evidence: Evidence = {
    id: evidenceId,
    productId: testCase.productId,
    testCaseId: testCase.id,
    status,
    note,
    createdAt,
  };

  const activity: Activity = {
    id: activityId,
    productId: testCase.productId,
    type: 'Evidence dicatat',
    description: `${status} untuk ${testCase.id} ${testCase.title}`,
    createdAt,
    archived: false,
  };

  return {
    state: {
      ...state,
      evidence: [...state.evidence, evidence],
      activities: [...state.activities, activity],
    },
    result: { ok: true, value: evidence },
  };
}

function setArchived(state: AppState, activityId: string, archived: boolean): AppState {
  const index = state.activities.findIndex((a) => a.id === activityId);
  if (index === -1 || state.activities[index].archived === archived) return state;
  const activities = state.activities.map((a, i) => (i === index ? { ...a, archived } : a));
  return { ...state, activities };
}

/** Sets the archived flag of the Activity to true; idempotent (Req 9.5, 9.8). */
export function archiveActivity(state: AppState, activityId: string): AppState {
  return setArchived(state, activityId, true);
}

/** Sets the archived flag of the Activity to false (Req 9.6, 9.7). */
export function restoreActivity(state: AppState, activityId: string): AppState {
  return setArchived(state, activityId, false);
}

/** Sets or clears the Active_Product (Req 2.2, 2.4). */
export function setActiveProduct(state: AppState, productId: string | null): AppState {
  return { ...state, activeProductId: productId };
}
