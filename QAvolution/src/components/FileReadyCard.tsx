// Phase 8, Requirement 20.1 (kartu "File siap", R7). Tampil setelah CSV atau link Sheets terbaca
// dan impor lolos pemeriksaan. Isi teks dihitung di fileReadySummary (utils/fileReadyModel.ts).

import React from 'react';
import { View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Txt, toneColors } from './ui';
import { useI18n } from '../i18n/I18nProvider';
import { radius } from '../theme/palette';
import { useTheme } from '../theme/ThemeProvider';
import { fileReadySummary, type FileReadySource } from '../utils/fileReadyModel';
import type { ImportSummary } from '../utils/scenarioImport';

type Props = { source: FileReadySource; summary: ImportSummary };

export default function FileReadyCard({ source, summary }: Props) {
  const { c } = useTheme();
  const { t } = useI18n();
  const ready = fileReadySummary(source, summary);
  const tone = toneColors('ok', c);

  const name = ready.sourceName ?? t('sc.ready.unnamed');
  const sourceLine = ready.isLink && ready.gid ? t('sc.ready.sourceGid', { name, gid: ready.gid }) : name;
  const rowsLine = t('sc.ready.rows', { n: ready.rowCount });
  const statusLine = t('sc.ready.status');

  return (
    <View
      accessible
      accessibilityRole="summary"
      accessibilityLabel={[t('sc.ready.title'), sourceLine, rowsLine, statusLine].join('. ')}
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        padding: 14,
        borderRadius: radius.md,
        borderWidth: 1,
        backgroundColor: tone.bg,
        borderColor: tone.line,
      }}
    >
      <Ionicons name="checkmark-circle" size={22} color={tone.fg} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="rowTitle" color={tone.fg}>
          {t('sc.ready.title')}
        </Txt>
        <Txt variant="small">{sourceLine}</Txt>
        <Txt variant="small">{rowsLine}</Txt>
        <Txt variant="small">{statusLine}</Txt>
      </View>
    </View>
  );
}
