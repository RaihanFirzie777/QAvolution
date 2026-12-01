import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../constants/theme';
import { DEVICE_LABELS } from '../constants/config';

type Props = {
  /** Label perangkat yang dipilih, atau null bila belum ada. */
  selected: string | null;
  onSelect: (device: string) => void;
  /** Daftar label; default DEVICE_LABELS. */
  labels?: readonly string[];
  disabled?: boolean;
};

export default function DeviceChips({ selected, onSelect, labels = DEVICE_LABELS, disabled = false }: Props) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Pilih perangkat">
      {labels.map((label) => {
        const active = label === selected;
        return (
          <Pressable
            key={label}
            disabled={disabled}
            onPress={() => onSelect(label)}
            accessibilityRole="button"
            accessibilityLabel={`Perangkat ${label}`}
            accessibilityState={{ selected: active, disabled }}
            style={({ pressed }) => [
              styles.chip,
              active && styles.chipActive,
              { opacity: pressed || disabled ? 0.7 : 1 },
            ]}
          >
            <Text style={[styles.text, active && styles.textActive]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  text: { color: colors.text, fontSize: 13, fontWeight: '600' },
  textActive: { color: '#06224F', fontWeight: '800' },
});
