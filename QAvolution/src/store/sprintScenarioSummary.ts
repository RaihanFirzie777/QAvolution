// Sprint_Summary dari data scenario (Req 7.15-7.21, asumsi A9, D17). Fungsi murni.
// Tidak mengubah sprintSummary lama di store/selectors.ts.
import type { AppState } from '../types/workspace';
import { isInSprintWindow, type SprintWindow } from '../utils/sprint';

export type SprintScenarioCounts = {
  projects: number;
  testCases: number;
  pass: number;
  fail: number;
};

/**
 * projects: project produk ini dengan createdAt di window.
 * testCases: ScenarioTestCase milik project tersebut (TC tidak punya createdAt sendiri).
 * pass/fail: hasil Pass dan Fail pada run produk ini dengan finishedAt di window;
 * hasil null dan Blocked tidak dihitung.
 */
export function sprintScenarioSummary(
  state: AppState,
  productId: string,
  window: SprintWindow,
): SprintScenarioCounts {
  const projectIds = new Set<string>();
  for (const p of state.projects) {
    if (p.productId === productId && isInSprintWindow(p.createdAt, window)) {
      projectIds.add(p.id);
    }
  }

  let testCases = 0;
  for (const t of state.scenarioTestCases) {
    if (projectIds.has(t.projectId)) testCases += 1;
  }

  let pass = 0;
  let fail = 0;
  for (const run of state.projectRuns) {
    if (run.productId !== productId || !isInSprintWindow(run.finishedAt, window)) continue;
    for (const r of run.results) {
      if (r.result === 'Pass') pass += 1;
      else if (r.result === 'Fail') fail += 1;
    }
  }

  return { projects: projectIds.size, testCases, pass, fail };
}
