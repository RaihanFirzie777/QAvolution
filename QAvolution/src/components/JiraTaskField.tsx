// Phase 12 (task 52.1, Requirement 49.1 dan 49.7): field Jira Task bersama untuk + New Project dan
// Generate Project. Komponen tanpa state; nilai, galat, dan pemeriksaan diurus layar pemakai.
import React from 'react';
import { Field, Input } from './ui';
import { useI18n } from '../i18n/I18nProvider';

export type JiraTaskFieldProps = {
  value: string;
  onChangeText: (value: string) => void;
  /** Teks galat yang sudah diterjemahkan; kosong berarti tanpa galat. */
  error?: string;
  editable?: boolean;
};

export function JiraTaskField({ value, onChangeText, error, editable = true }: JiraTaskFieldProps) {
  const { t } = useI18n();
  return (
    <Field label={t('sc.new.jiraTask')} error={error}>
      <Input
        value={value}
        onChangeText={onChangeText}
        placeholder={t('sc.new.jiraTaskPh')}
        autoCapitalize="none"
        autoCorrect={false}
        editable={editable}
        invalid={!!error}
      />
    </Field>
  );
}

export default JiraTaskField;
