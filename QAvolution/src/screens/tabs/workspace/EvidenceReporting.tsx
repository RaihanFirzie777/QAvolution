// src/screens/tabs/workspace/EvidenceReporting.tsx
// Workspace module 3: Evidence & Reporting (Req 8).
//
// - Summary_Report with Pass / Fail / Blocked counts of the product (Req 8.5).
// - Evidence per Test_Case with status, note and Indonesian timestamp (Req 8.1).
// - Record form with a status choice and a note; submitting calls the store's
//   recordEvidence, which validates and persists (Req 8.2, 8.3, 8.4).
// - Empty state when the product has no Test_Cases (Req 8.8).

import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { colors } from '../../../theme';
import { useStore } from '../../../store/StoreProvider';
import { evidenceForTestCase, summaryReport, testCasesForProduct } from '../../../store/selectors';
import type { Evidence, EvidenceStatus, TestCase } from '../../../store/types';

export type EvidenceReportingProps = {
  /** The Active_Product whose Test_Cases and Evidence are shown. */
  productId: string;
};

export const EMPTY_TEST_CASES_MESSAGE = 'Buat test case terlebih dahulu di Test Case Studio';
export const STATUS_REQUIRED_MESSAGE = 'Pilih status hasil';

const STATUSES: readonly EvidenceStatus[] = ['Pass', 'Fail', 'Blocked'];

type StatusStyle = {
  color: string;
  bg: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
};

/** Distinct colors per result status. */
const STATUS_STYLE: Record<EvidenceStatus, StatusStyle> = {
  Pass: { color: '#34D399', bg: 'rgba(52,211,153,0.18)', icon: 'checkmark-circle' },
  Fail: { color: colors.danger, bg: 'rgba(255,107,107,0.18)', icon: 'close-circle' },
  Blocked: { color: '#FBBF24', bg: 'rgba(251,191,36,0.18)', icon: 'remove-circle' },
};

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function StatusBadge({ status }: { status: EvidenceStatus }) {
  const s = STATUS_STYLE[status];
  return (
    <View style={[styles.badge, { backgroundColor: s.bg, borderColor: s.color }]}>
      <Ionicons name={s.icon} size={14} color={s.color} />
      <Text style={[styles.badgeText, { color: s.color }]}>{status}</Text>
    </View>
  );
}

type RecordFormProps = {
  testCaseId: string;
  onDone: () => void;
};

function RecordForm({ testCaseId, onDone }: RecordFormProps) {
  const { recordEvidence } = useStore();
  const [status, setStatus] = useState<EvidenceStatus | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const result = recordEvidence(testCaseId, { status, note });
    if (result.ok) {
      setStatus(null);
      setNote('');
      setError(null);
      onDone();
      return;
    }
    // Keep the form open and show the first validation message (Req 8.3).
    const messages = Object.values(result.errors);
    setError(result.errors.status ?? messages[0] ?? STATUS_REQUIRED_MESSAGE);
  };

  return (
    <View style={styles.form}>
      <Text style={styles.formLabel}>Status hasil</Text>
      <View style={styles.chipRow}>
        {STATUSES.map((s) => {
          const selected = status === s;
          const st = STATUS_STYLE[s];
          return (
            <Pressable
              key={s}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => {
                setStatus(s);
                setError(null);
              }}
              style={[
                styles.chip,
                { borderColor: selected ? st.color : colors.cardBorder },
                selected && { backgroundColor: st.bg },
              ]}
            >
              <Ionicons name={st.icon} size={16} color={selected ? st.color : colors.muted} />
              <Text style={[styles.chipText, { color: selected ? st.color : colors.muted }]}>{s}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.formLabel}>Catatan</Text>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder="Tulis catatan hasil pengujian"
        placeholderTextColor={colors.muted}
        style={styles.input}
        multiline
      />

      {error !== null && (
        <View style={styles.errorRow}>
          <Ionicons name="alert-circle" size={16} color={colors.danger} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      <View style={styles.formActions}>
        <Pressable onPress={onDone} style={[styles.button, styles.buttonGhost]}>
          <Text style={styles.buttonGhostText}>Batal</Text>
        </Pressable>
        <Pressable onPress={submit} style={[styles.button, styles.buttonPrimary]}>
          <Ionicons name="save-outline" size={16} color={colors.bg1} />
          <Text style={styles.buttonPrimaryText}>Simpan</Text>
        </Pressable>
      </View>
    </View>
  );
}

type TestCaseCardProps = {
  testCase: TestCase;
  evidence: Evidence[];
  formOpen: boolean;
  onOpenForm: () => void;
  onCloseForm: () => void;
};

function TestCaseCard({ testCase, evidence, formOpen, onOpenForm, onCloseForm }: TestCaseCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.flex1}>
          <Text style={styles.tcId}>{testCase.id}</Text>
          <Text style={styles.tcTitle}>{testCase.title}</Text>
        </View>
        {!formOpen && (
          <Pressable onPress={onOpenForm} style={styles.recordButton}>
            <Ionicons name="add-circle-outline" size={16} color={colors.accent2} />
            <Text style={styles.recordButtonText}>Catat hasil</Text>
          </Pressable>
        )}
      </View>

      {evidence.length === 0 ? (
        <Text style={styles.mutedText}>Belum ada evidence</Text>
      ) : (
        evidence.map((e) => (
          <View key={e.id} style={styles.evidenceRow}>
            <View style={styles.evidenceTop}>
              <StatusBadge status={e.status} />
              <Text style={styles.timestamp}>{formatTimestamp(e.createdAt)}</Text>
            </View>
            <Text style={e.note.trim().length > 0 ? styles.note : styles.mutedText}>
              {e.note.trim().length > 0 ? e.note : 'Tanpa catatan'}
            </Text>
          </View>
        ))
      )}

      {formOpen && <RecordForm testCaseId={testCase.id} onDone={onCloseForm} />}
    </View>
  );
}

export default function EvidenceReporting({ productId }: EvidenceReportingProps) {
  const { state } = useStore();
  const [formFor, setFormFor] = useState<string | null>(null);

  const counts = useMemo(() => summaryReport(state, productId), [state, productId]);
  const testCases = useMemo(() => testCasesForProduct(state, productId), [state, productId]);
  const total = counts.Pass + counts.Fail + counts.Blocked;

  return (
    <ScrollView
      style={styles.flex1}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      nestedScrollEnabled
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.card}>
        <View style={styles.summaryHeader}>
          <Ionicons name="bar-chart" size={18} color={colors.accent2} />
          <Text style={styles.sectionTitle}>Ringkasan Laporan</Text>
          <Text style={styles.totalText}>Total {total}</Text>
        </View>
        <View style={styles.summaryRow}>
          {STATUSES.map((s) => {
            const st = STATUS_STYLE[s];
            return (
              <View key={s} style={[styles.summaryTile, { backgroundColor: st.bg, borderColor: st.color }]}>
                <Ionicons name={st.icon} size={20} color={st.color} />
                <Text style={[styles.summaryCount, { color: st.color }]}>{counts[s]}</Text>
                <Text style={styles.summaryLabel}>{s}</Text>
              </View>
            );
          })}
        </View>
      </View>

      {testCases.length === 0 ? (
        <View style={[styles.card, styles.emptyCard]}>
          <Ionicons name="document-text-outline" size={32} color={colors.accent2} />
          <Text style={styles.emptyText}>{EMPTY_TEST_CASES_MESSAGE}</Text>
        </View>
      ) : (
        <>
          <Text style={styles.listTitle}>Evidence per Test Case</Text>
          {testCases.map((tc) => (
            <TestCaseCard
              key={tc.id}
              testCase={tc}
              evidence={evidenceForTestCase(state, tc.id)}
              formOpen={formFor === tc.id}
              onOpenForm={() => setFormFor(tc.id)}
              onCloseForm={() => setFormFor((cur) => (cur === tc.id ? null : cur))}
            />
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  content: { paddingBottom: 24, gap: 12 },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 10,
  },
  summaryHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '700', flex: 1 },
  totalText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  summaryRow: { flexDirection: 'row', gap: 10 },
  summaryTile: {
    flex: 1,
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    gap: 2,
  },
  summaryCount: { fontSize: 24, fontWeight: '800' },
  summaryLabel: { color: colors.text, fontSize: 12, fontWeight: '600' },
  listTitle: { color: colors.text, fontSize: 15, fontWeight: '700', marginTop: 4 },
  emptyCard: { alignItems: 'center', paddingVertical: 28 },
  emptyText: { color: colors.muted, fontSize: 14, textAlign: 'center' },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  tcId: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  tcTitle: { color: colors.text, fontSize: 15, fontWeight: '600', marginTop: 2 },
  recordButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderColor: colors.accent2,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  recordButtonText: { color: colors.accent2, fontSize: 12, fontWeight: '700' },
  evidenceRow: {
    backgroundColor: colors.inputBg,
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  evidenceTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: { fontSize: 12, fontWeight: '700' },
  timestamp: { color: colors.muted, fontSize: 12 },
  note: { color: colors.text, fontSize: 13 },
  mutedText: { color: colors.muted, fontSize: 13, fontStyle: 'italic' },
  form: {
    borderTopColor: colors.cardBorder,
    borderTopWidth: 1,
    paddingTop: 12,
    gap: 8,
  },
  formLabel: { color: colors.text, fontSize: 13, fontWeight: '600' },
  chipRow: { flexDirection: 'row', gap: 8 },
  chip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
  },
  chipText: { fontSize: 13, fontWeight: '700' },
  input: {
    backgroundColor: colors.inputBg,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 12,
    color: colors.text,
    minHeight: 70,
    paddingHorizontal: 12,
    paddingVertical: 10,
    textAlignVertical: 'top',
    fontSize: 14,
  },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  errorText: { color: colors.danger, fontSize: 13, fontWeight: '600' },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  buttonGhost: { borderColor: colors.cardBorder, borderWidth: 1 },
  buttonGhostText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  buttonPrimary: { backgroundColor: colors.accent2 },
  buttonPrimaryText: { color: colors.bg1, fontSize: 14, fontWeight: '700' },
});
