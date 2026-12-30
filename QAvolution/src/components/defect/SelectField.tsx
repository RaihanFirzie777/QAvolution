// Phase 10 Part 3 (revisi) task 21.1: dropdown generik selebar penuh (Requirement 21.1).
// Tombol menampilkan nilai terpilih; ketukan membuka daftar opsi sebagai Modal transparan (statusBarTranslucent)
// di bawah tombol (atau di atasnya bila ruang bawah kurang) dengan latar peredam. Ditutup oleh ketukan di luar
// dan back sistem (useBackClosable). Dipakai ulang oleh form tiket, rows per page, dan filter.
import React, { useCallback, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useBackClosable } from '../../navigation/OverlayStack';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/palette';
import { placeList, SELECT_MAX_LIST_HEIGHT, SELECT_OPTION_HEIGHT, type SelectAnchor } from '../../utils/selectPlacement';
import { Txt } from '../ui';

export type SelectOption<T extends string = string> = { value: T; label: string };

export type SelectFieldProps<T extends string = string> = {
  label: string;
  value: T | null;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  placeholder?: string;
  /** Catatan kecil di bawah tombol (mis. "Field tidak ditemukan di Jira"). */
  note?: string;
};

const EDGE = 8;

const useStyles = makeStyles((c) => ({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: radius.md,
    backgroundColor: c.surface,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.25)' },
  list: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: radius.md,
    backgroundColor: c.surface,
    overflow: 'hidden',
  },
  option: { minHeight: SELECT_OPTION_HEIGHT, paddingHorizontal: 12, justifyContent: 'center' },
}));

export default function SelectField<T extends string = string>({
  label,
  value,
  options,
  onChange,
  disabled,
  placeholder,
  note,
}: SelectFieldProps<T>) {
  const { c } = useTheme();
  const s = useStyles();
  const { height: windowHeight } = useWindowDimensions();
  const triggerRef = useRef<React.ElementRef<typeof Pressable>>(null);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<SelectAnchor | null>(null);

  const close = useCallback(() => setOpen(false), []);
  useBackClosable(open, close);

  const openList = () => {
    if (disabled) return;
    const node = triggerRef.current;
    if (node === null) {
      setAnchor(null);
      setOpen(true);
      return;
    }
    node.measureInWindow((x, y, width, height) => {
      setAnchor(Number.isFinite(x + y + width + height) && width > 0 ? { x, y, width, height } : null);
      setOpen(true);
    });
  };

  const selected = options.find((o) => o.value === value) ?? null;
  const placement = anchor !== null ? placeList(anchor, options.length, windowHeight) : null;
  const listStyle =
    anchor !== null && placement !== null
      ? { left: anchor.x, width: anchor.width, top: placement.top, maxHeight: placement.maxHeight }
      : { left: 16, right: 16, top: Math.max(EDGE, windowHeight / 2 - 120), maxHeight: SELECT_MAX_LIST_HEIGHT };

  return (
    <View style={{ alignSelf: 'stretch' }}>
      <Pressable
        ref={triggerRef}
        collapsable={false}
        onPress={openList}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={selected !== null ? `${label}: ${selected.label}` : label}
        accessibilityState={{ expanded: open, disabled: !!disabled }}
        style={[s.trigger, disabled && { opacity: 0.5 }]}
      >
        <Txt variant="body" style={{ flex: 1 }} numberOfLines={1} color={selected !== null ? c.ink : c.ink3}>
          {selected !== null ? selected.label : (placeholder ?? '')}
        </Txt>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={c.ink3} />
      </Pressable>
      {note ? (
        <Txt variant="small" style={{ marginTop: 4 }}>
          {note}
        </Txt>
      ) : null}
      <Modal visible={open} transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
        <Pressable style={s.backdrop} onPress={close} accessibilityLabel={label} accessibilityRole="button" />
        <View style={[s.list, listStyle]} accessibilityViewIsModal>
          <ScrollView keyboardShouldPersistTaps="handled">
            {options.map((o) => {
              const on = o.value === value;
              return (
                <Pressable
                  key={o.value}
                  onPress={() => {
                    setOpen(false);
                    if (!on) onChange(o.value);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={({ pressed }) => [s.option, (on || pressed) && { backgroundColor: c.brandTint }]}
                >
                  <Txt variant="body" color={on ? c.brand : c.ink} numberOfLines={2}>
                    {o.label}
                  </Txt>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
