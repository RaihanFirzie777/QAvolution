// src/store/deletion.ts
// Phase 7: pure helpers for deleting Scenario_Project data.
//
// No React and no native import. Every function returns new values and never
// mutates its inputs.

import { isEvidencePath } from '../services/evidenceStorage';
import type { Project, ProjectRun, RunTestCaseResult } from '../types/scenario';
import type { AppState } from '../types/workspace';
import type { Validated } from './mutations';
import { SCENARIO_MESSAGES } from './scenario';

export type Out<T> = { state: AppState; result: Validated<T> };

/** Runs of one project, in the order they appear in state. */
export function runsOfProject(state: AppState, projectId: string): ProjectRun[] {
  return state.projectRuns.filter((run) => run.projectId === projectId);
}

/**
 * Evidence uris of the given runs that lie inside `<documentDirectory>/evidence/`
 * (checked by isEvidencePath). Duplicates are removed; the first occurrence keeps its place.
 */
export function evidenceUrisOfRuns(runs: ProjectRun[], documentDirectory: string | null): string[] {
  return evidenceUrisOfResults(
    runs.map((run) => run.results),
    documentDirectory,
  );
}

/** Sama seperti evidenceUrisOfRuns, untuk daftar hasil TC (run atau draft). */
export function evidenceUrisOfResults(
  lists: RunTestCaseResult[][],
  documentDirectory: string | null,
): string[] {
  const seen = new Set<string>();
  const uris: string[] = [];
  for (const results of lists) {
    for (const result of results) {
      for (const item of result.evidence) {
        if (!isEvidencePath(item.uri, documentDirectory)) continue;
        if (seen.has(item.uri)) continue;
        seen.add(item.uri);
        uris.push(item.uri);
      }
    }
  }
  return uris;
}

function timeOf(iso: string): number {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? Number.NEGATIVE_INFINITY : t;
}

/** Projects by createdAt, newest first. Ties are ordered by id, descending. */
export function projectsNewestFirst(state: AppState): Project[] {
  return [...state.projects].sort((a, b) => {
    const ta = timeOf(a.createdAt);
    const tb = timeOf(b.createdAt);
    if (ta !== tb) return ta > tb ? -1 : 1;
    if (a.id === b.id) return 0;
    return a.id > b.id ? -1 : 1;
  });
}

/**
 * Removes a Scenario_Project with its test cases and its runs (Req 13.3, 13.4, 16.1).
 * Returns the evidence uris of the removed runs so the caller can delete those files
 * after the state is saved. Other projects, test cases, runs and Activity are untouched.
 * An unknown project returns the input state with result.ok false.
 */
export function deleteScenarioProject(
  state: AppState,
  projectId: string,
  documentDirectory: string | null = null,
): Out<{ evidenceUris: string[] }> {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) {
    return { state, result: { ok: false, errors: { projectId: SCENARIO_MESSAGES.projectNotFound } } };
  }
  // Evidence dari run dan dari draft hasil (belum dikirim sebagai run) sama-sama dihapus.
  const evidenceUris = evidenceUrisOfResults(
    [...runsOfProject(state, projectId).map((run) => run.results), project.draftResults ?? []],
    documentDirectory,
  );
  const next: AppState = {
    ...state,
    projects: state.projects.filter((p) => p.id !== projectId),
    scenarioTestCases: state.scenarioTestCases.filter((t) => t.projectId !== projectId),
    projectRuns: state.projectRuns.filter((run) => run.projectId !== projectId),
  };
  return { state: next, result: { ok: true, value: { evidenceUris } } };
}

/** Step alur scenario. Sama dengan ScenarioStep di screens/scenario/ScenarioFlow.tsx. */
export type DeleteLockStep = 'new' | 'import' | 'shareImport' | 'restoreImport' | 'editor' | 'review' | 'run';

/**
 * Bentuk minimal ScenarioFlowState di screens/scenario/ScenarioFlow.tsx. Didefinisikan
 * di sini agar store tidak mengimpor layar.
 */
export type DeleteLockFlow = { step: DeleteLockStep; projectId: string | null };

/** Step alur yang mengunci hapus scenario (Req 15.1, 15.3; Keputusan Desain D10). */
export const DELETE_LOCK_STEPS: readonly DeleteLockStep[] = ['run'];

/** Test case hanya bisa dihapus bila project-nya masih Draft (Req 14.1, 14.8). */
export function canDeleteTestCase(project: Pick<Project, 'status'>): boolean {
  return project.status === 'Draft';
}

/** True bila alur terbuka pada project tersebut dan step-nya termasuk DELETE_LOCK_STEPS (Req 15.1, 15.3). */
export function isDeleteLocked(flow: DeleteLockFlow, projectId: string): boolean {
  return flow.projectId === projectId && DELETE_LOCK_STEPS.includes(flow.step);
}
