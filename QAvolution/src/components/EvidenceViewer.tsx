import React, { useEffect, useState } from 'react';
import { Image, Modal, Platform, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { font } from '../theme/palette';
import { useI18n } from '../i18n/I18nProvider';
import type { EvidenceItem } from '../types/scenario';

type Props = {
  /** Evidence yang dibuka; null menutup viewer. */
  item: EvidenceItem | null;
  onClose: () => void;
};

// Penampil gambar selalu berlatar gelap (di mode terang maupun gelap) agar foto terlihat jelas.
const BACKDROP = 'rgba(6,27,58,0.96)';
const ERROR_COLOR = '#F97066';

export default function EvidenceViewer({ item, onClose }: Props) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [imageFailed, setImageFailed] = useState(false);
  // Di dalam Modal translucent, inset atas bisa 0 pada Android; pakai tinggi status bar sebagai cadangan.
  const topInset = insets.top > 0 ? insets.top : Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0;
  const verticalPad = Math.max(topInset, insets.bottom) + 56;

  useEffect(() => {
    setImageFailed(false);
  }, [item?.id]);

  return (
    <Modal
      visible={item !== null}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={onClose}
    >
      {/* Padding vertikal simetris agar gambar tepat di tengah; ikon tutup bersifat absolut. */}
      <View style={styles.backdrop}>
        <View style={[styles.body, { paddingVertical: verticalPad }]}>
          {item === null ? null : item.type === 'image' && !imageFailed ? (
            <Image
              source={{ uri: item.uri }}
              style={styles.media}
              resizeMode="contain"
              onError={() => setImageFailed(true)}
              accessibilityLabel={t('cmp.viewer.imageA11y', { device: item.device })}
            />
          ) : (
            <View style={styles.center}>
              <Text style={styles.error}>{t('cmp.ev.missing')}</Text>
            </View>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('cmp.viewer.close')}
          onPress={onClose}
          hitSlop={8}
          style={[styles.closeBtn, { top: topInset + 8 }]}
        >
          <Ionicons name="close" size={28} color="#FFFFFF" />
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: BACKDROP },
  body: { flex: 1, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  media: { flex: 1, width: '100%' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  error: { color: ERROR_COLOR, fontFamily: font.regular, fontSize: 15, textAlign: 'center' },
  closeBtn: {
    position: 'absolute',
    right: 12,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
    zIndex: 10,
    elevation: 10,
  },
});
