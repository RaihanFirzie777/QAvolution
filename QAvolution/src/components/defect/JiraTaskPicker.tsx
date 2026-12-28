// Phase 12 (task 55.5, Requirement 55): Pilihan_Jira_Task di Modal_Tiket.
// Dropdown Jira Task dari project Produk_Aktif (projectTaskOptions), opsi "<judul project> · <key>". Memilih opsi
// memanggil onPick(key); pemanggil mengisi field Jira Task Link (yang tetap dapat diketik manual). Tidak dirender
// bila tidak ada opsi.
import React from 'react';
import { Field } from '../ui';
import SelectField, { type SelectOption } from './SelectField';
import { useI18n } from '../../i18n/I18nProvider';
import type { ProjectTaskOption } from '../../utils/defectScope';

export type JiraTaskPickerProps = {
  /** Project Produk_Aktif yang punya Jira_Task, urutan akses terakhir. */
  options: readonly ProjectTaskOption[];
  /** Nonaktif saat Jira Task sudah terverifikasi atau modal sibuk. */
  disabled: boolean;
  /** Key Jira Task dari opsi yang dipilih. */
  onPick: (key: string) => void;
};

export default function JiraTaskPicker({ options, disabled, onPick }: JiraTaskPickerProps) {
  const { t } = useI18n();
  if (options.length === 0) return null;

  // Nilai opsi memakai projectId (unik), karena dua project dapat memakai key Jira Task yang sama.
  const items: SelectOption[] = options.map((o) => ({ value: o.projectId, label: `${o.projectTitle} · ${o.taskKey}` }));
  const pick = (projectId: string) => {
    const found = options.find((o) => o.projectId === projectId);
    if (found !== undefined) onPick(found.taskKey);
  };

  return (
    <Field label={t('defect.ticket.taskPick.label')}>
      <SelectField
        label={t('defect.ticket.taskPick.label')}
        placeholder={t('defect.ticket.taskPick.ph')}
        value={null}
        options={items}
        onChange={pick}
        disabled={disabled}
      />
    </Field>
  );
}
