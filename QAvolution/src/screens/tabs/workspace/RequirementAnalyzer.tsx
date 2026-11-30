// src/screens/tabs/workspace/RequirementAnalyzer.tsx
// Workspace module 1: Requirement Analyzer (Req 6).
//
// - Lists every Requirement of the Active_Product with id, title, status and
//   priority (Req 6.1).
// - Shows the Analysis_Summary: counts per status and per priority, plus the
//   Requirements without a linked Test_Case (Req 6.2, 6.3, 6.4).
// - Tapping a Requirement expands its description and linked Test_Cases
//   (Req 6.7). Tapping it again collapses it.
// - Shows "Belum ada requirement" when the product has no Requirements (Req 6.8).
//
// All data is derived from the shared store through pure selectors and is
// limited to `productId` (Req 5.6, 5.7). The parent (WorkspaceTab) passes the
// Active_Product id; the expanded row resets when that id changes.

import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { colors } from '../../../theme';
import { useStore } from '../../../store/StoreProvider';
import { analysisSummary, requirementsForProduct, testCasesForRequirement } from '../../../store/selectors';
import type { Priority, Requirement, RequirementStatus } from '../../../store/types';

export type RequirementAnalyzerProps = {
  /** Id of the Active_Product whose Requirements are shown. */
  productId: string;
};

const STATUS_ORDER: RequirementStatus[] = ['Draft', 'Aktif', 'Selesai'];
const PRIORITY_ORDER: Priority[] = ['Tinggi', 'Sedang', 'Rendah'];

const STATUS_COLORS: Record<RequirementStatus, string> = {
  Draft: '#FBBF24',
  Aktif: colors.accent,
  Selesai: '#34D399',
};

const PRIORITY_COLORS: Record<Priority, string> = {
  Tinggi: colors.danger,
  Sedang: '#FBBF24',
  Rendah: '#34D399',
};

type IconName = React.ComponentProps<typeof Ionicons>['name'];

function Badge({ label, color }: { label: string; color: string }) {
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <View style={[styles.badgeDot, { backgroundColor: color }]} />
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

function CountRow({ title, icon, items }: { title: string; icon: IconName; items: { label: string; value: number; color: string }[] }) {
  return (
    <View style={styles.countBlock}>
      <View style={styles.countHeader}>
        <Ionicons name={icon} size={14} color={colors.muted} />
        <Text style={styles.countTitle}>{title}</Text>
      </View>
      <View style={styles.countRow}>
        {items.map((it) => (
          <View key={it.label} style={styles.countCell}>
            <Text style={[styles.countValue, { color: it.color }]}>{it.value}</Text>
            <Text style={styles.countLabel}>{it.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export default function RequirementAnalyzer({ productId }: RequirementAnalyzerProps) {
  const { state } = useStore();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Reset the expanded Requirement when the Active_Product changes (Req 5.6).
  useEffect(() => {
    setExpandedId(null);
  }, [productId]);

  const requirements = useMemo(() => requirementsForProduct(state, productId), [state, productId]);
  const summary = useMemo(() => analysisSummary(state, productId), [state, productId]);

  if (requirements.length === 0) {
    return (
      <View style={styles.emptyCard}>
        <View style={styles.iconCircle}>
          <Ionicons name="document-text-outline" size={28} color={colors.accent2} />
        </View>
        <Text style={styles.emptyText}>Belum ada requirement</Text>
      </View>
    );
  }

  const renderRequirement = (req: Requirement) => {
    const expanded = expandedId === req.id;
    const linked = expanded ? testCasesForRequirement(state, req.id).filter((tc) => tc.productId === productId) : [];
    return (
      <Pressable
        key={req.id}
        onPress={() => setExpandedId(expanded ? null : req.id)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={({ pressed }) => [styles.reqCard, expanded && styles.reqCardActive, pressed && styles.pressed]}
      >
        <View style={styles.reqTop}>
          <Text style={styles.reqId}>{req.id}</Text>
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
        </View>
        <Text style={styles.reqTitle}>{req.title}</Text>
        <View style={styles.badgeRow}>
          <Badge label={req.status} color={STATUS_COLORS[req.status]} />
          <Badge label={`Prioritas ${req.priority}`} color={PRIORITY_COLORS[req.priority]} />
        </View>

        {expanded && (
          <View style={styles.detail}>
            <Text style={styles.detailLabel}>Deskripsi</Text>
            <Text style={styles.detailText}>{req.description.trim() ? req.description : 'Tidak ada deskripsi'}</Text>

            <Text style={[styles.detailLabel, styles.detailSpacer]}>Test case terkait ({linked.length})</Text>
            {linked.length === 0 ? (
              <Text style={styles.detailMuted}>Belum ada test case untuk requirement ini</Text>
            ) : (
              linked.map((tc) => (
                <View key={tc.id} style={styles.tcRow}>
                  <Ionicons name="checkbox-outline" size={16} color={colors.accent2} />
                  <View style={styles.tcBody}>
                    <Text style={styles.tcId}>{tc.id}</Text>
                    <Text style={styles.tcTitle}>{tc.title}</Text>
                  </View>
                </View>
              ))
            )}
          </View>
        )}
      </Pressable>
    );
  };

  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.content} nestedScrollEnabled showsVerticalScrollIndicator={false}>
      {/* Analysis_Summary (Req 6.2, 6.3, 6.4) */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Ionicons name="analytics-outline" size={20} color={colors.accent2} />
          <Text style={styles.cardTitle}>Ringkasan Analisis</Text>
          <Text style={styles.totalPill}>{requirements.length} requirement</Text>
        </View>

        <CountRow
          title="Per status"
          icon="flag-outline"
          items={STATUS_ORDER.map((s) => ({ label: s, value: summary.byStatus[s], color: STATUS_COLORS[s] }))}
        />
        <CountRow
          title="Per prioritas"
          icon="trending-up-outline"
          items={PRIORITY_ORDER.map((p) => ({ label: p, value: summary.byPriority[p], color: PRIORITY_COLORS[p] }))}
        />

        <View style={styles.countBlock}>
          <View style={styles.countHeader}>
            <Ionicons name="alert-circle-outline" size={14} color={colors.muted} />
            <Text style={styles.countTitle}>Tanpa test case ({summary.withoutTestCases.length})</Text>
          </View>
          {summary.withoutTestCases.length === 0 ? (
            <Text style={styles.coveredText}>Semua requirement sudah memiliki test case</Text>
          ) : (
            summary.withoutTestCases.map((r) => (
              <Pressable key={r.id} onPress={() => setExpandedId(r.id)} style={({ pressed }) => [styles.uncoveredRow, pressed && styles.pressed]}>
                <Text style={styles.uncoveredId}>{r.id}</Text>
                <Text style={styles.uncoveredTitle} numberOfLines={1}>
                  {r.title}
                </Text>
              </Pressable>
            ))
          )}
        </View>
      </View>

      {/* Requirement list (Req 6.1, 6.7) */}
      <Text style={styles.sectionTitle}>Daftar Requirement</Text>
      <Text style={styles.sectionHint}>Ketuk requirement untuk melihat deskripsi dan test case terkait</Text>
      {requirements.map(renderRequirement)}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingBottom: 24 },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 24,
    padding: 18,
    marginBottom: 20,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '700', flex: 1 },
  totalPill: {
    color: colors.accent2,
    fontSize: 12,
    fontWeight: '700',
    backgroundColor: 'rgba(34,211,238,0.15)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  countBlock: { marginTop: 16 },
  countHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  countTitle: { color: colors.muted, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  countRow: { flexDirection: 'row', gap: 8 },
  countCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: colors.inputBg,
  },
  countValue: { fontSize: 22, fontWeight: '800' },
  countLabel: { color: colors.muted, fontSize: 12, marginTop: 2 },
  coveredText: { color: '#34D399', fontSize: 13 },
  uncoveredRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255,107,107,0.10)',
    marginBottom: 6,
  },
  uncoveredId: { color: colors.danger, fontSize: 12, fontWeight: '700' },
  uncoveredTitle: { color: colors.text, fontSize: 13, flex: 1 },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  sectionHint: { color: colors.muted, fontSize: 12, marginTop: 2, marginBottom: 12 },
  reqCard: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
  },
  reqCardActive: { borderColor: colors.accent },
  pressed: { opacity: 0.8 },
  reqTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reqId: { color: colors.accent2, fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },
  reqTitle: { color: colors.text, fontSize: 15, fontWeight: '600', marginTop: 4 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { fontSize: 12, fontWeight: '600' },
  detail: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.cardBorder,
  },
  detailLabel: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  detailSpacer: { marginTop: 12 },
  detailText: { color: colors.text, fontSize: 14, marginTop: 4, lineHeight: 20 },
  detailMuted: { color: colors.muted, fontSize: 13, marginTop: 6, fontStyle: 'italic' },
  tcRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 8,
    padding: 10,
    borderRadius: 12,
    backgroundColor: colors.inputBg,
  },
  tcBody: { flex: 1 },
  tcId: { color: colors.accent2, fontSize: 11, fontWeight: '700' },
  tcTitle: { color: colors.text, fontSize: 13, marginTop: 2 },
  emptyCard: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(34,211,238,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyText: { color: colors.muted, fontSize: 15, fontWeight: '600' },
});
