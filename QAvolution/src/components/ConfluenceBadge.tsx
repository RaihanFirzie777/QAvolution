import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../constants/theme';
import type { ConfluenceStatus } from '../types/confluence';

export const CONFLUENCE_BADGE: Record<ConfluenceStatus, { label: string; color: string }> = {
  sent: { label: 'Terkirim', color: '#4ADE80' },
  partial: { label: 'Sebagian terkirim', color: '#FBBF24' },
  failed: { label: 'Gagal', color: colors.danger },
  not_sent: { label: 'Belum dikirim', color: colors.muted },
};

type Props = { status: ConfluenceStatus };

export default function ConfluenceBadge({ status }: Props) {
  const { label, color } = CONFLUENCE_BADGE[status];
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={`Status Confluence: ${label}`}
      style={[styles.badge, { borderColor: color }]}
    >
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.text, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: colors.card,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  text: { fontSize: 12, fontWeight: '700' },
});
