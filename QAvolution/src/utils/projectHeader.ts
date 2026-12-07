// src/utils/projectHeader.ts
// Phase 9 Requirement 16: teks header detail project (dua baris).
// Fungsi murni. Label mode dan status diterima sudah diterjemahkan oleh pemanggil.
import type { Project } from '../types/scenario';

/**
 * Baris 1: nama project. Baris 2: "<modeLabel> - <statusLabel> - <N> Test Case".
 * Label tidak di-hardcode ke bahasa tertentu. `tcCount` ditulis apa adanya sebagai angka.
 */
export function formatProjectHeaderLines(
  projectTitle: string,
  modeLabel: string,
  statusLabel: string,
  tcCount: number,
): readonly [string, string] {
  const line1 = projectTitle.trim();
  const line2 = `${modeLabel.trim()} - ${statusLabel.trim()} - ${tcCount} Test Case`;
  return [line1, line2];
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
