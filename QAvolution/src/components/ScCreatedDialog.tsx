import React, { useEffect } from 'react';
import { Modal, View } from 'react-native';
import { Button, Txt } from './ui';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';
import { haptic } from '../utils/haptics';

// Pilihan setelah halaman SC berhasil dibuat (Phase 9, Requirement 24).
// "Tetap di update status TC" hanya menutup dialog. "Buka produk" memanggil onOpenProduct.
// Back sistem memanggil onBack bila diisi (Req 67.1: back setelah generate ke Dashboard),
// jika tidak, memakai onStay. Dialog ini dipasang sekali per pembuatan SC.

export type ScCreatedDialogProps = {
  visible: boolean;
  onStay: () => void;
  onOpenProduct: () => void;
  /** Back sistem (Android). Default: onStay. */
  onBack?: () => void;
};

export default function ScCreatedDialog({ visible, onStay, onOpenProduct, onBack }: ScCreatedDialogProps) {
  const { t } = useI18n();
  const { c } = useTheme();

  useEffect(() => {
    if (visible) haptic.success();
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onBack ?? onStay}>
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
            {t('sc.choice.title')}
          </Txt>
          <Txt variant="sub">{t('sc.choice.message')}</Txt>
          <View style={{ gap: 10, marginTop: 12 }}>
            <Button variant="secondary" label={t('sc.choice.stay')} onPress={onStay} />
            <Button label={t('sc.choice.openProduct')} onPress={onOpenProduct} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
