// src/store/workspaceSummary.ts
// Phase 9: pure summary of the projects of one product for the Workspace screen.
// No React and no native import. The input state is never mutated.

import type { AppState } from '../types/workspace';
import type { ProjectStatus } from '../types/scenario';
import { projectsNewestFirst } from './deletion';
import { scenarioTestCasesForProject } from './scenario';

export interface WorkspaceRow {
  id: string;
  title: string;
  tcCount: number;
}

export interface WorkspaceSummary {
  total: number;
  rows: WorkspaceRow[];
}

/**
 * Projects of `productId`, newest first (same order as projectsNewestFirst),
 * with their test case counts. A null or empty productId gives total 0 and no rows.
 */
export function workspaceSummary(state: AppState, productId: string | null): WorkspaceSummary {
  if (!productId) return { total: 0, rows: [] };
  const rows: WorkspaceRow[] = projectsNewestFirst(state)
    .filter((project) => project.productId === productId)
    .map((project) => ({
      id: project.id,
      title: project.title,
      tcCount: scenarioTestCasesForProject(state, project.id).length,
    }));
  return { total: rows.length, rows };
}

export type WorkspaceGroupKey = 'done' | 'inProgress' | 'draft';

export interface WorkspaceGroup {
  key: WorkspaceGroupKey;
  count: number;
  rows: WorkspaceRow[];
}

/** Completed -> done, Approved -> inProgress, Draft -> draft (A11). */
export function statusGroup(status: ProjectStatus): WorkspaceGroupKey {
  if (status === 'Completed') return 'done';
  if (status === 'Approved') return 'inProgress';
  return 'draft';
}

/**
 * Always three groups in order done, inProgress, draft. Rows come from
 * workspaceSummary (same filter and newest-first order). A null or empty
 * productId gives three empty groups.
 */
export function workspaceGroups(state: AppState, productId: string | null): WorkspaceGroup[] {
  const groups: WorkspaceGroup[] = [
    { key: 'done', count: 0, rows: [] },
    { key: 'inProgress', count: 0, rows: [] },
    { key: 'draft', count: 0, rows: [] },
  ];
  const statusById = new Map(state.projects.map((p) => [p.id, p.status]));
  for (const row of workspaceSummary(state, productId).rows) {
    const key = statusGroup(statusById.get(row.id) ?? 'Draft');
    const group = groups.find((g) => g.key === key)!;
    group.rows.push(row);
    group.count = group.rows.length;
  }
  return groups;
}
