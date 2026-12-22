import React from 'react';
import { Modal, View } from 'react-native';

import { Button, Txt } from './ui';
import { useI18n } from '../i18n/I18nProvider';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';

// Dialog konfirmasi di tengah layar sebelum "Update and Send All" (Requirement 108).
// Hanya judul, satu pertanyaan, dan dua tombol. Tidak tertutup lewat sentuhan di luar kartu;
// back sistem sama dengan Batal.

export type SendAllConfirmDialogProps = {
  visible: boolean;
  /** Jumlah TC yang akan dikirim (hasil sendAllTargets); tampil di pertanyaan. */
  count: number;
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

export default function SendAllConfirmDialog({ visible, count, onConfirm, onCancel }: SendAllConfirmDialogProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();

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
          <Txt variant="title" accessibilityRole="header">
            {t('sc.sendAll.title')}
          </Txt>
          <Txt variant="body" color={c.ink}>
            {t('sc.sendAll.question', { n: count })}
          </Txt>
          <View style={s.btnRow}>
            <Button label={t('sc.sendAll.cancel')} variant="secondary" onPress={onCancel} style={s.flex} />
            <Button label={t('sc.sendAll.confirm')} onPress={onConfirm} style={s.flex} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
