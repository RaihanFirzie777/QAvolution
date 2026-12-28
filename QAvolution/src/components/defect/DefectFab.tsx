// src/components/defect/DefectFab.tsx
// Phase 12 Part 2 (Requirement 54, 57.3 sampai 57.5): FAB Defect Tracker di kanan bawah, pembungkus tipis ActionFab
// dengan item Manual dan Generate. Item nonaktif tanpa izin aksi (canAct salah). Tur mini DEFECT_FAB_TOUR berjalan
// saat FAB pertama kali diketuk. Dirender di dalam Screen DefectTrackerScreen sesudah Content.

import React, { useMemo } from 'react';

import ActionFab, { type ActionFabEntry, type IconName } from '../ActionFab';
import { DEFECT_FAB_SCOPE, DEFECT_FAB_TOUR } from '../../constants/coachSteps';
import { DEFECT_FAB_ITEMS, DEFECT_FAB_TARGET, runDefectFabItem, type DefectFabKey } from '../../utils/defectFab';

export type DefectFabProps = {
  /** Izin membuat tiket (PAT tersimpan dan Cakupan_Aktif ada). Salah: kedua item nonaktif. */
  canAct: boolean;
  /** Membuka Modal_Tiket dengan entry item yang dipilih. */
  onOpen: (entry: DefectFabKey) => void;
};

const ICON_OF: Record<DefectFabKey, IconName> = {
  manual: 'create-outline',
  generate: 'document-text-outline',
};

export default function DefectFab({ canAct, onOpen }: DefectFabProps) {
  const entries = useMemo<readonly ActionFabEntry<DefectFabKey>[]>(
    () => DEFECT_FAB_ITEMS.map((item) => ({ ...item, icon: ICON_OF[item.key], disabled: !canAct })),
    [canAct],
  );
  // ActionFab menutup menu lebih dulu (dan mengabaikan item nonaktif atau pilihan selama tur) sebelum onPick.
  const pickItem = (key: DefectFabKey) => {
    runDefectFabItem(key, canAct, onOpen);
  };

  return (
    <ActionFab
      items={entries}
      fabTargetId={DEFECT_FAB_TARGET}
      fabA11yKey="defect.fab.a11y"
      closeA11yKey="defect.fab.close"
      tourScope={DEFECT_FAB_SCOPE}
      tour={DEFECT_FAB_TOUR}
      onPick={pickItem}
    />
  );
}
