// src/components/FilterButton.tsx
// Phase 12 Enhancement Filter (task 59.2, Requirement 59): Tombol_Filter bersama untuk Defect Tracker dan
// Workspace. Pil bergaris tepi tipis berisi ikon corong `funnel-outline`, teks "Filter", dan Lencana jumlah
// filter aktif (hanya bila filterButtonView(count).showBadge). Komponen tanpa state: hitungan dan aksi dari
// pemanggil. Warna hanya dari useTheme sehingga mode gelap memakai warna tema gelap. Lebar mengikuti isi;
// posisi rata kanan diatur baris induk.
import React from 'react';
import { Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useI18n } from '../i18n/I18nProvider';
import { font } from '../theme/palette';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { filterButtonView } from '../utils/filterCount';
import { Txt } from './ui';

export type FilterButtonProps = {
  /** Hitungan_Filter dari activeFilterCount atau workspaceFilterCount. */
  count: number;
  onPress: () => void;
  disabled?: boolean;
};

const useStyles = makeStyles((c) => ({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: c.lineStrong,
    backgroundColor: c.surface,
  },
  pressed: { backgroundColor: c.surface2 },
  disabled: { opacity: 0.5 },
  // Teks "Filter" huruf biasa (bukan kapital semua), jadi tidak memakai variant label milik Txt.
  labelText: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20, color: c.ink },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.brand,
  },
  badgeText: { fontFamily: font.bold, fontSize: 12, lineHeight: 16, color: c.onBrand },
}));

export default function FilterButton({ count, onPress, disabled }: FilterButtonProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const view = filterButtonView(count);
  const label = view.a11yKey === 'filter.button.a11y' ? t('filter.button.a11y', { n: count }) : t('filter.button');

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      hitSlop={4}
      style={({ pressed }) => [s.pill, pressed && !disabled && s.pressed, disabled && s.disabled]}
    >
      <Ionicons name="funnel-outline" size={18} color={c.ink2} />
      <Txt style={s.labelText}>{t('filter.button')}</Txt>
      {view.showBadge ? (
        <View style={s.badge} importantForAccessibility="no-hide-descendants">
          <Txt style={s.badgeText}>{view.badgeText}</Txt>
        </View>
      ) : null}
    </Pressable>
  );
}
