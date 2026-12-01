// src/screens/HistoryScreen.tsx
// Global_History: all Activities of all products with an Aktif / Arsip filter
// and an archive / restore action per row (Req 9.1 - 9.6, 9.10).

import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  ListRenderItem,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import ConfluenceBadge from '../components/ConfluenceBadge';
import EvidenceThumb from '../components/EvidenceThumb';
import EvidenceViewer from '../components/EvidenceViewer';
import ResultChip, { RESULT_COLORS } from '../components/ResultChip';
import { PRODUCT_APPS } from '../constants/config';
import { colors } from '../constants/theme';
import { CONFLUENCE_MESSAGES } from '../services/confluence';
import { evidenceExists } from '../services/evidenceFiles';
import { groupEvidence } from '../services/overlay/historyEvidence';
import { projectRunsNewestFirst } from '../store/scenario';
import { useStore } from '../store/StoreProvider';
import { globalHistory } from '../store/selectors';
import type { Session } from '../types/session';
import type { EvidenceItem, ProjectRun, ScenarioTestCase } from '../types/scenario';
import type { Activity, ActivityType } from '../types/workspace';

export type HistoryFilter = 'aktif' | 'arsip';

type Props = {
  /** BRIAM login session; needed for the Confluence publish and resend actions. */
  session?: Session;
};

const OPEN_LINK_FAILED = 'Tidak dapat membuka tautan Confluence';
const NO_SESSION = 'Sesi login tidak tersedia';

const FILTERS: { key: HistoryFilter; label: string }[] = [
  { key: 'aktif', label: 'Aktif' },
  { key: 'arsip', label: 'Arsip' },
];

const TYPE_ICON: Record<ActivityType, string> = {
  'Requirement ditambahkan': '📋',
  'Test case dibuat': '🧪',
  'Evidence dicatat': '📸',
};

/** Product name for an id; falls back to the raw id if the product is unknown. */
function productName(productId: string): string {
  return PRODUCT_APPS.find((p) => p.id === productId)?.name ?? productId;
}

/** Indonesian date + time; returns the raw value if it is not a valid date. */
function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('id-ID');
}

function CountChip({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={[styles.countChip, { borderColor: color }]}>
      <Text style={[styles.countChipText, { color }]}>
        {label} {value}
      </Text>
    </View>
  );
}

function ActionButton({
  label,
  onPress,
  busy = false,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionBtn,
        styles.archiveBtn,
        busy && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.actionInner}>
        {busy ? <ActivityIndicator size="small" color={colors.accent2} /> : null}
        <Text style={styles.actionText}>{label}</Text>
      </View>
    </Pressable>
  );
}

type RunCardProps = {
  run: ProjectRun;
  session?: Session;
  testCaseById: Map<string, ScenarioTestCase>;
  onOpenEvidence: (item: EvidenceItem) => void;
};

/** One confirmed Project Run: summary, Confluence badge, action and expandable test cases. */
function RunCard({ run, session, testCaseById, onOpenEvidence }: RunCardProps) {
  const { publishRun, retryPublish } = useStore();
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const status = run.confluence.status;

  const openPage = () => {
    const url = run.confluence.pageUrl;
    setMessage(null);
    if (!url) {
      setMessage(OPEN_LINK_FAILED);
      return;
    }
    Linking.openURL(url).catch(() => setMessage(OPEN_LINK_FAILED));
  };

  const send = async (kind: 'publish' | 'retry') => {
    if (!session) return;
    setBusy(true);
    setMessage(null);
    try {
      const outcome =
        kind === 'publish' ? await publishRun(run.id, session) : await retryPublish(run.id, session);
      setMessage(outcome.message);
    } catch {
      setMessage(CONFLUENCE_MESSAGES.network);
    } finally {
      setBusy(false);
    }
  };

  let action: React.ReactNode;
  if (status === 'sent') {
    action = <ActionButton label="Buka di Confluence" onPress={openPage} />;
  } else if (!session) {
    action = <Text style={styles.noSession}>{NO_SESSION}</Text>;
  } else if (status === 'not_sent') {
    action = <ActionButton label="Kirim ke Confluence" busy={busy} onPress={() => send('publish')} />;
  } else {
    action = <ActionButton label="Kirim ulang" busy={busy} onPress={() => send('retry')} />;
  }

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.productBadge}>
          <Text style={styles.productBadgeText}>{productName(run.productId)}</Text>
        </View>
        <Text style={styles.timestamp}>{formatTimestamp(run.finishedAt)}</Text>
      </View>
      <Text style={styles.runTitle}>{run.title}</Text>

      <View style={styles.countRow}>
        <CountChip label="Pass" value={run.pass} color={RESULT_COLORS.Pass} />
        <CountChip label="Fail" value={run.fail} color={RESULT_COLORS.Fail} />
        <CountChip label="Blocked" value={run.blocked} color={RESULT_COLORS.Blocked} />
        <CountChip label="Total" value={run.total} color={colors.accent} />
      </View>

      <View style={styles.badgeRow}>
        <ConfluenceBadge status={status} />
      </View>
      {run.confluence.lastError ? <Text style={styles.errorText}>{run.confluence.lastError}</Text> : null}

      <View style={styles.actionRow}>{action}</View>
      {message ? <Text style={styles.message}>{message}</Text> : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((v) => !v)}
        hitSlop={6}
        style={styles.toggle}
      >
        <Text style={styles.toggleText}>{expanded ? 'Sembunyikan detail' : 'Lihat detail'}</Text>
      </Pressable>

      {expanded
        ? run.results.map((r, index) => {
            const tc = testCaseById.get(r.scenarioTestCaseId);
            return (
              <View key={r.scenarioTestCaseId} style={styles.tcBox}>
                <Text style={styles.tcTitle}>Test case {index + 1}</Text>
                <Text style={styles.tcLine}>Function: {tc?.functionName ?? '-'}</Text>
                <Text style={styles.tcLine}>Scenario: {tc?.name ?? '-'}</Text>
                <View style={styles.tcResultRow}>
                  <Text style={styles.tcLabel}>Hasil</Text>
                  <ResultChip readOnly result={r.result} />
                </View>
                {r.evidence.length === 0 ? (
                  <Text style={styles.tcLine}>Tidak ada evidence</Text>
                ) : (
                  (() => {
                    const groups = groupEvidence(r.evidence);
                    return (
                      <>
                        {groups.screenshots.length > 0 ? (
                          <>
                            <Text style={styles.tcLabel}>Screenshot</Text>
                            <View style={styles.thumbRow}>
                              {groups.screenshots.map((e) => (
                                <EvidenceThumb
                                  key={e.id}
                                  item={e}
                                  exists={evidenceExists}
                                  onPress={() => onOpenEvidence(e)}
                                />
                              ))}
                            </View>
                          </>
                        ) : null}
                        {groups.videos.length > 0 ? (
                          <>
                            <Text style={styles.tcLabel}>Video</Text>
                            <View style={styles.thumbRow}>
                              {groups.videos.map((e) => (
                                <EvidenceThumb
                                  key={e.id}
                                  item={e}
                                  exists={evidenceExists}
                                  onPress={() => onOpenEvidence(e)}
                                />
                              ))}
                            </View>
                          </>
                        ) : null}
                      </>
                    );
                  })()
                )}
              </View>
            );
          })
        : null}
    </View>
  );
}

export default function HistoryScreen({ session }: Props = {}) {
  const { state, archive, restore } = useStore();
  const [filter, setFilter] = useState<HistoryFilter>('aktif');
  const [viewing, setViewing] = useState<EvidenceItem | null>(null);

  const items = useMemo(() => globalHistory(state, filter), [state, filter]);
  const runs = useMemo(() => projectRunsNewestFirst(state), [state]);
  const testCaseById = useMemo(
    () => new Map(state.scenarioTestCases.map((t) => [t.id, t] as [string, ScenarioTestCase])),
    [state.scenarioTestCases],
  );

  // "Hasil Scenario" is not filtered by Aktif / Arsip.
  const runsHeader = (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Hasil Scenario</Text>
      {runs.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>Belum ada hasil scenario</Text>
        </View>
      ) : (
        runs.map((run) => (
          <RunCard
            key={run.id}
            run={run}
            session={session}
            testCaseById={testCaseById}
            onOpenEvidence={setViewing}
          />
        ))
      )}
    </View>
  );

  const renderItem: ListRenderItem<Activity> = ({ item }) => {
    const isArchived = item.archived;
    return (
      <View style={[styles.card, isArchived && styles.cardArchived]}>
        <View style={styles.cardHeader}>
          <View style={styles.productBadge}>
            <Text style={styles.productBadgeText}>{productName(item.productId)}</Text>
          </View>
          <Text style={styles.timestamp}>{formatTimestamp(item.createdAt)}</Text>
        </View>

        <View style={styles.typeRow}>
          <Text style={styles.typeIcon}>{TYPE_ICON[item.type] ?? '•'}</Text>
          <Text style={styles.type}>{item.type}</Text>
        </View>
        <Text style={styles.description}>{item.description}</Text>

        <View style={styles.actionRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isArchived ? 'Pulihkan aktivitas' : 'Arsipkan aktivitas'}
            onPress={() => (isArchived ? restore(item.id) : archive(item.id))}
            style={({ pressed }) => [
              styles.actionBtn,
              isArchived ? styles.restoreBtn : styles.archiveBtn,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.actionText, isArchived && styles.restoreText]}>
              {isArchived ? '↩ Pulihkan' : '🗄 Arsipkan'}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Riwayat Aktivitas</Text>
      <Text style={styles.subtitle}>Semua aktivitas dari seluruh produk</Text>

      <View style={styles.segment} accessibilityRole="tablist">
        {FILTERS.map((f) => {
          const selected = f.key === filter;
          return (
            <Pressable
              key={f.key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setFilter(f.key)}
              style={[styles.segmentItem, selected && styles.segmentItemActive]}
            >
              <Text style={[styles.segmentText, selected && styles.segmentTextActive]}>{f.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.count}>{items.length} aktivitas</Text>

      <FlatList
        data={items}
        keyExtractor={(a) => a.id}
        renderItem={renderItem}
        ListHeaderComponent={runsHeader}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={styles.emptyIcon}>🗂</Text>
            <Text style={styles.emptyText}>Tidak ada aktivitas</Text>
          </View>
        }
      />

      <EvidenceViewer item={viewing} onClose={() => setViewing(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 16 },
  title: { color: colors.text, fontSize: 22, fontWeight: '800' },
  subtitle: { color: colors.muted, fontSize: 13, marginTop: 4, marginBottom: 16 },

  segment: {
    flexDirection: 'row',
    backgroundColor: colors.inputBg,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 14,
    padding: 4,
  },
  segmentItem: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  segmentItemActive: { backgroundColor: colors.accent },
  segmentText: { color: colors.muted, fontWeight: '700', fontSize: 14 },
  segmentTextActive: { color: colors.bg1 },

  count: { color: colors.muted, fontSize: 12, marginTop: 12, marginBottom: 8 },

  listContent: { paddingBottom: 24 },

  card: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
  },
  cardArchived: { opacity: 0.85 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  productBadge: {
    backgroundColor: 'rgba(56,189,248,0.18)',
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  productBadgeText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  timestamp: { color: colors.muted, fontSize: 11, flexShrink: 1, marginLeft: 8, textAlign: 'right' },

  typeRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  typeIcon: { fontSize: 16, marginRight: 6 },
  type: { color: colors.text, fontSize: 15, fontWeight: '700' },
  description: { color: colors.muted, fontSize: 13, marginTop: 4, lineHeight: 19 },

  actionRow: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 12 },
  actionBtn: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 7 },
  archiveBtn: { borderColor: colors.cardBorder, backgroundColor: colors.inputBg },
  restoreBtn: { borderColor: colors.accent2, backgroundColor: 'rgba(34,211,238,0.15)' },
  actionText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  restoreText: { color: colors.accent2 },
  pressed: { opacity: 0.7 },

  emptyCard: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 18,
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyIcon: { fontSize: 32, marginBottom: 8 },
  emptyText: { color: colors.muted, fontSize: 14, fontWeight: '600' },

  section: { marginBottom: 8 },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '800', marginTop: 8, marginBottom: 10 },
  runTitle: { color: colors.text, fontSize: 15, fontWeight: '700', marginTop: 10 },
  countRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  countChip: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: colors.inputBg,
  },
  countChipText: { fontSize: 12, fontWeight: '700' },
  badgeRow: { marginTop: 10 },
  errorText: { color: colors.danger, fontSize: 12, marginTop: 6, lineHeight: 17 },
  noSession: { color: colors.muted, fontSize: 13, fontStyle: 'italic' },
  message: { color: colors.text, fontSize: 12, marginTop: 8, lineHeight: 17 },
  actionInner: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  disabled: { opacity: 0.5 },
  toggle: { alignSelf: 'flex-start', marginTop: 10 },
  toggleText: { color: colors.accent2, fontSize: 13, fontWeight: '700' },

  tcBox: {
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
    marginTop: 10,
    backgroundColor: colors.inputBg,
  },
  tcTitle: { color: colors.text, fontSize: 14, fontWeight: '800', marginBottom: 4 },
  tcLine: { color: colors.muted, fontSize: 13, marginTop: 2 },
  tcResultRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  tcLabel: { color: colors.muted, fontSize: 13 },
  thumbRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
});
