// src/hooks/useCollaboratorRefresh.ts
// Phase 11 Part 2 task 21.1 (Requirement 13.4): menyegarkan cache collaborator satu kali saat Detail project dibuka,
// tanpa polling penuh. Project tertaut sudah disegarkan oleh pembacaan berkala (useSharedSync), jadi hook ini hanya
// berlaku untuk Pembuat yang sudah pernah membagikan project (lihat shouldRefreshCollaboratorsOnOpen).
import { useEffect, useRef } from 'react';

import { useStore } from '../store/StoreProvider';
import type { Session } from '../types/session';
import { shouldRefreshCollaboratorsOnOpen } from '../utils/collaborators';

export function useCollaboratorRefresh(projectId: string | null | undefined, session: Session | null | undefined): void {
  const { state, loading, refreshCollaborators } = useStore();
  const project = projectId ? state.projects.find((p) => p.id === projectId) : undefined;
  const eligible = !loading && !!session && shouldRefreshCollaboratorsOnOpen(project);
  const personalNumber = session?.personalNumber ?? '';

  // Nilai terbaru untuk efek, tanpa memicu pembacaan ulang tiap render.
  const latest = useRef({ refreshCollaborators, session });
  latest.current = { refreshCollaborators, session };

  useEffect(() => {
    const { refreshCollaborators: refresh, session: current } = latest.current;
    if (!eligible || !projectId || !current) return;
    // Satu pembacaan per pembukaan layar; aksi store tidak pernah menolak, catch hanya pengaman.
    void refresh(projectId, current).catch(() => undefined);
  }, [eligible, projectId, personalNumber]);
}
