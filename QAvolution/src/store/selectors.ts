// src/store/selectors.ts
// Pure derivations of AppState for every tab (Req 3, 4, 5, 6, 7, 8, 9, 11.7).
//
// Every list selector returns a new array ordered newest first by createdAt.
// Records with the same timestamp are ordered by id descending (plain code-unit
// comparison, independent of locale), so the order is fully deterministic.
// Selectors never mutate the state they receive.

import { isInSprintWindow, type SprintWindow } from '../utils/sprint';
import type {
  Activity,
  AnalysisSummary,
  AppState,
  Evidence,
  EvidenceCounts,
  Requirement,
  SprintCounts,
  TestCase,
} from '../types/workspace';

const QUICK_HISTORY_LIMIT = 10;

type Timestamped = { id: string; createdAt: string };

// Unparseable timestamps sort as the oldest records.
function timeOf(createdAt: string): number {
  const t = Date.parse(createdAt);
  return Number.isNaN(t) ? Number.NEGATIVE_INFINITY : t;
}

function compareNewestFirst(a: Timestamped, b: Timestamped): number {
  const ta = timeOf(a.createdAt);
  const tb = timeOf(b.createdAt);
  if (ta !== tb) return ta > tb ? -1 : 1;
  if (a.id === b.id) return 0;
  return a.id > b.id ? -1 : 1;
}

function newestFirst<T extends Timestamped>(items: readonly T[]): T[] {
  return [...items].sort(compareNewestFirst);
}

/** All Activities of all products for the given filter, newest first (Req 9.2, 9.3). */
export function globalHistory(state: AppState, filter: 'aktif' | 'arsip'): Activity[] {
  const archived = filter === 'arsip';
  return newestFirst(state.activities.filter((a) => a.archived === archived));
}

/** At most 10 non-archived Activities of the product, newest first (Req 3.3, Requirement 112.1). */
export function quickHistory(state: AppState, productId: string): Activity[] {
  return globalHistory(state, 'aktif')
    .filter((a) => a.productId === productId)
    .slice(0, QUICK_HISTORY_LIMIT);
}

/** Counts of the product's records whose timestamp lies inside the sprint window (Req 4.1, 4.3). */
export function sprintSummary(state: AppState, productId: string, w: SprintWindow): SprintCounts {
  const inWindow = (r: { productId: string; createdAt: string }) =>
    r.productId === productId && isInSprintWindow(r.createdAt, w);

  let passEvidence = 0;
  let failEvidence = 0;
  for (const e of state.evidence) {
    if (!inWindow(e)) continue;
    if (e.status === 'Pass') passEvidence += 1;
    else if (e.status === 'Fail') failEvidence += 1;
  }

  return {
    requirements: state.requirements.filter(inWindow).length,
    testCases: state.testCases.filter(inWindow).length,
    passEvidence,
    failEvidence,
  };
}

/** Requirements of the product, newest first (Req 5.7, 6.1). */
export function requirementsForProduct(state: AppState, productId: string): Requirement[] {
  return newestFirst(state.requirements.filter((r) => r.productId === productId));
}

/** Test_Cases of the product, newest first (Req 5.7, 7.1). */
export function testCasesForProduct(state: AppState, productId: string): TestCase[] {
  return newestFirst(state.testCases.filter((tc) => tc.productId === productId));
}

/** Test_Cases linked to the Requirement, newest first (Req 6.7). */
export function testCasesForRequirement(state: AppState, requirementId: string): TestCase[] {
  return newestFirst(state.testCases.filter((tc) => tc.requirementId === requirementId));
}

/** Evidence of the Test_Case, newest first (Req 8.1). */
export function evidenceForTestCase(state: AppState, testCaseId: string): Evidence[] {
  return newestFirst(state.evidence.filter((e) => e.testCaseId === testCaseId));
}

/**
 * Requirements of the product that no Test_Case references, newest first
 * (Req 6.4, 6.6).
 */
export function requirementsWithoutTestCases(state: AppState, productId: string): Requirement[] {
  const covered = new Set(state.testCases.map((tc) => tc.requirementId));
  return requirementsForProduct(state, productId).filter((r) => !covered.has(r.id));
}

/** Per-status and per-priority counts plus the uncovered list (Req 6.2, 6.3, 6.4). */
export function analysisSummary(state: AppState, productId: string): AnalysisSummary {
  const byStatus: AnalysisSummary['byStatus'] = { Draft: 0, Aktif: 0, Selesai: 0 };
  const byPriority: AnalysisSummary['byPriority'] = { Tinggi: 0, Sedang: 0, Rendah: 0 };

  for (const r of state.requirements) {
    if (r.productId !== productId) continue;
    byStatus[r.status] += 1;
    byPriority[r.priority] += 1;
  }

  return {
    byStatus,
    byPriority,
    withoutTestCases: requirementsWithoutTestCases(state, productId),
  };
}

/** Pass, Fail and Blocked Evidence counts of the product (Req 8.5, 8.6). */
export function summaryReport(state: AppState, productId: string): EvidenceCounts {
  const counts: EvidenceCounts = { Pass: 0, Fail: 0, Blocked: 0 };
  for (const e of state.evidence) {
    if (e.productId === productId) counts[e.status] += 1;
  }
  return counts;
}
