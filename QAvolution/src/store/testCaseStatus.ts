// src/store/testCaseStatus.ts
// Status terbaru sebuah test case, diambil dari run milik project (tanpa field status di model).
// Murni: tanpa React dan tanpa import native.
import type { RunResult } from '../types/scenario';
import type { AppState } from '../types/workspace';

function timeOf(iso: string): number {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? Number.NEGATIVE_INFINITY : t;
}

/**
 * Hasil test case pada run dengan finishedAt terbaru yang memuat hasil non-null untuk
 * test case itu. null bila belum pernah dijalankan.
 */
export function latestTestCaseResult(
  state: Pick<AppState, 'projectRuns'>,
  scenarioTestCaseId: string,
): RunResult | null {
  let best: RunResult | null = null;
  let bestTime = Number.NEGATIVE_INFINITY;
  for (const run of state.projectRuns) {
    const entry = run.results.find((r) => r.scenarioTestCaseId === scenarioTestCaseId);
    if (!entry || entry.result === null) continue;
    const time = timeOf(run.finishedAt);
    if (best === null || time > bestTime) {
      best = entry.result;
      bestTime = time;
    }
  }
  return best;
}
