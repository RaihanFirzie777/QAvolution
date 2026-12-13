// src/components/JiraTestRow.tsx
// Baris informasi "Jira Test" di detail Test Case (Requirement 103): label dan key issue Test sebagai teks.
// Komponen presentasi, tanpa aksi. Tidak dirender bila key kosong.
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useI18n } from '../i18n/I18nProvider';
import { Txt } from './ui';

type Props = {
  /** Key Test, contoh SQABRIMO26-9379. Null, kosong, atau spasi: baris tidak tampil. */
  jiraTestKey: string | null | undefined;
  /** Opsional. Mengganti jarak bawah baku untuk wadah yang sudah memakai gap. */
  style?: StyleProp<ViewStyle>;
};

const DEFAULT_STYLE: ViewStyle = { marginBottom: 10, gap: 2 };

export default function JiraTestRow({ jiraTestKey, style }: Props) {
  const { t } = useI18n();
  const key = jiraTestKey?.trim() ?? '';
  if (key === '') return null;
  return (
    <View style={[DEFAULT_STYLE, style]}>
      <Txt variant="label">{t('cmp.tc.jiraTest')}</Txt>
      <Txt variant="body">{key}</Txt>
    </View>
  );
}
