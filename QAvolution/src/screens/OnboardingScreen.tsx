// Onboarding pengguna baru (Phase 10, Requirement 40): empat slide manfaat aplikasi sebelum Layar_Login.
// Tampil di setiap pembukaan sampai login pertama berhasil (Requirement 41), digerbang di RootNavigator.
// Layar ini tidak menyimpan penanda; Lewati dan Lanjut ke login hanya memanggil onDone.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, type NativeScrollEvent, type NativeSyntheticEvent, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, TextButton, Txt, type IconName } from '../components/ui';
import { Lockup } from '../components/brand/Brand';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nProvider';
import {
  ONBOARDING_SLIDES,
  clampSlide,
  isLastSlide,
  nextSlide,
  prevSlide,
  primaryLabelKey,
  showSkip,
  slideIndexFromOffset,
} from '../utils/onboarding';

type Props = { onDone: () => void };

const COUNT = ONBOARDING_SLIDES.length;

export default function OnboardingScreen({ onDone }: Props) {
  const { c, isDark } = useTheme();
  const { t } = useI18n();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const goTo = useCallback(
    (i: number) => {
      const target = clampSlide(i, COUNT);
      indexRef.current = target;
      setIndex(target);
      scrollRef.current?.scrollTo({ x: target * width, animated: true });
    },
    [width],
  );

  const onMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = slideIndexFromOffset(e.nativeEvent.contentOffset.x, width, COUNT);
    indexRef.current = i;
    setIndex(i);
  };

  // Back Android: di slide setelah pertama mundur satu slide, di slide pertama biarkan perilaku bawaan.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (indexRef.current > 0) {
        goTo(prevSlide(indexRef.current));
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [goTo]);

  const last = isLastSlide(index, COUNT);

  return (
    <View style={[s.fill, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
      <View style={s.logo}>
        <Lockup height={32} tone={isDark ? 'inverse' : 'brand'} />
      </View>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumEnd}
        style={s.pager}
      >
        {ONBOARDING_SLIDES.map((slide) => (
          <View key={slide.id} style={[s.page, { width }]}>
            <View style={s.circle}>
              <Ionicons name={slide.icon as IconName} size={84} color={c.brand} />
            </View>
            <Txt variant="h1" style={s.center} accessibilityRole="header">
              {t(slide.titleKey)}
            </Txt>
            <Txt variant="body" style={[s.center, s.bodyText]}>
              {t(slide.bodyKey)}
            </Txt>
          </View>
        ))}
      </ScrollView>

      <View
        style={s.dots}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('onboarding.slideOf', { n: index + 1, total: COUNT })}
        accessibilityValue={{ min: 1, max: COUNT, now: index + 1 }}
      >
        {ONBOARDING_SLIDES.map((slide, i) => (
          <View key={slide.id} style={[s.dot, i === index && s.dotActive]} />
        ))}
      </View>

      <View style={s.controls}>
        {last ? (
          <Button label={t(primaryLabelKey(index, COUNT))} onPress={onDone} block />
        ) : (
          <View style={s.row}>
            <View style={s.skip}>{showSkip(index, COUNT) && <TextButton label={t('onboarding.skip')} tone="muted" onPress={onDone} />}</View>
            <Button label={t(primaryLabelKey(index, COUNT))} size="sm" onPress={() => goTo(nextSlide(index, COUNT))} style={s.next} />
          </View>
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  fill: { flex: 1, backgroundColor: c.bg },
  logo: { alignItems: 'center', paddingHorizontal: 24 },
  pager: { flex: 1 },
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 16 },
  circle: {
    width: 184,
    height: 184,
    borderRadius: 92,
    backgroundColor: c.brandTint,
    borderWidth: 1,
    borderColor: c.brandTintLine,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  center: { textAlign: 'center' },
  bodyText: { maxWidth: 360 },
  dots: { flexDirection: 'row', alignSelf: 'center', alignItems: 'center', gap: 8, paddingVertical: 12 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.lineStrong },
  dotActive: { width: 24, backgroundColor: c.brand },
  controls: { paddingHorizontal: 24, width: '100%', maxWidth: 480, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  skip: { minWidth: 96, minHeight: 44, justifyContent: 'center', alignItems: 'flex-start' },
  next: { minWidth: 140, minHeight: 44 },
}));
