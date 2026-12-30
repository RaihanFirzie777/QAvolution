// src/components/project/JiraTestSetSheet.tsx
// Phase 13 Part 2 (Requirement 83.3): sheet Jira Test Set dari chip "Set" di Detail Project. Chip key di kanan judul,
// deskripsi, lalu Open Test Set in Jira (utama) dan Copy Test Set Key. Test Set belum ada: teks status dan tombol
// "Buat Test Set dan Test" bila state memintanya (loading, nonaktif tanpa session; sheet tetap terbuka).

import React from 'react';

import { useI18n } from '../../i18n/I18nProvider';
import type { JiraTestSetRowState } from '../../store/scenarioJira';
import FilterSheetFrame from '../FilterSheetFrame';
import { Txt } from '../ui';
import SheetActionRow, { SheetKeyChip } from './SheetActionRow';

export type JiraTestSetSheetProps = {
  visible: boolean;
  onClose: () => void;
  projectTitle: string;
  row: JiraTestSetRowState;
  testSetKey: string | null;
  onOpen: (url: string) => void;
  onCopy: (key: string) => void;
  onCreate: () => void;
  creating: boolean;
  createDisabled: boolean;
};

export default function JiraTestSetSheet({
  visible,
  onClose,
  projectTitle,
  row,
  testSetKey,
  onOpen,
  onCopy,
  onCreate,
  creating,
  createDisabled,
}: JiraTestSetSheetProps) {
  const { t } = useI18n();
  const url = row.kind === 'link' ? row.url : null;
  const key = testSetKey !== null && testSetKey.trim() !== '' ? testSetKey.trim() : null;
  return (
    <FilterSheetFrame
      visible={visible}
      title={t('pd.testSet.title')}
      closeA11y={t('pd.actions.close')}
      onClose={onClose}
      hideClose
      headerRight={key !== null ? <SheetKeyChip text={key} /> : null}
    >
      <Txt variant="sub">{t('pd.testSet.desc', { title: projectTitle.trim() })}</Txt>
      {url !== null ? (
        <>
          <SheetActionRow
            icon="open-outline"
            tone="primary"
            label={t('pd.testSet.open')}
            onPress={() => {
              onClose();
              onOpen(url);
            }}
          />
          {key !== null ? (
            <SheetActionRow icon="copy-outline" label={t('pd.testSet.copyKey')} onPress={() => onCopy(key)} />
          ) : null}
        </>
      ) : (
        <Txt variant="body">{t(row.kind === 'notCreated' ? 'sc.run.jiraNotCreated' : 'sc.run.jiraNoEpic')}</Txt>
      )}
      {row.showCreateButton ? (
        <SheetActionRow
          icon="cloud-upload-outline"
          label={t('sc.run.jiraCreate')}
          loading={creating}
          disabled={createDisabled}
          reason={createDisabled ? t('hist.noSession') : null}
          onPress={onCreate}
        />
      ) : null}
    </FilterSheetFrame>
  );
}
