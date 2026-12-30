// src/components/project/JiraTaskSheet.tsx
// Phase 13 Part 2 (Requirement 83.2, 83.5): sheet Jira Task dari chip "Jira" di Detail Project. Chip key di kanan
// judul, judul task, lalu Open in Jira (utama), Edit Jira Task, dan Copy Jira Key. Tanpa key: teks kosong dan Tambah.
// Edit dan Tambah menutup sheet lalu membuka dialog Jira Task (lewat onEdit). Presentasional.

import React from 'react';

import { useI18n } from '../../i18n/I18nProvider';
import FilterSheetFrame from '../FilterSheetFrame';
import { Txt } from '../ui';
import SheetActionRow, { SheetKeyChip } from './SheetActionRow';

export type JiraTaskSheetProps = {
  visible: boolean;
  onClose: () => void;
  taskKey: string | null;
  taskTitle: string | null;
  onOpen: (key: string) => void;
  onEdit: () => void;
  onCopy: (key: string) => void;
};

export default function JiraTaskSheet({ visible, onClose, taskKey, taskTitle, onOpen, onEdit, onCopy }: JiraTaskSheetProps) {
  const { t } = useI18n();
  const key = taskKey !== null && taskKey.trim() !== '' ? taskKey.trim() : null;
  const title = taskTitle?.trim() ?? '';
  const pick = (fn: () => void) => () => {
    onClose();
    fn();
  };
  return (
    <FilterSheetFrame
      visible={visible}
      title={t('pd.jira.sheetTitle')}
      closeA11y={t('pd.actions.close')}
      onClose={onClose}
      hideClose
      headerRight={key !== null ? <SheetKeyChip text={key} /> : null}
    >
      {key !== null ? (
        <>
          {title !== '' ? <Txt variant="sub">{title}</Txt> : null}
          <SheetActionRow icon="open-outline" tone="primary" label={t('pd.jira.openTask')} onPress={pick(() => onOpen(key))} />
          <SheetActionRow icon="pencil" label={t('pd.jira.editTask')} onPress={pick(onEdit)} />
          <SheetActionRow icon="copy-outline" label={t('pd.jira.copyKey')} onPress={() => onCopy(key)} />
        </>
      ) : (
        <>
          <Txt variant="sub">{t('pd.jira.taskEmpty')}</Txt>
          <SheetActionRow icon="add" tone="primary" label={t('pd.jira.addTask')} onPress={pick(onEdit)} />
        </>
      )}
    </FilterSheetFrame>
  );
}
