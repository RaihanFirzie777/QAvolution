import React, { useEffect } from 'react';
import { Modal, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Button, Txt } from './ui';
import { useI18n } from '../i18n/I18nProvider';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';
import { haptic } from '../utils/haptics';

// Dialog konfirmasi sebelum data scenario dihapus (Phase 7, Requirement 13.2, 14.2).
// Tombol "Hapus" dan "Batal" nonaktif saat busy, agar penghapusan tidak terkirim dua kali.

export type HapusDialogProps = {
  visible: boolean;
  title: string;
  message: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export const HAPUS_WARNING = 'Tindakan ini tidak dapat dibatalkan.';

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
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  flex: { flex: 1 },
}));

export default function HapusDialog({
  visible,
  title,
  message,
  busy,
  onConfirm,
  onCancel,
}: HapusDialogProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();

  useEffect(() => {
    if (visible) haptic.warning();
  }, [visible]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <View style={s.overlay}>
        <View style={s.sheet} accessibilityViewIsModal>
          <View style={s.header}>
            <Ionicons name="trash-outline" size={18} color={c.danger} />
            <Txt variant="title" style={{ flexShrink: 1 }} accessibilityRole="header">
              {title}
            </Txt>
          </View>

          <Txt variant="body" color={c.ink}>
            {message}
          </Txt>
          <Txt variant="sub" color={c.danger}>
            {t('cmp.del.warning')}
          </Txt>

          <View style={s.btnRow}>
            <Button
              label={t('common.cancel')}
              variant="secondary"
              onPress={onCancel}
              disabled={busy}
              style={s.flex}
            />
            <Button
              label={t('common.delete')}
              variant="danger"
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
