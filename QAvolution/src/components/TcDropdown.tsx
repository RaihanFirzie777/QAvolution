// src/components/TcDropdown.tsx
// Phase 7 task 5.1: one test case row inside RunCard (Req 4 and 5).
// The closed row shows the label, a read-only result chip, and a chevron. The open
// row adds TcDetail: test case fields, the result, and evidence grouped by type.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { colors } from '../constants/theme';
import { evidenceExists } from '../services/evidenceFiles';
import { groupEvidence } from '../services/overlay/historyEvidence';
import type { EvidenceItem, RunResult, ScenarioTestCase } from '../types/scenario';
import EvidenceThumb from './EvidenceThumb';
import ResultChip from './ResultChip';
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

export default function TcDropdown({
  index,
  testCase,
  result,
  evidence,
  expanded,
  onToggle,
  onOpenEvidence,
}: Props) {
  const label = formatTcLabel(index + 1, testCase?.name);

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={({ pressed }) => [styles.header, { opacity: pressed ? 0.8 : 1 }]}
      >
        <Text style={styles.label} numberOfLines={2}>
          {label}
        </Text>
        <ResultChip result={result} readOnly />
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={colors.muted}
        />
      </Pressable>
      {expanded ? (
        <TcDetail testCase={testCase} result={result} evidence={evidence} onOpenEvidence={onOpenEvidence} />
      ) : null}
    </View>
  );
}

type DetailProps = Pick<Props, 'testCase' | 'result' | 'evidence' | 'onOpenEvidence'>;

function TcDetail({ testCase, result, evidence, onOpenEvidence }: DetailProps) {
  const rows = detailFields(testCase);
  const groups = groupEvidence(evidence);
  const hasEvidence = groups.screenshots.length > 0 || groups.videos.length > 0;

  return (
    <View style={styles.detail}>
      {rows.map((row) => (
        <View key={row.label} style={styles.fieldRow}>
          <Text style={styles.fieldLabel}>{row.label}</Text>
          {row.lines.map((line, lineIndex) => (
            <Text key={`${row.label}-${lineIndex}`} style={styles.fieldValue}>
              {row.label === 'Test step' && row.lines.length > 1 ? `${lineIndex + 1}. ${line}` : line}
            </Text>
          ))}
        </View>
      ))}

      <View style={styles.fieldRow}>
        <Text style={styles.fieldLabel}>Hasil</Text>
        <ResultChip result={result} readOnly />
      </View>

      <View style={styles.fieldRow}>
        <Text style={styles.fieldLabel}>Evidence</Text>
        {hasEvidence ? (
          <>
            {groups.screenshots.length > 0 ? (
              <EvidenceGroup title="Screenshot" items={groups.screenshots} onOpenEvidence={onOpenEvidence} />
            ) : null}
            {groups.videos.length > 0 ? (
              <EvidenceGroup title="Video" items={groups.videos} onOpenEvidence={onOpenEvidence} />
            ) : null}
          </>
        ) : (
          <Text style={styles.empty}>Tidak ada evidence</Text>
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
  return (
    <View style={styles.group}>
      <Text style={styles.groupTitle}>{title}</Text>
      <View style={styles.thumbRow}>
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

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 14,
    marginBottom: 8,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
  },
  label: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '700' },
  detail: {
    borderTopColor: colors.cardBorder,
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  fieldRow: { marginBottom: 10 },
  fieldLabel: { color: colors.muted, fontSize: 12, fontWeight: '700', marginBottom: 2 },
  fieldValue: { color: colors.text, fontSize: 14, lineHeight: 20 },
  empty: { color: colors.muted, fontSize: 13 },
  group: { marginTop: 4 },
  groupTitle: { color: colors.text, fontSize: 12, fontWeight: '700', marginBottom: 6 },
  thumbRow: { flexDirection: 'row', flexWrap: 'wrap' },
});
