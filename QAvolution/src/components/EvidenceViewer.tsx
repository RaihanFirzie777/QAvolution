import React, { useEffect, useState } from 'react';
import { Image, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { colors } from '../constants/theme';
import type { EvidenceItem } from '../types/scenario';

type Props = {
  /** Evidence yang dibuka; null menutup viewer. */
  item: EvidenceItem | null;
  onClose: () => void;
};

const VIDEO_ERROR = 'Video tidak dapat diputar.';

function VideoBody({ uri }: { uri: string }) {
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
        <Text style={styles.error}>{VIDEO_ERROR}</Text>
        <Pressable
          onPress={() => {
            Linking.openURL(uri).catch(() => setOpenFailed(true));
          }}
          accessibilityRole="button"
          accessibilityLabel="Buka video di aplikasi lain"
          style={styles.linkBtn}
        >
          <Text style={styles.linkText}>Buka di aplikasi lain</Text>
        </Pressable>
        {openFailed ? <Text style={styles.error}>{VIDEO_ERROR}</Text> : null}
      </View>
    );
  }

  return <VideoView player={player} style={styles.media} nativeControls contentFit="contain" />;
}

export default function EvidenceViewer({ item, onClose }: Props) {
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
                <Text style={styles.error}>Evidence tidak ditemukan</Text>
              </View>
            ) : (
              <Image
                source={{ uri: item.uri }}
                style={styles.media}
                resizeMode="contain"
                onError={() => setImageFailed(true)}
                accessibilityLabel={`Evidence perangkat ${item.device}`}
              />
            )
          ) : (
            <VideoBody key={item.id} uri={item.uri} />
          )}
        </View>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Tutup"
          style={styles.close}
        >
          <Text style={styles.closeText}>Tutup</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(6,19,48,0.96)', padding: 16, justifyContent: 'center' },
  body: { flex: 1, marginBottom: 12 },
  media: { flex: 1, width: '100%' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  error: { color: colors.danger, fontSize: 15, textAlign: 'center' },
  linkBtn: {
    borderColor: colors.cardBorder,
    borderWidth: 1,
    backgroundColor: colors.card,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  linkText: { color: colors.accent2, fontWeight: '700' },
  close: {
    alignSelf: 'center',
    minHeight: 44,
    paddingHorizontal: 28,
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
  },
  closeText: { color: colors.text, fontWeight: '700', fontSize: 15 },
});
