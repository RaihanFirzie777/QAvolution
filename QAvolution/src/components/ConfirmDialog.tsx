import React, { useEffect } from 'react';
import { Modal, View } from 'react-native';

import { Button, Txt } from './ui';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';
import { haptic } from '../utils/haptics';
import type { ConfirmTone } from '../utils/confirmDialog';

// Dialog konfirmasi generik di tengah layar (Phase 10 task 56.1, Requirement 54.1, 54.2, 54.4, asumsi A47).
// Struktur sama dengan SendAllConfirmDialog dan HapusDialog. Tidak tertutup lewat sentuhan di luar kartu;
// back sistem sama dengan Batal dan diabaikan saat busy.

export type ConfirmDialogProps = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  tone?: ConfirmTone;
  busy?: boolean;
  onConfirm: () => void;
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
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  flex: { flex: 1 },
}));

export default function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = 'default',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { c } = useTheme();
  const s = useStyles();
  const danger = tone === 'danger';

  useEffect(() => {
    if (visible && danger) haptic.warning();
  }, [visible, danger]);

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
          <View style={s.btnRow}>
            <Button label={cancelLabel} variant="secondary" onPress={onCancel} disabled={busy} style={s.flex} />
            <Button
              label={confirmLabel}
              variant={danger ? 'danger' : 'primary'}
              onPress={onConfirm}
              loading={busy}
              style={s.flex}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}
