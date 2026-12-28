// src/components/WorkspaceFab.tsx
// Phase 11 Part 4 (Requirement 25.1 sampai 25.3): tombol melayang (FAB) di kanan bawah tab Workspace dengan Menu_FAB
// inline (bukan Modal) berisi Doc Trasher, SQA Generate, dan Export PDF (Phase 12). Dirender di dalam View root
// WorkspaceScreen. Requirement 29.2: tur mini Menu_FAB (WORKSPACE_FAB_TOUR) saat FAB pertama kali diketuk.
// Phase 12 Part 2 (Requirement 54): pembungkus tipis ActionFab. Menu inline, back sistem, z-index, dan pemicu tur
// mini ada di components/ActionFab.tsx; berkas ini hanya menyusun item, ikon, kunci i18n, dan handler Workspace.

import React from 'react';

import ActionFab, { type ActionFabEntry, type IconName } from './ActionFab';
import { WORKSPACE_FAB_SCOPE, WORKSPACE_FAB_TOUR } from '../constants/coachSteps';
import {
  WORKSPACE_FAB_ITEMS,
  WORKSPACE_FAB_TARGET,
  runWorkspaceFabItem,
  type WorkspaceFabKey,
} from '../utils/workspaceFab';

export type WorkspaceFabProps = {
  /** Item "Doc Trasher": membuka sub-layar Doc Trasher di Workspace. */
  onTrasher: () => void;
  /** Item "SQA Generate": membuka sub-layar SQA Generate di Workspace. */
  onSqa: () => void;
  /** Item "Export PDF": membuka sub-layar Export PDF di Workspace (Phase 12, Requirement 34.2). */
  onExport: () => void;
};

const ICON_OF: Record<WorkspaceFabKey, IconName> = {
  trasher: 'trash-outline',
  sqa: 'git-network-outline',
  export: 'document-text-outline',
};

const ENTRIES: readonly ActionFabEntry<WorkspaceFabKey>[] = WORKSPACE_FAB_ITEMS.map((item) => ({
  ...item,
  icon: ICON_OF[item.key],
}));

export default function WorkspaceFab({ onTrasher, onSqa, onExport }: WorkspaceFabProps) {
  // ActionFab menutup menu lebih dulu (dan mengabaikan pilihan selama tur coachmark berjalan) sebelum onPick.
  const pickItem = (key: WorkspaceFabKey) => runWorkspaceFabItem(key, { onTrasher, onSqa, onExport });

  return (
    <ActionFab
      items={ENTRIES}
      fabTargetId={WORKSPACE_FAB_TARGET}
      fabA11yKey="ws.fab.a11y"
      closeA11yKey="ws.fab.close"
      tourScope={WORKSPACE_FAB_SCOPE}
      tour={WORKSPACE_FAB_TOUR}
      onPick={pickItem}
    />
  );
}
