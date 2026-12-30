// src/utils/projectHeader.ts
// Phase 9 Requirement 16: teks header project. Phase 13 Draft Redesign: subtitle editor Draft.
// Fungsi murni. Label mode dan status diterima sudah diterjemahkan oleh pemanggil.
import type { Project } from '../types/scenario';

/**
 * Phase 13 Draft Redesign (Requirement 91.1): subtitle header editor Draft, "<modeLabel> • <N> Test Case". Status
 * tampil sebagai Tag di depannya. Label tidak di-hardcode ke bahasa tertentu; `tcCount` ditulis apa adanya.
 */
export function formatDraftSubtitle(modeLabel: string, tcCount: number): string {
  return `${modeLabel.trim()} • ${tcCount} Test Case`;
}

/** Kunci i18n untuk label mode di baris 2 header. */
export type ProjectModeKey = 'ws.mode.generate' | 'ws.mode.manual' | 'ws.mode.ai';

/**
 * Memilih kunci label mode. Project dari impor file (`source: 'import'`) memakai "Generate File".
 * Project AI tetap memakai "Mode AI". Selain itu (project manual, termasuk data lama tanpa
 * `source`) memakai "Manual Mode".
 */
export function projectModeKey(project: Pick<Project, 'mode' | 'source'>): ProjectModeKey {
  if (project.source === 'import') return 'ws.mode.generate';
  if (project.mode === 'ai') return 'ws.mode.ai';
  return 'ws.mode.manual';
}
