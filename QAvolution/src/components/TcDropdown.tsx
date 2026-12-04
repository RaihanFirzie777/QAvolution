// src/components/TcDropdown.tsx
// Phase 7 task 5.1: one test case row inside RunCard (Req 4 and 5).
// The closed row shows the label, a read-only result chip, and a chevron. The open
// row adds TcDetail: test case fields, the result, and evidence grouped by type.
import React from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { evidenceExists } from '../services/evidenceFiles';
import { groupEvidence } from '../services/overlay/historyEvidence';
import type { EvidenceItem, RunResult, ScenarioTestCase } from '../types/scenario';
import { useI18n } from '../i18n/I18nProvider';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';
import EvidenceThumb from './EvidenceThumb';
import ResultChip from './ResultChip';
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
  group: { marginTop: 4 },
  thumbRow: { flexDirection: 'row', flexWrap: 'wrap' },
}));

export default function TcDropdown({
  index,
  testCase,
  result,
  evidence,
  expanded,
  onToggle,
  onOpenEvidence,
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
        <Txt variant="rowTitle" style={{ flex: 1 }} numberOfLines={2}>
          {label}
        </Txt>
        <ResultChip result={result} readOnly />
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={c.ink3} />
      </Pressable>
      {expanded ? (
        <TcDetail testCase={testCase} result={result} evidence={evidence} onOpenEvidence={onOpenEvidence} />
      ) : null}
    </View>
  );
}

type DetailProps = Pick<Props, 'testCase' | 'result' | 'evidence' | 'onOpenEvidence'>;

/** Display key for each field label produced by detailFields(). */
const FIELD_KEYS: Record<string, string> = {
  Function: 'cmp.tc.function',
  Scenario: 'cmp.tc.scenario',
  'Data test': 'cmp.tc.data',
  'Test step': 'cmp.tc.steps',
  'Expected result': 'cmp.tc.expected',
};

function TcDetail({ testCase, result, evidence, onOpenEvidence }: DetailProps) {
  const { t } = useI18n();
  const s = useStyles();
  const rows = detailFields(testCase);
  const groups = groupEvidence(evidence);
  const hasEvidence = groups.screenshots.length > 0 || groups.videos.length > 0;

  return (
    <View style={s.detail}>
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
        {hasEvidence ? (
          <>
            {groups.screenshots.length > 0 ? (
              <EvidenceGroup title={t('cmp.tc.screenshot')} items={groups.screenshots} onOpenEvidence={onOpenEvidence} />
            ) : null}
            {groups.videos.length > 0 ? (
              <EvidenceGroup title={t('cmp.tc.video')} items={groups.videos} onOpenEvidence={onOpenEvidence} />
            ) : null}
          </>
        ) : (
          <Txt variant="small">{t('cmp.tc.noEvidence')}</Txt>
        )}
      </View>
    </View>
  );
}

type GroupProps = {
  title: string;
  items: EvidenceItem[];
  onOpenEvidence: (item: EvidenceItem) => void;
};

function EvidenceGroup({ title, items, onOpenEvidence }: GroupProps) {
  const s = useStyles();
  return (
    <View style={s.group}>
      <Txt variant="small" style={{ marginBottom: 6 }}>
        {title}
      </Txt>
      <View style={s.thumbRow}>
        {items.map((item) => (
          <EvidenceThumb
            key={item.id}
            item={item}
            exists={evidenceExists}
            onPress={() => onOpenEvidence(item)}
          />
        ))}
      </View>
    </View>
  );
}
