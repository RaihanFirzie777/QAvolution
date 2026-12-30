// src/components/project/ProjectActionsSheet.tsx
// Phase 13 task 73.1 (Requirement 75) dan Phase 13 Part 2 (Requirement 84): Sheet_Aksi_Proyek dari ⋮ di header
// Detail Project. Empat baris satu baris: Mark as done, Preview SC Page, Share Project & Code, dan Hapus project
// (merah). Aksi yang tidak berlaku tampil nonaktif dengan alasan singkat. Sheet ditutup dulu, baru aksi dijalankan.

import React from 'react';

import { useI18n } from '../../i18n/I18nProvider';
import type { ActionState, ProjectActionStates } from '../../utils/projectActions';
import FilterSheetFrame from '../FilterSheetFrame';
import SheetActionRow from './SheetActionRow';

export type ProjectActionsSheetProps = {
  visible: boolean;
  onClose: () => void;
  states: ProjectActionStates;
  onDone: () => void;
  onPreview: () => void;
  onShare: () => void;
  onDelete: () => void;
};

export default function ProjectActionsSheet({
  visible,
  onClose,
  states,
  onDone,
  onPreview,
  onShare,
  onDelete,
}: ProjectActionsSheetProps) {
  const { t } = useI18n();
  // Sheet ditutup lebih dulu agar Preview (layar penuh), share sheet sistem, dan dialog hapus tidak tertumpuk.
  const pick = (fn: () => void) => () => {
    onClose();
    fn();
  };
  const reason = (state: ActionState) => (state.reasonKey ? t(state.reasonKey) : null);
  return (
    <FilterSheetFrame visible={visible} title={t('pd.actions.title')} closeA11y={t('pd.actions.close')} onClose={onClose} hideClose>
      <SheetActionRow icon="checkmark" label={t('ws.complete.button')} disabled={!states.done.enabled} reason={reason(states.done)} onPress={pick(onDone)} />
      <SheetActionRow icon="document-text-outline" label={t('scp.open')} disabled={!states.preview.enabled} reason={reason(states.preview)} onPress={pick(onPreview)} />
      <SheetActionRow icon="arrow-redo-outline" label={t('pd.actions.share.title')} disabled={!states.share.enabled} reason={reason(states.share)} onPress={pick(onShare)} />
      <SheetActionRow icon="trash-outline" tone="danger" label={t('hist.project.delete')} disabled={!states.delete.enabled} reason={reason(states.delete)} onPress={pick(onDelete)} />
    </FilterSheetFrame>
  );
}
