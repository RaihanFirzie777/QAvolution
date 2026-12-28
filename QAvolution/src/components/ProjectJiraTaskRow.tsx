// Phase 12 (task 52.3, Requirement 50.1 sampai 50.3, 50.9): baris Jira Task di Detail Project.
// Tanpa state. Menampilkan key (mono) dan judul Jira Task, atau teks kosong bila project belum punya Jira Task.
// Tombol Tambah (tanpa key) atau Ubah (dengan key), dan tombol buka di Jira hanya bila ada key.
import React from 'react';
import { View } from 'react-native';

import { useI18n } from '../i18n/I18nProvider';
import { Button, Card, Txt } from './ui';

export type ProjectJiraTaskRowProps = {
  taskKey: string | null;
  taskTitle: string | null;
  onEdit: () => void;
  onOpen: (key: string) => void;
};

export default function ProjectJiraTaskRow({ taskKey, taskTitle, onEdit, onOpen }: ProjectJiraTaskRowProps) {
  const { t } = useI18n();
  const key = taskKey !== null && taskKey.trim() !== '' ? taskKey.trim() : null;
  const title = taskTitle?.trim() ?? '';

  return (
    <Card style={{ gap: 8 }}>
      <Txt variant="label">{t('hist.project.jiraTask.label')}</Txt>
      {key !== null ? (
        <View style={{ gap: 2 }}>
          <Txt variant="mono" selectable>
            {key}
          </Txt>
          {title !== '' ? <Txt variant="body">{title}</Txt> : null}
        </View>
      ) : (
        <Txt variant="sub">{t('hist.project.jiraTask.empty')}</Txt>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Button
          variant="secondary"
          size="sm"
          icon={key !== null ? 'create-outline' : 'add'}
          label={t(key !== null ? 'hist.project.jiraTask.edit' : 'hist.project.jiraTask.add')}
          onPress={onEdit}
        />
        {key !== null ? (
          <Button
            variant="secondary"
            size="sm"
            icon="open-outline"
            label={t('hist.project.jiraTask.open')}
            onPress={() => onOpen(key)}
          />
        ) : null}
      </View>
    </Card>
  );
}
