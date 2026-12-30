// Phase 10 (task 35.2): menu ⋮ baris tabel yang dipakai bersama tabel tiket Jira dan tabel draft.
// `TicketRowMenu` adalah menu mengambang (Modal transparan, ditutup oleh ketukan di luar dan back sistem);
// `TicketRowMenuButton` menggabungkan tombol ⋮ dan menu itu untuk satu baris. Subset aksi lewat `actions`.
import React, { useCallback, useRef, useState } from 'react';
import { Modal, Pressable, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useI18n } from '../../i18n/I18nProvider';
import { useBackClosable } from '../../navigation/OverlayStack';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import {
  MENU_ITEM_HEIGHT,
  MENU_WIDTH,
  TICKET_ACTIONS,
  menuPosition,
  ticketActionLabelKey,
  type MenuAnchor,
  type TicketAction,
} from '../../utils/defectTableActions';
import { Txt } from '../ui';

export type TicketRowMenuProps = {
  visible: boolean;
  /** Posisi tombol di jendela; null: menu di tengah layar. */
  anchor: MenuAnchor | null;
  onClose: () => void;
  onSelect: (action: TicketAction) => void;
  /** Aksi yang ditampilkan, berurutan. Bawaan: Lihat, Update, Hapus. */
  actions?: readonly TicketAction[];
  /** Teks pengganti per aksi. Kosong: teks i18n bawaan. */
  labels?: Partial<Record<TicketAction, string>>;
};

const useStyles = makeStyles((c) => ({
  actionBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1 },
  menu: {
    position: 'absolute',
    width: MENU_WIDTH,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 12,
    backgroundColor: c.surface,
    overflow: 'hidden',
  },
  menuItem: { height: MENU_ITEM_HEIGHT, paddingHorizontal: 14, justifyContent: 'center' },
}));

export function TicketRowMenu({ visible, anchor, onClose, onSelect, actions = TICKET_ACTIONS, labels }: TicketRowMenuProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const win = useWindowDimensions();
  useBackClosable(visible, onClose);
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('defect.table.rowsPerPage')} />
      {visible ? (
        <View
          style={[
            s.menu,
            anchor
              ? menuPosition(anchor, win, actions.length)
              : { top: win.height / 2 - 66, left: (win.width - MENU_WIDTH) / 2 },
          ]}
          accessibilityViewIsModal
        >
          {actions.map((a) => (
            <Pressable
              key={a}
              onPress={() => onSelect(a)}
              accessibilityRole="menuitem"
              style={({ pressed }) => [s.menuItem, pressed && { backgroundColor: c.brandTint }]}
            >
              <Txt variant="body" color={a === 'delete' ? c.danger : c.ink}>
                {labels?.[a] ?? t(ticketActionLabelKey(a))}
              </Txt>
            </Pressable>
          ))}
        </View>
      ) : null}
    </Modal>
  );
}

export type TicketRowMenuButtonProps = {
  accessibilityLabel: string;
  onSelect: (action: TicketAction) => void;
  disabled?: boolean;
  actions?: readonly TicketAction[];
  labels?: Partial<Record<TicketAction, string>>;
};

/** Tombol ⋮ satu baris beserta menunya. Menu ditutup sebelum `onSelect` dipanggil. */
export default function TicketRowMenuButton({ accessibilityLabel, onSelect, disabled = false, actions, labels }: TicketRowMenuButtonProps) {
  const { c } = useTheme();
  const s = useStyles();
  const ref = useRef<React.ElementRef<typeof Pressable>>(null);
  const [menu, setMenu] = useState<{ anchor: MenuAnchor | null } | null>(null);
  const close = useCallback(() => setMenu(null), []);
  const open = () => {
    const node = ref.current;
    if (node === null) return setMenu({ anchor: null });
    node.measureInWindow((x, y, width, height) =>
      setMenu({ anchor: Number.isFinite(x + y + width + height) && width > 0 ? { x, y, width, height } : null }),
    );
  };
  const pick = (action: TicketAction) => {
    setMenu(null);
    onSelect(action);
  };
  return (
    <>
      <Pressable
        ref={ref}
        collapsable={false}
        onPress={open}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled }}
        style={[s.actionBtn, disabled && { opacity: 0.4 }]}
      >
        <Ionicons name="ellipsis-vertical" size={20} color={c.ink2} />
      </Pressable>
      <TicketRowMenu visible={menu !== null} anchor={menu?.anchor ?? null} onClose={close} onSelect={pick} actions={actions} labels={labels} />
    </>
  );
}
