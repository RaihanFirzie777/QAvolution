// Phase 12 Enhancement 2 (task 64.1): State_UI_Sesi (Requirement 66).
// Filter dan pencarian Defect Tracker serta filter, pencarian, halaman, dan ukuran halaman Workspace yang
// bertahan saat pindah tab. State hanya hidup di memori (navigation/SessionUiState.tsx) selama sesi: hilang
// saat logout atau aplikasi dimatikan, dan tidak pernah disimpan ke AsyncStorage atau SecureStore.
// Fungsi murni: tanpa React, tanpa import native, tanpa request jaringan. Tidak ada mutasi, jadi
// INITIAL_SESSION_UI aman dipakai ulang.

import { EMPTY_WORKSPACE_FILTER, type WorkspaceFilter } from '../store/workspaceSummary';
import type { Project } from '../types/scenario';
import { defaultFilters, type DefectFilters } from './defectFilters';
import { projectTaskKey } from './defectScope';
import { DEFAULT_WORKSPACE_PAGE_SIZE, type WorkspacePageSize } from './workspacePaging';

export type SessionUiState = {
  /** Produk_Aktif saat Sanitasi_Produk terakhir; null sebelum sanitasi pertama. */
  productId: string | null;
  defectFilters: DefectFilters;
  defectSearch: string;
  workspaceFilter: WorkspaceFilter;
  workspacePage: number;
  workspacePageSize: WorkspacePageSize;
};

export const INITIAL_SESSION_UI: SessionUiState = {
  productId: null,
  defectFilters: defaultFilters(),
  defectSearch: '',
  workspaceFilter: EMPTY_WORKSPACE_FILTER,
  workspacePage: 1,
  workspacePageSize: DEFAULT_WORKSPACE_PAGE_SIZE,
};

/** Objek sama bila Object.is(state[key], value); selain itu salinan dengan satu field diganti. */
export function patchSessionUi<K extends keyof SessionUiState>(
  state: SessionUiState,
  key: K,
  value: SessionUiState[K],
): SessionUiState {
  if (Object.is(state[key], value)) return state;
  return { ...state, [key]: value };
}

/**
 * Sanitasi_Produk (Requirement 66.13 sampai 66.18):
 * - defectFilters.projectId diisi tetapi project tidak ada di productId atau tanpa Jira_Task_Valid: projectId null.
 * - productId berbeda dari state.productId: workspacePage 1 dan productId diganti.
 * - Field lain tidak disentuh. Tidak ada perubahan: objek masukan dikembalikan. Idempoten.
 */
export function sanitizeForProduct(
  state: SessionUiState,
  projects: readonly Project[],
  productId: string | null,
): SessionUiState {
  const projectId = state.defectFilters.projectId;
  const dropProject =
    projectId !== null &&
    !(
      productId !== null &&
      projects.some((p) => p.id === projectId && p.productId === productId && projectTaskKey(p) !== null)
    );
  const productChanged = productId !== state.productId;
  if (!dropProject && !productChanged) return state;
  return {
    ...state,
    ...(dropProject ? { defectFilters: { ...state.defectFilters, projectId: null } } : {}),
    ...(productChanged ? { productId, workspacePage: 1 } : {}),
  };
}
