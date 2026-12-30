// src/components/project/SheetActionRow.tsx
// Phase 13 Part 2 (Requirement 83, 84): baris aksi bersama untuk bottom sheet Detail Project (Aksi Proyek, Jira Task,
// Jira Test Set). Satu baris: ikon dan judul. Tone primary (latar brandTint, teks brand) untuk aksi utama, danger
// untuk Hapus. Baris nonaktif: opacity 0.5 dengan alasan singkat di bawah judul. `SheetKeyChip` dipakai di kanan
// judul sheet. Warna dari tema, tanpa hex.

import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { radius } from '../../theme/palette';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import { Txt } from '../ui';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export type SheetActionTone = 'default' | 'primary' | 'danger';

export type SheetActionRowProps = {
  icon: IconName;
  label: string;
  onPress: () => void;
  tone?: SheetActionTone;
  disabled?: boolean;
  /** Alasan singkat, hanya ditampilkan saat nonaktif. */
  reason?: string | null;
  loading?: boolean;
};

const useStyles = makeStyles((c) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: radius.xl,
    backgroundColor: c.surface,
  },
  primary: { backgroundColor: c.brandTint, borderColor: c.brandTintLine },
  pressed: { backgroundColor: c.surface2 },
  disabled: { opacity: 0.5 },
  text: { flex: 1, gap: 2 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.md,
    backgroundColor: c.brandTint,
  },
}));

export default function SheetActionRow({
  icon,
  label,
  onPress,
  tone = 'default',
  disabled = false,
  reason,
  loading = false,
}: SheetActionRowProps) {
  const { c } = useTheme();
  const s = useStyles();
  const color = tone === 'primary' ? c.brand : tone === 'danger' ? c.danger : c.ink;
  const inactive = disabled || loading;
  const showReason = disabled && typeof reason === 'string' && reason.trim() !== '';
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={showReason ? `${label}. ${reason}` : label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        s.row,
        tone === 'primary' ? s.primary : null,
        pressed && !inactive ? s.pressed : null,
        disabled ? s.disabled : null,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={color} /> : <Ionicons name={icon} size={20} color={color} />}
      <View style={s.text}>
        <Txt variant="rowTitle" color={color}>
          {label}
        </Txt>
        {showReason ? <Txt variant="sub">{reason}</Txt> : null}
      </View>
    </Pressable>
  );
}

/** Chip key (mono, brand) di kanan judul sheet. */
export function SheetKeyChip({ text }: { text: string }) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <View style={s.chip}>
      <Txt variant="mono" color={c.brand} style={{ fontWeight: '700' }} selectable numberOfLines={1}>
        {text}
      </Txt>
    </View>
  );
}
