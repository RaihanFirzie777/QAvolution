// src/utils/projectActions.ts
// Phase 13 (Requirement 75) dan Phase 13 Part 2 (Requirement 84): status empat aksi di Sheet_Aksi_Proyek Detail
// Project (Mark as done, Preview SC Page, Share Project & Code, Hapus project). Aksi yang tidak berlaku tetap tampil
// tetapi nonaktif, dengan kunci teks alasan singkat. Baris aktif tidak punya subjudul.
// Murni: tanpa React, tanpa import native, dan tanpa request jaringan.

import type { ProjectStatus } from '../types/scenario';
import type { ShareRole } from './shareProject';

/** `reasonKey` hanya terisi saat aksi nonaktif. */
export type ActionState = { enabled: boolean; reasonKey: string | null };
export type ProjectActionStates = { done: ActionState; preview: ActionState; share: ActionState; delete: ActionState };

const ON: ActionState = { enabled: true, reasonKey: null };
const off = (reasonKey: string): ActionState => ({ enabled: false, reasonKey });

export function projectActionStates(input: {
  status: ProjectStatus;
  testCaseCount: number;
  shareRole: ShareRole;
  hasSession: boolean;
  /** Project sedang dipakai alur testing (ScenarioFlow): Hapus nonaktif. */
  locked: boolean;
}): ProjectActionStates {
  const done = input.status === 'Approved' ? ON : off('pd.actions.done.disabled');
  const preview = input.testCaseCount > 0 ? ON : off('pd.actions.preview.disabled');

  let share: ActionState;
  if (input.shareRole === 'creator' && input.hasSession) share = ON;
  else if (input.shareRole === 'linked') share = off('sc.share.creatorOnly');
  else if (input.shareRole === 'none') share = off('sc.share.disabledHint');
  else share = off('hist.noSession');

  const del = input.locked ? off('pd.actions.delete.locked') : ON;

  return { done, preview, share, delete: del };
}
