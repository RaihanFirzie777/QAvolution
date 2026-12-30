import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Button, Txt } from './ui';
import { useI18n } from '../i18n/I18nProvider';
import { useBackClosable } from '../navigation/OverlayStack';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';
import {
  addMonths,
  buildMonthGrid,
  clampToRange,
  isSameDay,
  monthLabel,
  toIsoDate,
} from '../utils/calendarGrid';

// Pemilih tanggal kalender (Phase 9, Requirement 7.22-7.29, D18).
// Pilihan baru berlaku setelah tombol Pilih ditekan; Batal dan back menutup tanpa mengubah.

export type CalendarPickerProps = {
  visible: boolean;
  value: Date | null;
  minDate?: Date | null;
  maxDate?: Date | null;
  title: string;
  onSelect: (d: Date) => void;
  onClose: () => void;
};

const DOW_KEYS = [
  'cal.dow.mon',
  'cal.dow.tue',
  'cal.dow.wed',
  'cal.dow.thu',
  'cal.dow.fri',
  'cal.dow.sat',
  'cal.dow.sun',
];

const useStyles = makeStyles((c) => ({
  overlay: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: c.overlay },
  sheet: {
    backgroundColor: c.surface,
    borderColor: c.line,
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: 16,
    gap: 10,
  },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  weekRow: { flexDirection: 'row' },
  dow: { flex: 1, textAlign: 'center' },
  cellWrap: { flex: 1, aspectRatio: 1, padding: 2 },
  cell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  cellToday: { borderColor: c.brand },
  cellSelected: { backgroundColor: c.brand, borderColor: c.brand },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  flex: { flex: 1 },
}));

function startOfMonthOf(d: Date): { year: number; month: number } {
  return { year: d.getFullYear(), month: d.getMonth() };
}

function fullDateLabel(d: Date, locale: string): string {
  try {
    return d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return toIsoDate(d);
  }
}

export default function CalendarPicker({
  visible,
  value,
  minDate,
  maxDate,
  title,
  onSelect,
  onClose,
}: CalendarPickerProps) {
  const { t, locale } = useI18n();
  const { c } = useTheme();
  const s = useStyles();

  useBackClosable(visible, onClose);

  const [view, setView] = useState(() =>
    startOfMonthOf(clampToRange(value ?? new Date(), minDate, maxDate)),
  );
  const [temp, setTemp] = useState<Date | null>(value);

  // Setiap kali dibuka: bulan awal = bulan value (atau hari ini), dikoreksi ke dalam rentang.
  useEffect(() => {
    if (!visible) return;
    setView(startOfMonthOf(clampToRange(value ?? new Date(), minDate, maxDate)));
    setTemp(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const grid = useMemo(() => buildMonthGrid(view.year, view.month, 1), [view.year, view.month]);
  const today = new Date();

  function isDisabled(d: Date): boolean {
    return !isSameDay(clampToRange(d, minDate, maxDate), d);
  }

  function go(delta: number) {
    setView((v) => addMonths(v.year, v.month, delta));
  }

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={s.overlay}>
        <View style={s.sheet} accessibilityViewIsModal>
          <Txt variant="title" accessibilityRole="header">
            {title}
          </Txt>

          <View style={s.monthRow}>
            <Pressable
              style={s.navBtn}
              onPress={() => go(-1)}
              accessibilityRole="button"
              accessibilityLabel={t('cal.prevMonth')}
            >
              <Ionicons name="chevron-back" size={22} color={c.ink} />
            </Pressable>
            <Txt variant="label" accessibilityRole="header">
              {monthLabel(view.year, view.month, locale)}
            </Txt>
            <Pressable
              style={s.navBtn}
              onPress={() => go(1)}
              accessibilityRole="button"
              accessibilityLabel={t('cal.nextMonth')}
            >
              <Ionicons name="chevron-forward" size={22} color={c.ink} />
            </Pressable>
          </View>

          <View style={s.weekRow}>
            {DOW_KEYS.map((k) => (
              <Txt key={k} variant="meta" color={c.ink3} style={s.dow}>
                {t(k)}
              </Txt>
            ))}
          </View>

          {grid.map((row, ri) => (
            <View key={ri} style={s.weekRow}>
              {row.map((cell) => {
                const disabled = isDisabled(cell.date);
                const selected = !!temp && isSameDay(temp, cell.date);
                const isToday = isSameDay(today, cell.date);
                const label = fullDateLabel(cell.date, locale) + (isToday ? `, ${t('cal.today')}` : '');
                return (
                  <View key={toIsoDate(cell.date)} style={s.cellWrap}>
                    <Pressable
                      disabled={disabled}
                      onPress={() => setTemp(cell.date)}
                      accessibilityRole="button"
                      accessibilityLabel={label}
                      accessibilityState={{ selected, disabled }}
                      style={[s.cell, isToday && s.cellToday, selected && s.cellSelected]}
                    >
                      <Txt
                        variant="body"
                        color={selected ? c.onBrand : cell.inMonth ? c.ink : c.ink3}
                        style={{ opacity: disabled ? 0.3 : cell.inMonth ? 1 : 0.45 }}
                      >
                        {cell.date.getDate()}
                      </Txt>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ))}

          <View style={s.btnRow}>
            <Button label={t('common.cancel')} variant="secondary" onPress={onClose} style={s.flex} />
            <Button
              label={t('cal.select')}
              onPress={() => temp && onSelect(temp)}
              disabled={!temp}
              style={s.flex}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}
