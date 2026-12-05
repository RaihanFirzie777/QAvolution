// Save-to-Draft helper (Phase 9, Req 9.10-9.13, D19).
// createProject always yields status Draft, so "Simpan ke Draft" only saves and exits.

import type { Project } from '../types/scenario';

/**
 * Step to open when continuing a project from the Workspace: 'editor' for Draft,
 * 'run' for Approved (Dalam proses, Phase 9 task 33), null for Completed (no button).
 */
export function draftContinueStep(project: Pick<Project, 'status'>): 'editor' | 'run' | null {
  if (project.status === 'Draft') return 'editor';
  if (project.status === 'Approved') return 'run';
  return null;
}
