// src/utils/workspaceFilterDraft.ts
// Phase 12 Enhancement Filter (Requirement 63): pure Draft_Workspace helpers for the
// Workspace filter sheet (Status and Created date). The name search stays on the screen
// and is never part of the draft. Status options and tones live here so the sheet chips
// and the table Tag share one source. No React and no UI import; inputs are never mutated.

import {
  isDateRangeInvalid,
  type WorkspaceFilter,
  type WorkspaceGroupKey,
  type WorkspaceStatusFilter,
} from '../store/workspaceSummary';

/** The part of the Workspace filter edited in the sheet. */
export type WorkspaceFilterDraft = Pick<WorkspaceFilter, 'status' | 'dateFrom' | 'dateTo'>;

/** Draft_Kosong: what Reset applies (all statuses, no date range). */
export const EMPTY_WORKSPACE_FILTER_DRAFT: WorkspaceFilterDraft = { status: 'all', dateFrom: null, dateTo: null };

/** Order of the status chips in the sheet. */
export const WORKSPACE_STATUS_OPTIONS: readonly WorkspaceStatusFilter[] = ['all', 'done', 'inProgress', 'draft'];

/** Status tone for the sheet chips and the table Tag. Literals so it matches Tone without importing UI components. */
export const WORKSPACE_STATUS_TONE: Record<WorkspaceGroupKey, 'ok' | 'brand' | 'neutral'> = {
  done: 'ok',
  inProgress: 'brand',
  draft: 'neutral',
};

/** Initial sheet draft from the applied filter (always a new object). */
export function draftOf(filter: WorkspaceFilter): WorkspaceFilterDraft {
  return { status: filter.status, dateFrom: filter.dateFrom, dateTo: filter.dateTo };
}

/**
 * New filter with the patch (search text or a draft) merged in. Keys whose value is
 * undefined are ignored. The input filter and patch are not mutated.
 */
export function applyWorkspacePatch(filter: WorkspaceFilter, patch: Partial<WorkspaceFilter>): WorkspaceFilter {
  const next: WorkspaceFilter = { ...filter };
  if (patch.query !== undefined) next.query = patch.query;
  if (patch.status !== undefined) next.status = patch.status;
  if (patch.dateFrom !== undefined) next.dateFrom = patch.dateFrom;
  if (patch.dateTo !== undefined) next.dateTo = patch.dateTo;
  return next;
}

/** Apply is allowed exactly when the draft date range is not reversed (From after To). */
export function canApplyDraft(draft: WorkspaceFilterDraft): boolean {
  return !isDateRangeInvalid(draft.dateFrom, draft.dateTo);
}
