// src/components/RunCard.tsx
// Phase 7 task 5.2: one confirmed Project Run inside Scenario_Results_Section (Req 2, 3, 4).
// The header, counts, and Confluence actions keep the Phase 4 behavior that used to live
// in HistoryScreen. Test cases are listed as TcDropdown rows in run.results order.
// Several rows can be open at once (Req 4.10). All rows start closed (Req 4.7).

import React, { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { PRODUCT_APPS } from '../constants/config';
import { colors } from '../constants/theme';
import { CONFLUENCE_MESSAGES } from '../services/confluence';
import { useStore } from '../store/StoreProvider';
import type { Session } from '../types/session';
import type { EvidenceItem, ProjectRun, ScenarioTestCase } from '../types/scenario';
import ConfluenceBadge from './ConfluenceBadge';
import { RESULT_COLORS } from './ResultChip';
import TcDropdown from './TcDropdown';

const OPEN_LINK_FAILED = 'Tidak dapat membuka tautan Confluence';
const NO_SESSION = 'Sesi login tidak tersedia';

type Props = {
  run: ProjectRun;
  /** BRIAM login session; null when unavailable. Needed for publish and resend. */
  session: Session | null;
  testCaseById: Map<string, ScenarioTestCase>;
  onOpenEvidence: (item: EvidenceItem) => void;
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

/** One confirmed Project Run: header, counts, Confluence badge and actions, and test case rows. */
export default function RunCard({ run, session, testCaseById, onOpenEvidence }: Props) {
  const { publishRun, retryPublish } = useStore();
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const status = run.confluence.status;

  const toggle = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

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

      <View style={styles.tcList}>
        {run.results.map((r, index) => (
          <TcDropdown
            key={r.scenarioTestCaseId}
            index={index}
            testCase={testCaseById.get(r.scenarioTestCaseId)}
            result={r.result}
            evidence={r.evidence}
            expanded={openIds.has(r.scenarioTestCaseId)}
            onToggle={() => toggle(r.scenarioTestCaseId)}
            onOpenEvidence={onOpenEvidence}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
  },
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
  actionRow: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 12 },
  actionBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.inputBg,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  actionInner: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.7 },
  tcList: { marginTop: 12 },
});
