import React from 'react';
import { Modal, View } from 'react-native';

import { Button, Txt } from './ui';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';

// Dialog pilihan di tengah layar dengan lebih dari satu aksi plus Batal (Phase 11 task 6.1, Requirement 2.2).
// Gaya sama dengan ConfirmDialog (yang hanya punya satu aksi). Tombol aksi ditumpuk agar label panjang muat.
// Tidak tertutup lewat sentuhan di luar kartu; back sistem sama dengan Batal dan diabaikan saat busy.

export type ChoiceOption = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
};

export type ChoiceDialogProps = {
  visible: boolean;
  title: string;
  message: string;
  options: ChoiceOption[];
  cancelLabel: string;
  busy?: boolean;
  onCancel: () => void;
};

const useStyles = makeStyles((c) => ({
  overlay: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: c.overlay },
  sheet: {
    backgroundColor: c.surface,
    borderColor: c.line,
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: 20,
    gap: 10,
  },
  actions: { gap: 10, marginTop: 8 },
}));

export default function ChoiceDialog({
  visible,
  title,
  message,
  options,
  cancelLabel,
  busy = false,
  onCancel,
}: ChoiceDialogProps) {
  const { c } = useTheme();
  const s = useStyles();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (!busy) onCancel();
      }}
    >
      <View style={s.overlay}>
        <View style={s.sheet} accessibilityViewIsModal>
          <Txt variant="title" accessibilityRole="header">
            {title}
          </Txt>
          <Txt variant="body" color={c.ink}>
            {message}
          </Txt>
          <View style={s.actions}>
            {options.map((o) => (
              <Button
                key={o.label}
                label={o.label}
                variant={o.variant ?? 'primary'}
                onPress={o.onPress}
                disabled={busy}
              />
            ))}
            <Button label={cancelLabel} variant="secondary" onPress={onCancel} disabled={busy} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
