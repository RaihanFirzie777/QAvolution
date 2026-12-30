// src/components/scenario/DraftOptionsSheet.tsx
// Phase 13 Draft Redesign (Requirement 91.2 sampai 91.4): Sheet_Opsi_Draft dari ⋮ di header editor Draft. Dua baris:
// Edit Nama & Info Draft dan Delete Draft (merah). Delete nonaktif dengan alasan singkat selama project dipakai alur
// testing. Sheet ditutup dulu, baru aksi dijalankan.

import React from 'react';

import { useI18n } from '../../i18n/I18nProvider';
import FilterSheetFrame from '../FilterSheetFrame';
import SheetActionRow from '../project/SheetActionRow';

export type DraftOptionsSheetProps = {
  visible: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  /** true selama project dipakai alur testing: Delete Draft nonaktif. */
  deleteLocked: boolean;
};

export default function DraftOptionsSheet({ visible, onClose, onEdit, onDelete, deleteLocked }: DraftOptionsSheetProps) {
  const { t } = useI18n();
  // Sheet ditutup lebih dulu agar form layar penuh dan dialog hapus tidak tertumpuk di atas sheet.
  const pick = (fn: () => void) => () => {
    onClose();
    fn();
  };
  return (
    <FilterSheetFrame visible={visible} title={t('sc.draft.options.title')} closeA11y={t('pd.actions.close')} onClose={onClose} hideClose>
      <SheetActionRow icon="pencil" label={t('sc.draft.options.edit')} onPress={pick(onEdit)} />
      <SheetActionRow
        icon="trash-outline"
        tone="danger"
        label={t('sc.draft.options.delete')}
        disabled={deleteLocked}
        reason={deleteLocked ? t('hist.project.locked') : null}
        onPress={pick(onDelete)}
      />
    </FilterSheetFrame>
  );
}
