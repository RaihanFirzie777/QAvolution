// src/components/TcDropdown.tsx
// Phase 7 task 5.1: one test case row inside RunCard (Req 4 and 5).
// The closed row shows the label, a read-only result chip, and a chevron. The open
// row adds TcDetail: test case fields, the result, and evidence per device (read-only).
import React from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import type { EvidenceItem, RunResult, ScenarioTestCase } from '../types/scenario';
import { useI18n } from '../i18n/I18nProvider';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';
import type { TcSyncMarker } from '../utils/sharedSyncView';
import EvidenceDeviceRows from './EvidenceDeviceRows';
import JiraTestRow from './JiraTestRow';
import ResultChip from './ResultChip';
import TcSyncTags from './TcSyncTags';
import { Txt } from './ui';
import { detailFields, formatTcLabel } from './tcDropdownModel';

type Props = {
  /** Zero-based position in `run.results`. The label shows index + 1. */
  index: number;
  /** undefined when the test case no longer exists in the store (Req 4.3). */
  testCase: ScenarioTestCase | undefined;
  result: RunResult | null;
  evidence: EvidenceItem[];
  expanded: boolean;
  onToggle: () => void;
  onOpenEvidence: (item: EvidenceItem) => void;
  /** Optional Jira Test key; the row is the first detail row and is hidden when empty. */
  jiraTestKey?: string | null;
  /** Optional sync markers for a shared project ("Bentrok", "Tidak ada di halaman", "Berbeda dari halaman"). */
  syncMarkers?: readonly TcSyncMarker[];
};

const useStyles = makeStyles((c) => ({
  wrap: {
    backgroundColor: c.surface,
    borderColor: c.line,
    borderWidth: 1,
    borderRadius: radius.lg,
    marginBottom: 8,
    overflow: 'hidden',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  detail: {
    borderTopColor: c.line,
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  fieldRow: { marginBottom: 10, gap: 2 },
}));

export default function TcDropdown({
  index,
  testCase,
  result,
  evidence,
  expanded,
  onToggle,
  onOpenEvidence,
  jiraTestKey,
  syncMarkers,
}: Props) {
  const { c } = useTheme();
  const s = useStyles();
  const label = formatTcLabel(index + 1, testCase?.name);

  return (
    <View style={s.wrap}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={({ pressed }) => [s.header, pressed && { backgroundColor: c.surface2 }]}
      >
        <View style={{ flex: 1, flexShrink: 1 }}>
          <Txt variant="rowTitle">{label}</Txt>
          <TcSyncTags markers={syncMarkers} />
        </View>
        <ResultChip result={result} readOnly />
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={c.ink3} />
      </Pressable>
      {expanded ? (
        <TcDetail
          testCase={testCase}
          result={result}
          evidence={evidence}
          onOpenEvidence={onOpenEvidence}
          jiraTestKey={jiraTestKey}
        />
      ) : null}
    </View>
  );
}

type DetailProps = Pick<Props, 'testCase' | 'result' | 'evidence' | 'onOpenEvidence' | 'jiraTestKey'>;

/** Display key for each field label produced by detailFields(). */
const FIELD_KEYS: Record<string, string> = {
  Function: 'cmp.tc.function',
  Scenario: 'cmp.tc.scenario',
  'Data test': 'cmp.tc.data',
  'Test step': 'cmp.tc.steps',
  'Expected result': 'cmp.tc.expected',
};

function TcDetail({ testCase, result, evidence, onOpenEvidence, jiraTestKey }: DetailProps) {
  const { t } = useI18n();
  const s = useStyles();
  const rows = detailFields(testCase);

  return (
    <View style={s.detail}>
      <JiraTestRow jiraTestKey={jiraTestKey} />
      {rows.map((row) => (
        <View key={row.label} style={s.fieldRow}>
          <Txt variant="label">{FIELD_KEYS[row.label] ? t(FIELD_KEYS[row.label]) : row.label}</Txt>
          {row.lines.map((line, lineIndex) => (
            <Txt key={`${row.label}-${lineIndex}`} variant="body">
              {row.label === 'Test step' && row.lines.length > 1 ? `${lineIndex + 1}. ${line}` : line}
            </Txt>
          ))}
        </View>
      ))}

      <View style={s.fieldRow}>
        <Txt variant="label">{t('cmp.tc.result')}</Txt>
        <View style={{ alignSelf: 'flex-start' }}>
          <ResultChip result={result} readOnly />
        </View>
      </View>

      <View style={s.fieldRow}>
        <Txt variant="label">{t('cmp.tc.evidence')}</Txt>
        <EvidenceDeviceRows evidence={evidence} onOpenEvidence={onOpenEvidence} />
      </View>
    </View>
  );
}
