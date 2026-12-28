// src/store/workspaceSummary.ts
// Phase 9: pure summary of the projects of one product for the Workspace screen.
// Phase 10 (Requirement 49): rows carry status and createdAt, plus the pure table filter.
// No React and no native import. The input state is never mutated.

import type { AppState } from '../types/workspace';
import type { ProjectStatus } from '../types/scenario';
import { toIsoDate } from '../utils/calendarGrid';
import { compareProjectsByActivity, scenarioTestCasesForProject } from './scenario';

export type WorkspaceGroupKey = 'done' | 'inProgress' | 'draft';

/** Completed -> done, Approved -> inProgress, Draft -> draft (A11). */
export function statusGroup(status: ProjectStatus): WorkspaceGroupKey {
  if (status === 'Completed') return 'done';
  if (status === 'Approved') return 'inProgress';
  return 'draft';
}

export interface WorkspaceRow {
  id: string;
  title: string;
  tcCount: number;
  /** Status key (done, inProgress, draft) of the project. */
  status: WorkspaceGroupKey;
  /** ISO timestamp of project creation. */
  createdAt: string;
}

export interface WorkspaceSummary {
  total: number;
  rows: WorkspaceRow[];
}

/**
 * Projects of `productId`, most recently used first (compareProjectsByActivity,
 * Phase 12 Requirement 45), with their test case counts. The filter makes a copy,
 * so the state array is never sorted in place. A null or empty productId gives
 * total 0 and no rows.
 */
export function workspaceSummary(state: AppState, productId: string | null): WorkspaceSummary {
  if (!productId) return { total: 0, rows: [] };
  const rows: WorkspaceRow[] = state.projects
    .filter((project) => project.productId === productId)
    .sort(compareProjectsByActivity)
    .map((project) => ({
      id: project.id,
      title: project.title,
      tcCount: scenarioTestCasesForProject(state, project.id).length,
      status: statusGroup(project.status),
      createdAt: project.createdAt,
    }));
  return { total: rows.length, rows };
}

export interface WorkspaceGroup {
  key: WorkspaceGroupKey;
  count: number;
  rows: WorkspaceRow[];
}

/**
 * Always three groups in order done, inProgress, draft. Rows come from
 * workspaceSummary (same filter and last-activity order). A null or empty
 * productId gives three empty groups.
 */
export function workspaceGroups(state: AppState, productId: string | null): WorkspaceGroup[] {
  const groups: WorkspaceGroup[] = [
    { key: 'done', count: 0, rows: [] },
    { key: 'inProgress', count: 0, rows: [] },
    { key: 'draft', count: 0, rows: [] },
  ];
  for (const row of workspaceSummary(state, productId).rows) {
    const group = groups.find((g) => g.key === row.status)!;
    group.rows.push(row);
    group.count = group.rows.length;
  }
  return groups;
}

/* ---------------- Table filter (Requirement 49) ---------------- */

export type WorkspaceStatusFilter = 'all' | WorkspaceGroupKey;

export interface WorkspaceFilter {
  /** Project name search; case-insensitive, edge spaces ignored. Empty: no name filter. */
  query: string;
  status: WorkspaceStatusFilter;
  /** Inclusive local date (YYYY-MM-DD) or null. */
  dateFrom: string | null;
  dateTo: string | null;
}

export const EMPTY_WORKSPACE_FILTER: WorkspaceFilter = { query: '', status: 'all', dateFrom: null, dateTo: null };

/** Local (device) calendar date YYYY-MM-DD of an ISO timestamp; null when unreadable (A43). */
export function localDateKey(createdAt: string): string | null {
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return null;
  return toIsoDate(d);
}

/** Local date of an ISO timestamp as dd/mm/yyyy; "-" when unreadable. */
export function formatCreatedDate(createdAt: string): string {
  const key = localDateKey(createdAt);
  if (key === null) return '-';
  return `${key.slice(8, 10)}/${key.slice(5, 7)}/${key.slice(0, 4)}`;
}

/** True when both dates are set and From is after To (the date filter is then not applied). */
export function isDateRangeInvalid(dateFrom: string | null, dateTo: string | null): boolean {
  return dateFrom !== null && dateTo !== null && dateFrom > dateTo;
}

/**
 * Rows matching ALL of: name contains `query` (case-insensitive, trimmed), status equals
 * `status` (unless 'all'), and local created date within [dateFrom, dateTo] (inclusive;
 * an open side is ignored). When dateFrom > dateTo the date filter is skipped.
 * Order is kept, the input is not mutated, and a new array is always returned.
 */
export function filterWorkspaceRows(rows: readonly WorkspaceRow[], filter: WorkspaceFilter): WorkspaceRow[] {
  const query = filter.query.trim().toLowerCase();
  const useDate = (filter.dateFrom !== null || filter.dateTo !== null) && !isDateRangeInvalid(filter.dateFrom, filter.dateTo);
  return rows.filter((row) => {
    if (query !== '' && !row.title.toLowerCase().includes(query)) return false;
    if (filter.status !== 'all' && row.status !== filter.status) return false;
    if (useDate) {
      const key = localDateKey(row.createdAt);
      if (key === null) return false;
      if (filter.dateFrom !== null && key < filter.dateFrom) return false;
      if (filter.dateTo !== null && key > filter.dateTo) return false;
    }
    return true;
  });
}
