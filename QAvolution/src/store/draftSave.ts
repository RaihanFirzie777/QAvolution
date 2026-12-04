// Save-to-Draft helper (Phase 9, Req 9.10-9.13, D19).
// createProject always yields status Draft, so "Simpan ke Draft" only saves and exits.

import type { Project } from '../types/scenario';

/** Step to open when continuing a project: 'editor' for Draft, null otherwise. */
export function draftContinueStep(project: Pick<Project, 'status'>): 'editor' | null {
  return project.status === 'Draft' ? 'editor' : null;
}
