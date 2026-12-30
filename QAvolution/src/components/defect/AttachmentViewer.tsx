// Requirement 29.3 dan 29.5: penampil gambar lampiran layar penuh (modal edge-to-edge, latar gelap).
// Hanya satu gambar penuh yang dimuat (satu <Image> dengan uri aktif). SafeAreaProvider sendiri di dalam
// Modal karena jendela Modal terpisah dari jendela utama.
import React, { useEffect, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../../i18n/I18nProvider';
import { useBackClosable } from '../../navigation/OverlayStack';
import { font } from '../../theme/palette';

export type AttachmentViewerProps = {
  visible: boolean;
  uri: string | null;
  // Hanya untuk accessibilityLabel gambar; tidak pernah dirender sebagai teks.
  name?: string;
  onClose: () => void;
};

// Selalu gelap di mode terang maupun gelap agar gambar terlihat jelas.
const BACKDROP = 'rgba(6,27,58,0.96)';
const ERROR_COLOR = '#F97066';

function BackGuard({ onBack }: { onBack: () => void }) {
  useBackClosable(true, onBack);
  return null;
}

function ViewerBody({ uri, name, onClose }: Omit<AttachmentViewerProps, 'visible'>) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [uri]);

  return (
    <View style={styles.backdrop}>
      <View style={[styles.body, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        {uri !== null && !failed ? (
          <Image source={{ uri }} style={styles.media} resizeMode="contain" onError={() => setFailed(true)} accessibilityLabel={name} />
        ) : (
          <Text style={styles.error}>{t('defect.detail.attach.noPreview')}</Text>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('defect.detail.attach.close')}
        onPress={onClose}
        hitSlop={8}
        style={[styles.closeBtn, { top: insets.top + 8, right: 12 + insets.right }]}
      >
        <Ionicons name="close" size={28} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

export default function AttachmentViewer({ visible, uri, name, onClose }: AttachmentViewerProps) {
  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={onClose}>
      {visible ? <BackGuard onBack={onClose} /> : null}
      <SafeAreaProvider>{visible ? <ViewerBody uri={uri} name={name} onClose={onClose} /> : null}</SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: BACKDROP },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  media: { width: '100%', flex: 1 },
  error: { color: ERROR_COLOR, fontFamily: font.regular, fontSize: 15, textAlign: 'center' },
  closeBtn: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
    zIndex: 10,
    elevation: 10,
  },
});
