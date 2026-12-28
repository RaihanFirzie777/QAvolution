// src/utils/workspacePaging.ts
// Phase 12 (Requirement 46 dan 47): paging tabel Workspace dengan ukuran 5/10/20/50/100.
// Murni: tanpa React, tanpa import native, dan tanpa request jaringan.
// PAGE_SIZES dan DEFAULT_PAGE_SIZE di utils/pagination.ts (tabel tiket Defect) tidak diubah.

import { pageCount } from './pagination';

export const WORKSPACE_PAGE_SIZES = [5, 10, 20, 50, 100] as const;
export type WorkspacePageSize = (typeof WORKSPACE_PAGE_SIZES)[number];
export const DEFAULT_WORKSPACE_PAGE_SIZE: WorkspacePageSize = 5;

/** Ukuran halaman dari nilai pilihan (angka atau teks). Nilai di luar WORKSPACE_PAGE_SIZES menjadi 5. */
export function parseWorkspacePageSize(value: string | number): WorkspacePageSize {
  const n = Number(value);
  return (WORKSPACE_PAGE_SIZES as readonly number[]).includes(n)
    ? (n as WorkspacePageSize)
    : DEFAULT_WORKSPACE_PAGE_SIZE;
}

/**
 * Halaman bilangan bulat di antara 1 dan max(1, pageCount(total, size)).
 * Nilai tidak terbaca (NaN, 0) menjadi 1; halaman yang sudah di dalam rentang tidak berubah.
 */
export function clampPage(page: number, total: number, size: number): number {
  const max = Math.max(1, pageCount(total, size));
  const p = Number.isFinite(page) ? Math.trunc(page) : page > 0 ? max : 1;
  return Math.min(Math.max(1, p || 1), max);
}

/** Baris halaman `page` (di-clamp dulu). Selalu array baru; input tidak diubah. */
export function pageSlice<T>(rows: readonly T[], page: number, size: number): T[] {
  if (!(size > 0)) return [];
  const current = clampPage(page, rows.length, size);
  return rows.slice((current - 1) * size, current * size);
}
