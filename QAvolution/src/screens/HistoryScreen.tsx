// src/screens/HistoryScreen.tsx
// History tab for Phase 7: the defect monitoring area, still "Segera Hadir" (Req 7.1, 7.2, 7.3).
// Scenario results moved to the Workspace tab (Req 1.6). Activity data stays in the store (Req 7.6).

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import DefectPlaceholder from '../components/DefectPlaceholder';
import { colors } from '../constants/theme';

export default function HistoryScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Defect</Text>
      <DefectPlaceholder />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 16 },
  title: { color: colors.text, fontSize: 22, fontWeight: '800', marginBottom: 16 },
});
