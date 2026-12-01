// src/screens/tabs/HistoryTab.tsx
// Global_History: all Activities of all products with an Aktif / Arsip filter
// and an archive / restore action per row (Req 9.1 - 9.6, 9.10).

import React, { useMemo, useState } from 'react';
import { FlatList, ListRenderItem, Pressable, StyleSheet, Text, View } from 'react-native';

import { PRODUCT_APPS } from '../../config';
import { colors } from '../../theme';
import { useStore } from '../../store/StoreProvider';
import { globalHistory } from '../../store/selectors';
import type { Activity, ActivityType } from '../../store/types';

export type HistoryFilter = 'aktif' | 'arsip';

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

export default function HistoryTab() {
  const { state, archive, restore } = useStore();
  const [filter, setFilter] = useState<HistoryFilter>('aktif');

  const items = useMemo(() => globalHistory(state, filter), [state, filter]);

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
        contentContainerStyle={items.length === 0 ? styles.emptyContainer : styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={styles.emptyIcon}>🗂</Text>
            <Text style={styles.emptyText}>Tidak ada aktivitas</Text>
          </View>
        }
      />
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
  emptyContainer: { flexGrow: 1, justifyContent: 'center', paddingBottom: 24 },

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
});
