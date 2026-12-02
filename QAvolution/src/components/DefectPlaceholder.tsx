// src/components/DefectPlaceholder.tsx
// Placeholder for the upcoming defect monitoring area (Phase 7, Req 7.1, 7.2, 7.5).
// Read-only: no Pressable or other touchable controls.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/theme';

export default function DefectPlaceholder() {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Segera Hadir</Text>
      <Text style={styles.description}>Pemantauan defect yang ditemukan akan tersedia di sini.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 18,
    paddingVertical: 32,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  title: { color: colors.accent, fontSize: 14, fontWeight: '800' },
  description: { color: colors.muted, fontSize: 13, marginTop: 6, textAlign: 'center', lineHeight: 19 },
});
