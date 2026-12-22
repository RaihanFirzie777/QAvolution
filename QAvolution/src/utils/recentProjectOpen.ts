// src/utils/recentProjectOpen.ts
// Phase 11 Part 3 findings: tujuan saat baris tabel project terbaru di Dashboard diketuk. Fungsi murni.

import type { ProjectStatus } from '../types/scenario';

/** editor = lanjut mengedit Draft, run = lanjut testing project Approved, detail = Detail project (Completed). */
export type RecentOpenTarget = 'editor' | 'run' | 'detail';

/** Draft ke editor, Approved ke run, Completed ke Detail project di tab Workspace. */
export function recentOpenTarget(status: ProjectStatus): RecentOpenTarget {
  if (status === 'Draft') return 'editor';
  if (status === 'Approved') return 'run';
  return 'detail';
}
