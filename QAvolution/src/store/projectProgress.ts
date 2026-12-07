// src/store/projectProgress.ts
// Progres testing satu project, dihitung dari data tersimpan (draft hasil atau run lama).
// Dipakai daftar Workspace dan detail project (Phase 9 Requirement 10.1, 20.5).
// Murni: tanpa React dan tanpa import native. Input tidak diubah.

import type { EvidenceItem, RunResult, RunTestCaseResult } from '../types/scenario';
import type { AppState } from '../types/workspace';
import { scenarioTestCasesForProject } from './scenario';

export type ProjectProgress = {
  total: number; // jumlah test case project
  pass: number;
  fail: number;
  blocked: number;
  notRecorded: number; // test case tanpa status Pass, Fail, atau Blocked
};

/**
 * Hasil TC yang tersimpan untuk project. Memakai draft bila ada. Project lama tanpa draft
 * memakai run terbaru miliknya. Kosong bila keduanya tidak ada.
 */
export function savedResultsOf(state: AppState, projectId: string): RunTestCaseResult[] {
  const project = state.projects.find((p) => p.id === projectId);
  if (project?.draftResults !== undefined) return project.draftResults;
  let latest: RunTestCaseResult[] = [];
  for (const run of state.projectRuns) {
    if (run.projectId === projectId) latest = run.results;
  }
  return latest;
}

/** Status tersimpan satu test case, atau null bila belum dicatat. */
export function savedResultOf(state: AppState, testCaseId: string, projectId: string): RunResult | null {
  const entry = savedResultsOf(state, projectId).find((r) => r.scenarioTestCaseId === testCaseId);
  return entry?.result ?? null;
}

/** Evidence tersimpan satu test case, urut seperti tersimpan. Kosong bila belum ada. */
export function savedEvidenceOf(state: AppState, testCaseId: string, projectId: string): EvidenceItem[] {
  const entry = savedResultsOf(state, projectId).find((r) => r.scenarioTestCaseId === testCaseId);
  return entry ? [...entry.evidence] : [];
}

/** Progres dihitung ulang dari test case project dan hasil yang tersimpan. */
export function projectProgress(state: AppState, projectId: string): ProjectProgress {
  const testCases = scenarioTestCasesForProject(state, projectId);
  const statusById = new Map(savedResultsOf(state, projectId).map((r) => [r.scenarioTestCaseId, r.result]));
  let pass = 0;
  let fail = 0;
  let blocked = 0;
  for (const tc of testCases) {
    const status = statusById.get(tc.id) ?? null;
    if (status === 'Pass') pass += 1;
    else if (status === 'Fail') fail += 1;
    else if (status === 'Blocked') blocked += 1;
  }
  const total = testCases.length;
  return { total, pass, fail, blocked, notRecorded: total - pass - fail - blocked };
}

/**
 * True bila semua test case sudah Pass atau Fail. Hanya dipakai untuk memutuskan apakah
 * dialog konfirmasi "Tandai selesai" muncul. Tidak mengunci tombol.
 */
export function allRecordedPassOrFail(progress: ProjectProgress): boolean {
  return progress.total > 0 && progress.pass + progress.fail === progress.total;
}
