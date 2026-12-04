import React, { useEffect, useState } from 'react';
import { Image, Linking, Modal, StyleSheet, Text, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Button } from './ui';
import { font } from '../theme/palette';
import { useI18n } from '../i18n/I18nProvider';
import { formatDeviceInfo } from '../services/deviceInfo';
import type { EvidenceItem } from '../types/scenario';

type Props = {
  /** Evidence yang dibuka; null menutup viewer. */
  item: EvidenceItem | null;
  onClose: () => void;
};

// Penampil media selalu berlatar gelap (di mode terang maupun gelap) agar foto/video terlihat jelas.
const BACKDROP = 'rgba(6,27,58,0.96)';
const ERROR_COLOR = '#F97066';

function VideoBody({ uri }: { uri: string }) {
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
  });

  useEffect(() => {
    const sub = player.addListener('statusChange', ({ status }) => {
      if (status === 'error') setFailed(true);
    });
    return () => sub.remove();
  }, [player]);

  if (failed) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{t('cmp.viewer.videoError')}</Text>
        <Button
          variant="secondary"
          label={t('cmp.viewer.openOther')}
          accessibilityLabel={t('cmp.viewer.openOtherA11y')}
          onPress={() => {
            Linking.openURL(uri).catch(() => setOpenFailed(true));
          }}
        />
        {openFailed ? <Text style={styles.error}>{t('cmp.viewer.videoError')}</Text> : null}
      </View>
    );
  }

  return <VideoView player={player} style={styles.media} nativeControls contentFit="contain" />;
}

export default function EvidenceViewer({ item, onClose }: Props) {
  const { t } = useI18n();
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [item?.id]);

  return (
    <Modal visible={item !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.body}>
          {item === null ? null : item.type === 'image' ? (
            imageFailed ? (
              <View style={styles.center}>
                <Text style={styles.error}>{t('cmp.ev.missing')}</Text>
              </View>
            ) : (
              <Image
                source={{ uri: item.uri }}
                style={styles.media}
                resizeMode="contain"
                onError={() => setImageFailed(true)}
                accessibilityLabel={t('cmp.viewer.imageA11y', { device: item.device })}
              />
            )
          ) : (
            <VideoBody key={item.id} uri={item.uri} />
          )}
        </View>
        {item && formatDeviceInfo(item.deviceInfo) !== '' ? (
          <Text style={styles.info}>{t('cmp.viewer.deviceInfo', { info: formatDeviceInfo(item.deviceInfo) })}</Text>
        ) : null}
        <Button variant="secondary" label={t('common.close')} onPress={onClose} style={{ alignSelf: 'center', minWidth: 140 }} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: BACKDROP, padding: 16, paddingBottom: 32, justifyContent: 'center' },
  body: { flex: 1, marginBottom: 12 },
  media: { flex: 1, width: '100%' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  error: { color: ERROR_COLOR, fontFamily: font.regular, fontSize: 15, textAlign: 'center' },
  info: { color: '#B4C3D6', fontFamily: font.mono, fontSize: 12, textAlign: 'center', marginBottom: 12 },
});
