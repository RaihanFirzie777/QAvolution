// Phase 12 Enhancement Filter (task 59.1): hitungan filter Workspace dan tampilan Tombol_Filter (Requirement 59, 60).
// Fungsi murni: tanpa React, tanpa import native, tanpa request jaringan.
import type { WorkspaceFilter } from '../store/workspaceSummary';

/** Bagian Filter_Workspace yang dihitung Lencana. Draft_Workspace juga memenuhi tipe ini. */
export type WorkspaceCountInput = Pick<WorkspaceFilter, 'status' | 'dateFrom' | 'dateTo'>;

/** Status bukan 'all' = 1; dateFrom atau dateTo terisi = 1. Pencarian tidak dihitung. Nilai 0 sampai 2. */
export function workspaceFilterCount(filter: WorkspaceCountInput): number {
  return (filter.status !== 'all' ? 1 : 0) + (filter.dateFrom !== null || filter.dateTo !== null ? 1 : 0);
}

export type FilterButtonView = {
  showBadge: boolean;
  /** String(count) saat showBadge, selain itu ''. */
  badgeText: string;
  a11yKey: 'filter.button' | 'filter.button.a11y';
};

/** Lencana tampil tepat bila count bilangan bulat > 0 (NaN, pecahan, negatif, dan 0 disembunyikan). */
export function filterButtonView(count: number): FilterButtonView {
  const showBadge = Number.isInteger(count) && count > 0;
  return showBadge
    ? { showBadge, badgeText: String(count), a11yKey: 'filter.button.a11y' }
    : { showBadge, badgeText: '', a11yKey: 'filter.button' };
}
