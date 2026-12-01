import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../constants/theme';
import type { EvidenceItem } from '../types/scenario';

type Props = {
  item: EvidenceItem;
  /** Dicek lewat prop agar komponen tidak mengimpor service file. */
  exists: (uri: string) => Promise<boolean>;
  onPress?: () => void;
  onRemove?: () => void;
  /** Ditampilkan selama run belum dikonfirmasi. */
  onChangeDevice?: () => void;
};

export default function EvidenceThumb({ item, exists, onPress, onRemove, onChangeDevice }: Props) {
  const [missing, setMissing] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setMissing(false);
    setImageFailed(false);
    exists(item.uri)
      .then((ok) => {
        if (alive && !ok) setMissing(true);
      })
      .catch(() => {
        if (alive) setMissing(true);
      });
    return () => {
      alive = false;
    };
  }, [item.uri, exists]);

  const notFound = missing || (item.type === 'image' && imageFailed);
  const kind = item.type === 'image' ? 'Foto' : 'Video';

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={onPress}
        disabled={notFound || !onPress}
        accessibilityRole="imagebutton"
        accessibilityLabel={notFound ? 'Evidence tidak ditemukan' : `${kind} evidence, perangkat ${item.device}`}
        accessibilityState={{ disabled: notFound || !onPress }}
        style={styles.tile}
      >
        {notFound ? (
          <View style={styles.center}>
            <Ionicons name="alert-circle-outline" size={22} color={colors.danger} />
            <Text style={styles.missing}>Evidence tidak ditemukan</Text>
          </View>
        ) : item.type === 'image' ? (
          <Image source={{ uri: item.uri }} style={styles.image} onError={() => setImageFailed(true)} />
        ) : (
          <View style={styles.center}>
            <Ionicons name="play-circle-outline" size={36} color={colors.accent2} />
            <Text style={styles.videoLabel}>Video</Text>
          </View>
        )}
      </Pressable>
      {item.partial === true ? (
        <Text style={styles.partial} accessibilityLabel="Video parsial">
          Parsial
        </Text>
      ) : null}
      <Text style={styles.device} numberOfLines={1}>
        {item.device}
      </Text>
      {onChangeDevice ? (
        <Pressable
          onPress={onChangeDevice}
          accessibilityRole="button"
          accessibilityLabel={`Ubah perangkat, saat ini ${item.device}`}
          hitSlop={6}
        >
          <Text style={styles.action}>Ubah perangkat</Text>
        </Pressable>
      ) : null}
      {onRemove ? (
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel="Hapus evidence"
          hitSlop={6}
        >
          <Text style={[styles.action, { color: colors.danger }]}>Hapus</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: 104, marginRight: 10, marginBottom: 10 },
  tile: {
    width: 104,
    height: 104,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
  },
  image: { width: '100%', height: '100%' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 6 },
  missing: { color: colors.danger, fontSize: 11, textAlign: 'center', marginTop: 4 },
  videoLabel: { color: colors.muted, fontSize: 12, marginTop: 2 },
  device: { color: colors.text, fontSize: 12, fontWeight: '700', marginTop: 4 },
  partial: { color: colors.danger, fontSize: 11, fontWeight: '700', marginTop: 4 },
  action: { color: colors.accent2, fontSize: 12, marginTop: 2 },
});
