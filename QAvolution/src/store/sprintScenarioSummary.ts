// Sprint_Summary dari data scenario (Req 7.15-7.21, 25.1-25.4, asumsi A9, D17). Fungsi murni.
// Tidak mengubah sprintSummary lama di store/selectors.ts.
import type { AppState } from '../types/workspace';
import type { Project, ProjectRun, ProjectStatus, RunResult, RunTestCaseResult } from '../types/scenario';
import { isInSprintWindow, type SprintWindow } from '../utils/sprint';

export type SprintScenarioCounts = {
  projects: number;
  testCases: number;
  pass: number;
  fail: number;
  /** TC project terhitung yang hasilnya Blocked. */
  blocked: number;
  /** TC project terhitung yang tidak punya hasil Pass, Fail, atau Blocked (NOT RUN atau belum ada run). */
  notYet: number;
  /** Project terhitung dengan status Completed (Done). */
  doneProjects: number;
  /** Project terhitung dengan status Approved (In progress, "Dalam proses"). */
  inProgressProjects: number;
  /** Project terhitung dengan status Draft. */
  draftProjects: number;
};

/**
 * Hasil TC satu project untuk Sprint_Summary. Bila project punya draftResults (termasuk daftar
 * kosong), draft itu yang dipakai, sama seperti savedResultsOf. Bila tidak, pakai run terbaru
 * project dengan productId Produk_Aktif.
 * Run terbaru hanya dipakai bila finishedAt-nya di dalam window. Selain itu hasil dianggap kosong.
 */
function sprintResultsOf(
  state: AppState,
  project: Project,
  productId: string,
  window: SprintWindow,
): RunTestCaseResult[] {
  if (project.draftResults !== undefined) return project.draftResults;
  let latest: ProjectRun | undefined;
  for (const run of state.projectRuns) {
    if (run.projectId === project.id && run.productId === productId) latest = run;
  }
  if (latest === undefined) return [];
  if (!isInSprintWindow(latest.finishedAt, window)) return [];
  return latest.results;
}

/**
 * Aturan rentang tanggal (Requirement 113 yang direvisi, Req 7.15-7.21 dan 25): project terhitung
 * hanya bila milik produk ini dan createdAt-nya di dalam rentang sprint yang diatur, untuk semua
 * status (Draft, Approved, Completed). Satu project dihitung sekali.
 * projects: jumlah project terhitung.
 * testCases: ScenarioTestCase milik project tersebut (TC tidak punya createdAt sendiri).
 * pass dan fail: TC project terhitung yang hasilnya Pass atau Fail (lihat sprintResultsOf).
 * blocked: TC project terhitung dengan hasil Blocked.
 * notYet: TC project terhitung tanpa hasil Pass, Fail, atau Blocked.
 * Selalu berlaku testCases = pass + fail + blocked + notYet (Req 28.2).
 * doneProjects, inProgressProjects, draftProjects: project terhitung menurut status.
 */
export function sprintScenarioSummary(
  state: AppState,
  productId: string,
  window: SprintWindow,
): SprintScenarioCounts {
  const counted = state.projects.filter(
    (p) => p.productId === productId && isInSprintWindow(p.createdAt, window),
  );

  let doneProjects = 0;
  let inProgressProjects = 0;
  let draftProjects = 0;
  for (const project of counted) {
    const status: ProjectStatus = project.status;
    if (status === 'Completed') doneProjects += 1;
    else if (status === 'Approved') inProgressProjects += 1;
    else if (status === 'Draft') draftProjects += 1;
  }

  const resultsByProject = new Map<string, Map<string, RunResult | null>>();
  for (const project of counted) {
    const entries = sprintResultsOf(state, project, productId, window).map(
      (r): [string, RunResult | null] => [r.scenarioTestCaseId, r.result],
    );
    resultsByProject.set(project.id, new Map(entries));
  }

  let testCases = 0;
  let pass = 0;
  let fail = 0;
  let blocked = 0;
  let notYet = 0;
  for (const tc of state.scenarioTestCases) {
    const results = resultsByProject.get(tc.projectId);
    if (results === undefined) continue;
    testCases += 1;
    const result = results.get(tc.id) ?? null;
    if (result === 'Pass') pass += 1;
    else if (result === 'Fail') fail += 1;
    else if (result === 'Blocked') blocked += 1;
    else notYet += 1;
  }

  return {
    projects: counted.length,
    testCases,
    pass,
    fail,
    blocked,
    notYet,
    doneProjects,
    inProgressProjects,
    draftProjects,
  };
}
