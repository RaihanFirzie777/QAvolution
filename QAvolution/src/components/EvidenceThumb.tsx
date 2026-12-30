import React, { useEffect, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { TextButton, Txt } from './ui';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { font, radius } from '../theme/palette';
import { useI18n } from '../i18n/I18nProvider';
import type { EvidenceItem } from '../types/scenario';

type Props = {
  item: EvidenceItem;
  /** Dicek lewat prop agar komponen tidak mengimpor service file. */
  exists: (uri: string) => Promise<boolean>;
  onPress?: () => void;
  onRemove?: () => void;
  /** Ditampilkan selama run belum dikonfirmasi. */
  onChangeDevice?: () => void;
  /** Buka penanda (lingkaran/kotak/panah/coret). Hanya untuk foto. */
  onAnnotate?: () => void;
};

export default function EvidenceThumb({ item, exists, onPress, onRemove, onChangeDevice, onAnnotate }: Props) {
  const { c } = useTheme();
  const { t } = useI18n();
  const s = useStyles();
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
  const kind = item.type === 'image' ? t('cmp.ev.photo') : t('cmp.ev.video');

  return (
    <View style={s.wrap}>
      <Pressable
        onPress={onPress}
        disabled={notFound || !onPress}
        accessibilityRole="imagebutton"
        accessibilityLabel={notFound ? t('cmp.ev.missing') : t('cmp.ev.a11y', { kind, device: item.device })}
        accessibilityState={{ disabled: notFound || !onPress }}
        style={({ pressed }) => [s.tile, notFound && s.tileMissing, pressed && { opacity: 0.85 }]}
      >
        {notFound ? (
          <View style={s.center}>
            <Ionicons name="alert-circle-outline" size={20} color={c.danger} />
            <Text style={s.missing}>{t('cmp.ev.missing')}</Text>
          </View>
        ) : item.type === 'image' ? (
          <Image source={{ uri: item.uri }} style={s.image} onError={() => setImageFailed(true)} />
        ) : (
          <View style={s.center}>
            <Ionicons name="play-circle-outline" size={32} color={c.brand} />
            <Txt variant="small">{t('cmp.ev.video')}</Txt>
          </View>
        )}
      </Pressable>
      {item.annotatedFrom ? <Text style={s.annotated}>{t('cmp.ev.annotated')}</Text> : null}
      {item.partial === true ? (
        <Text style={s.partial} accessibilityLabel={t('cmp.ev.partialA11y')}>
          {t('cmp.ev.partial')}
        </Text>
      ) : null}
      <Text style={s.device} numberOfLines={1}>
        {item.device}
      </Text>
      {onAnnotate && item.type === 'image' && !notFound ? (
        <TextButton
          label={t('cmp.ev.annotate')}
          icon="brush-outline"
          accessibilityLabel={t('cmp.ev.annotateA11y')}
          onPress={onAnnotate}
        />
      ) : null}
      {onChangeDevice ? (
        <TextButton
          label={t('cmp.ev.changeDevice')}
          accessibilityLabel={t('cmp.ev.changeDeviceA11y', { device: item.device })}
          onPress={onChangeDevice}
        />
      ) : null}
      {onRemove ? (
        <TextButton label={t('cmp.ev.remove')} accessibilityLabel={t('cmp.ev.removeA11y')} tone="danger" onPress={onRemove} />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  wrap: { width: 96, marginRight: 10, marginBottom: 10 },
  tile: {
    width: 96,
    height: 96,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: c.surface2,
    borderColor: c.line,
    borderWidth: 1,
  },
  tileMissing: { backgroundColor: c.dangerBg, borderColor: c.dangerLine },
  image: { width: '100%', height: '100%' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 6, gap: 2 },
  missing: { color: c.danger, fontFamily: font.regular, fontSize: 11, textAlign: 'center' },
  device: { color: c.ink, fontFamily: font.medium, fontSize: 12, marginTop: 4 },
  partial: { color: c.danger, fontFamily: font.semibold, fontSize: 11, marginTop: 4 },
  annotated: { color: c.brand, fontFamily: font.semibold, fontSize: 11, marginTop: 4 },
}));
