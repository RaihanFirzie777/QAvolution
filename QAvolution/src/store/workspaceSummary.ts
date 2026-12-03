// src/store/workspaceSummary.ts
// Phase 9: pure summary of the projects of one product for the Workspace screen.
// No React and no native import. The input state is never mutated.

import type { AppState } from '../types/workspace';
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
