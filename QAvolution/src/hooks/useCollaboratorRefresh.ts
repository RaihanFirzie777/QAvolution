// src/hooks/useCollaboratorRefresh.ts
// Phase 11 Part 2 task 21.1 (Requirement 13.4): menyegarkan cache collaborator satu kali saat Detail project dibuka,
// tanpa polling penuh. Project tertaut sudah disegarkan oleh pembacaan berkala (useSharedSync), jadi penyegaran otomatis
// hanya berlaku untuk Pembuat yang sudah pernah membagikan project (lihat shouldRefreshCollaboratorsOnOpen).
// Phase 13 task 117.2 (Requirement 119): hook juga mengembalikan refreshNow() untuk tarik-untuk-segarkan. Pembacaan manual
// boleh untuk project apa pun yang dibagikan (Pembuat dengan kode atau cache collaborator, atau project tertaut), termasuk
// yang belum Completed. Pembacaan bersamaan per project sudah digabung oleh store. Tidak ada timer.
import { useCallback, useEffect, useRef } from 'react';

import { useStore } from '../store/StoreProvider';
import type { CollabRefreshOutcome } from '../store/collabSync';
import type { Session } from '../types/session';
import { shouldRefreshCollaboratorsOnOpen, showCollaborators } from '../utils/collaborators';

export type CollaboratorRefreshApi = {
  /** Membaca daftar collaborator sekarang. null bila tidak berlaku (tanpa sesi, project tidak dibagikan). Tidak menolak. */
  refreshNow: () => Promise<CollabRefreshOutcome | null>;
};

export function useCollaboratorRefresh(
  projectId: string | null | undefined,
  session: Session | null | undefined,
): CollaboratorRefreshApi {
  const { state, loading, refreshCollaborators } = useStore();
  const project = projectId ? state.projects.find((p) => p.id === projectId) : undefined;
  const eligible = !loading && !!session && shouldRefreshCollaboratorsOnOpen(project);
  const manualEligible =
    !loading &&
    !!session &&
    showCollaborators(project) &&
    (project?.scShared === true || project?.shareCode !== undefined || project?.collaborators !== undefined);
  const personalNumber = session?.personalNumber ?? '';

  // Nilai terbaru untuk efek, tanpa memicu pembacaan ulang tiap render.
  const latest = useRef({ refreshCollaborators, session, manualEligible });
  latest.current = { refreshCollaborators, session, manualEligible };

  useEffect(() => {
    const { refreshCollaborators: refresh, session: current } = latest.current;
    if (!eligible || !projectId || !current) return;
    // Satu pembacaan per pembukaan layar; aksi store tidak pernah menolak, catch hanya pengaman.
    void refresh(projectId, current).catch(() => undefined);
  }, [eligible, projectId, personalNumber]);

  const refreshNow = useCallback(async (): Promise<CollabRefreshOutcome | null> => {
    const { refreshCollaborators: refresh, session: current, manualEligible: ok } = latest.current;
    if (!ok || !projectId || !current) return null;
    try {
      return await refresh(projectId, current);
    } catch {
      return null;
    }
  }, [projectId]);

  return { refreshNow };
}
