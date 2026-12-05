import React, { useEffect } from 'react';
import { Modal, View } from 'react-native';
import { Button, Txt } from './ui';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';
import { haptic } from '../utils/haptics';

// Dialog konfirmasi logout pada Dashboard (Phase 7, Requirement 9).
// Saat busy, tombol Logout dan Batal nonaktif, sehingga logout kedua tidak bisa dikirim
// selama Logout_Flow berjalan (Requirement 9.8). Back sistem diabaikan saat busy.

export type LogoutDialogProps = {
  visible: boolean;
  busy: boolean;
  onLogout: () => void;
  onCancel: () => void;
};

export default function LogoutDialog({ visible, busy, onLogout, onCancel }: LogoutDialogProps) {
  const { t } = useI18n();
  const { c } = useTheme();

  useEffect(() => {
    if (visible) haptic.warning();
  }, [visible]);

  function handleRequestClose() {
    if (!busy) onCancel();
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleRequestClose}
    >
      <View style={{ flex: 1, justifyContent: 'center', padding: 20, backgroundColor: c.overlay }}>
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: c.surface,
            borderColor: c.line,
            borderWidth: 1,
            borderRadius: radius.xl,
            padding: 20,
            gap: 8,
          }}
        >
          <Txt variant="h2" accessibilityRole="header">
            {t('logout.title')}
          </Txt>
          <Txt variant="sub">{t('logout.message')}</Txt>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <Button
              style={{ flex: 1 }}
              variant="secondary"
              label={t('logout.cancel')}
              onPress={onCancel}
              disabled={busy}
            />
            <Button
              style={{ flex: 1 }}
              variant="danger"
              label={t('logout.confirm')}
              accessibilityLabel={t('logout.confirmA11y')}
              onPress={onLogout}
              disabled={busy}
              loading={busy}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}
