// src/navigation/scenarioBack.ts
// Phase 9 (Req 44.4, 67.1): tujuan tombol back saat layar run ditutup.
// Fungsi murni: tanpa React dan tanpa react-native, sehingga bisa diuji langsung.
import type { Project } from '../types/scenario';

export type RunBackTarget = 'dashboard' | 'projectDetail';

export type RunBackOrigin = { fromGenerate?: boolean; from?: 'workspace' | 'dashboard' };

/**
 * Run yang dibuka tepat setelah generate berhasil (fromGenerate true) atau dari My scenarios
 * di Dashboard (from 'dashboard') kembali ke Dashboard (Req 67.1, 116.2). Run dari Detail
 * project atau Workspace kembali ke Detail_Project project itu (Req 44.4, 116.3).
 */
export function runBackTarget(origin: RunBackOrigin): RunBackTarget {
  return origin.fromGenerate === true || origin.from === 'dashboard' ? 'dashboard' : 'projectDetail';
}

export type WorkspaceOpenTarget = 'editor' | 'detail';

/**
 * Project yang dipilih dari daftar Workspace (Req 110.1, 110.6). Draft langsung ke editor;
 * Approved dan Completed tetap membuka Detail project.
 */
export function workspaceOpenTarget(project: Pick<Project, 'status'>): WorkspaceOpenTarget {
  return project.status === 'Draft' ? 'editor' : 'detail';
}
