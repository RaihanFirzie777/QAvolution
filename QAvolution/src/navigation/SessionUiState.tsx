// src/navigation/SessionUiState.tsx
// Phase 12 Enhancement 2 (task 64.4): State_UI_Sesi (Requirement 66).
// Menyimpan filter dan pencarian Defect Tracker serta filter, halaman, dan ukuran halaman Workspace selama sesi,
// jadi nilainya bertahan saat pindah tab. State hanya hidup di memori provider ini: hilang saat logout (Main Menu
// dilepas) atau aplikasi dimatikan, dan tidak pernah ditulis ke penyimpanan persisten.
// Sanitasi_Produk (utils/sessionUiState) berjalan setiap project atau Produk_Aktif berubah, setelah store selesai memuat.

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

import { useStore } from '../store/StoreProvider';
import type { WorkspaceFilter } from '../store/workspaceSummary';
import type { DefectFilters } from '../utils/defectFilters';
import {
  INITIAL_SESSION_UI,
  patchSessionUi,
  sanitizeForProduct,
  type SessionUiState,
} from '../utils/sessionUiState';
import type { WorkspacePageSize } from '../utils/workspacePaging';

export type SessionUiValue = {
  defectFilters: DefectFilters;
  setDefectFilters: (next: DefectFilters) => void;
  defectSearch: string;
  setDefectSearch: (next: string) => void;
  workspaceFilter: WorkspaceFilter;
  setWorkspaceFilter: (next: WorkspaceFilter | ((f: WorkspaceFilter) => WorkspaceFilter)) => void;
  workspacePage: number;
  setWorkspacePage: (next: number) => void;
  workspacePageSize: WorkspacePageSize;
  setWorkspacePageSize: (next: WorkspacePageSize) => void;
};

const SessionUiContext = createContext<SessionUiValue | null>(null);

export function SessionUiProvider({ children }: { children: React.ReactNode }) {
  const { state, loading } = useStore();
  const [ui, setUi] = useState<SessionUiState>(INITIAL_SESSION_UI);
  // Sanitasi_Produk (Requirement 66.12): dilewati selama store memuat.
  useEffect(() => {
    if (loading) return;
    setUi((s) => sanitizeForProduct(s, state.projects, state.activeProductId));
  }, [loading, state.projects, state.activeProductId]);
  // Setter stabil: patchSessionUi mengembalikan objek yang sama bila nilainya tidak berubah, jadi tidak ada render ulang.
  const setters = useMemo(
    () => ({
      setDefectFilters: (next: DefectFilters) => setUi((s) => patchSessionUi(s, 'defectFilters', next)),
      setDefectSearch: (next: string) => setUi((s) => patchSessionUi(s, 'defectSearch', next)),
      setWorkspaceFilter: (next: WorkspaceFilter | ((f: WorkspaceFilter) => WorkspaceFilter)) =>
        setUi((s) =>
          patchSessionUi(s, 'workspaceFilter', typeof next === 'function' ? next(s.workspaceFilter) : next),
        ),
      setWorkspacePage: (next: number) => setUi((s) => patchSessionUi(s, 'workspacePage', next)),
      setWorkspacePageSize: (next: WorkspacePageSize) => setUi((s) => patchSessionUi(s, 'workspacePageSize', next)),
    }),
    [],
  );
  const value = useMemo<SessionUiValue>(
    () => ({
      defectFilters: ui.defectFilters,
      defectSearch: ui.defectSearch,
      workspaceFilter: ui.workspaceFilter,
      workspacePage: ui.workspacePage,
      workspacePageSize: ui.workspacePageSize,
      ...setters,
    }),
    [ui, setters],
  );
  return <SessionUiContext.Provider value={value}>{children}</SessionUiContext.Provider>;
}

/** Melempar Error bila dipakai di luar SessionUiProvider (kesalahan pengembang). */
export function useSessionUiState(): SessionUiValue {
  const value = useContext(SessionUiContext);
  if (value === null) throw new Error('useSessionUiState harus dipakai di dalam SessionUiProvider');
  return value;
}
