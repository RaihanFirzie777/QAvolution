import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../constants/theme';
import type { RunResult } from '../types/scenario';

export const RESULT_COLORS: Record<RunResult, string> = {
  Pass: '#4ADE80',
  Fail: colors.danger,
  Blocked: '#FBBF24',
};

type Props = {
  /** Hasil yang ditampilkan; null berarti "Belum ada hasil". */
  result: RunResult | null;
  /** Chip ini dipilih (hanya untuk varian yang bisa dipilih). */
  selected?: boolean;
  /** Varian hanya-baca: tanpa tombol. */
  readOnly?: boolean;
  onPress?: () => void;
};

export default function ResultChip({ result, selected = false, readOnly = false, onPress }: Props) {
  const label = result ?? 'Belum ada hasil';
  const tint = result ? RESULT_COLORS[result] : colors.muted;

  if (readOnly || result === null) {
    return (
      <View
        accessible
        accessibilityRole="text"
        accessibilityLabel={result ? `Hasil ${result}` : 'Belum ada hasil'}
        style={[styles.chip, { borderColor: tint, backgroundColor: result ? tint : 'transparent' }]}
      >
        <Text style={[styles.text, { color: result ? '#06224F' : colors.muted }]}>{label}</Text>
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Hasil ${result}`}
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        { borderColor: tint, backgroundColor: selected ? tint : 'transparent', opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Text style={[styles.text, { color: selected ? '#06224F' : tint }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 40,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { fontSize: 14, fontWeight: '700' },
});
