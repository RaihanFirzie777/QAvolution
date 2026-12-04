// src/components/ProjectTestCaseDropdown.tsx
// Satu test case di detail project Workspace: dropdown tertutup bawaan.
// Isi: Data test, Test step, Expected result, Status Test Case (hasil run terbaru), dan Evidence
// tersimpan per device (read-only, Phase 9 Requirement 36).
import React from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { EvidenceItem, RunResult, ScenarioTestCase } from '../types/scenario';
import { useI18n } from '../i18n/I18nProvider';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';
import EvidenceDeviceRows from './EvidenceDeviceRows';
import ResultChip from './ResultChip';
import { Txt } from './ui';
import { EMPTY_FIELD, detailFields, formatTcLabel } from './tcDropdownModel';

type Props = {
  testCase: ScenarioTestCase;
  /** Hasil terbaru dari run; null bila belum pernah dijalankan. */
  status: RunResult | null;
  /** Evidence tersimpan untuk test case ini. Hanya ditampilkan, tanpa tombol edit atau hapus. */
  evidence: EvidenceItem[];
  /** Opsional. Bila ada, thumbnail bisa diketuk untuk dibuka. */
  onOpenEvidence?: (item: EvidenceItem) => void;
  expanded: boolean;
  onToggle: () => void;
};

const useStyles = makeStyles((c) => ({
  wrap: {
    backgroundColor: c.surface,
    borderColor: c.line,
    borderWidth: 1,
    borderRadius: radius.lg,
    marginTop: 8,
    overflow: 'hidden',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  detail: { borderTopColor: c.line, borderTopWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  fieldRow: { marginBottom: 10, gap: 2 },
}));

const FIELD_KEYS: Record<string, string> = {
  'Data test': 'cmp.tc.data',
  'Test step': 'cmp.tc.steps',
  'Expected result': 'cmp.tc.expected',
};

export default function ProjectTestCaseDropdown({
  testCase,
  status,
  evidence,
  onOpenEvidence,
  expanded,
  onToggle,
}: Props) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const rows = detailFields(testCase).filter((row) => row.label in FIELD_KEYS);
  return (
    <View style={s.wrap}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={({ pressed }) => [s.header, pressed && { backgroundColor: c.surface2 }]}
      >
        <Txt variant="rowTitle" style={{ flex: 1, flexShrink: 1 }}>
          {formatTcLabel(testCase.order, testCase.name)}
        </Txt>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={c.ink3} />
      </Pressable>
      {expanded ? (
        <View style={s.detail}>
          {rows.map((row) => {
            const numbered = row.label === 'Test step' && row.lines[0] !== EMPTY_FIELD;
            return (
              <View key={row.label} style={s.fieldRow}>
                <Txt variant="label">{t(FIELD_KEYS[row.label])}</Txt>
                {row.lines.map((line, i) => (
                  <Txt key={`${row.label}-${i}`} variant="body">
                    {numbered ? `${i + 1}. ${line}` : line}
                  </Txt>
                ))}
              </View>
            );
          })}
          <View style={s.fieldRow}>
            <Txt variant="label">{t('ws.tc.status')}</Txt>
            {status ? (
              <View style={{ alignSelf: 'flex-start' }}>
                <ResultChip result={status} readOnly />
              </View>
            ) : (
              <Txt variant="body">{t('ws.tc.notRun')}</Txt>
            )}
          </View>
          <View style={s.fieldRow}>
            <Txt variant="label">{t('cmp.tc.evidence')}</Txt>
            <EvidenceDeviceRows evidence={evidence} onOpenEvidence={onOpenEvidence} />
          </View>
        </View>
      ) : null}
    </View>
  );
}
