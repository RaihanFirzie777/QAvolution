// Lapisan tur coachmark (Phase 10, Requirements 42 dan 43). View absolut di jendela utama (tanpa Modal)
// agar satu ruang koordinat dengan measureInWindow sasaran. Latar redup dibuat dari empat panel di
// sekeliling sasaran sehingga sorotan tembus tanpa mask. Ketukan di latar hanya ditelan. Back sistem
// (BackHandler) melewati tur.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '../../i18n/I18nProvider';
import { radius } from '../../theme/palette';
import { useTheme } from '../../theme/ThemeProvider';
import {
  highlightRect,
  isLastStep,
  placeCard,
  stepLabelVars,
  toLocalRect,
  type CoachCardSize,
  type CoachStep,
  type Rect,
} from '../../utils/coachmark';
import { Button, TextButton, Txt } from '../ui';

export const COACH_BACKDROP = 'rgba(0,0,0,0.65)';
const SCROLL_SETTLE_MS = 150;
const CARD_MAX_WIDTH = 360;
const HIGHLIGHT_PAD = 6;

export type CoachmarkOverlayProps = {
  menu: string;
  steps: CoachStep[];
  index: number;
  measureTarget: (id: string) => Promise<Rect | null>;
  scrollIntoView: (menu: string, targetId: string) => Promise<void>;
  onNext: () => void;
  onSkip: () => void;
};

/**
 * Dirender sebagai View absolut di jendela utama (tanpa Modal). Posisi lapisan sendiri diukur dan
 * dikurangkan (toLocalRect) agar sorotan tetap tepat di Android edge-to-edge. Back sistem lewat BackHandler.
 */
export default function CoachmarkOverlay(props: CoachmarkOverlayProps) {
  const { onSkip } = props;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onSkip();
      return true;
    });
    return () => sub.remove();
  }, [onSkip]);
  return <OverlayBody {...props} />;
}

function OverlayBody({ menu, steps, index, measureTarget, scrollIntoView, onNext, onSkip }: CoachmarkOverlayProps) {
  const { c } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const dims = useWindowDimensions();
  const rootRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const [layoutSize, setLayoutSize] = useState<{ width: number; height: number } | null>(null);
  const width = layoutSize?.width ?? dims.width;
  const height = layoutSize?.height ?? dims.height;
  const step = steps[index];
  const count = steps.length;
  const last = isLastStep(index, count);

  // undefined = sedang mengukur, null = tanpa sorotan (kartu di tengah).
  const [target, setTarget] = useState<Rect | null | undefined>(undefined);
  const [cardSize, setCardSize] = useState<CoachCardSize | null>(null);

  const title = step ? t(step.titleKey) : '';

  const measureOrigin = useCallback(
    () =>
      new Promise<{ x: number; y: number } | null>((resolve) => {
        const node = rootRef.current;
        if (!node) {
          resolve(null);
          return;
        }
        try {
          node.measureInWindow((x, y) => resolve(Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null));
        } catch {
          resolve(null);
        }
      }),
    [],
  );

  useEffect(() => {
    if (!step) return undefined;
    let cancelled = false;
    setTarget(undefined);
    const run = async () => {
      if (step.targetId === null) {
        if (!cancelled) setTarget(null);
        return;
      }
      if (step.scroll) {
        await scrollIntoView(menu, step.targetId);
        await new Promise<void>((resolve) => setTimeout(resolve, SCROLL_SETTLE_MS));
      }
      const rect = await measureTarget(step.targetId);
      const origin = await measureOrigin();
      if (!cancelled) setTarget(rect ? toLocalRect(rect, origin) : null);
    };
    run().catch(() => {
      if (!cancelled) setTarget(null);
    });
    return () => {
      cancelled = true;
    };
  }, [step, menu, measureTarget, measureOrigin, scrollIntoView]);

  useEffect(() => {
    if (title) AccessibilityInfo.announceForAccessibility(title);
  }, [title]);

  const win = useMemo(
    () => ({ width, height, top: insets.top, bottom: height - insets.bottom }),
    [width, height, insets.top, insets.bottom],
  );
  const cardWidth = Math.min(CARD_MAX_WIDTH, Math.max(0, width - 32));
  const size: CoachCardSize = cardSize ?? { width: cardWidth, height: 180 };
  const place = placeCard(target ?? null, win, { width: cardWidth, height: size.height });
  const hole = target ? highlightRect(target, win, HIGHLIGHT_PAD) : null;

  const onCardLayout = useCallback((e: { nativeEvent: { layout: { width: number; height: number } } }) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setCardSize((prev) => (prev && prev.width === w && prev.height === h ? prev : { width: w, height: h }));
  }, []);

  if (!step) return null;

  return (
    <View
      ref={rootRef}
      collapsable={false}
      style={styles.root}
      testID="coach-overlay"
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        setLayoutSize((prev) => (prev && prev.width === w && prev.height === h ? prev : { width: w, height: h }));
      }}
    >
      {hole ? (
        <>
          <View style={[styles.panel, { backgroundColor: COACH_BACKDROP, top: 0, left: 0, right: 0, height: hole.y }]} />
          <View
            style={[
              styles.panel,
              { backgroundColor: COACH_BACKDROP, top: hole.y + hole.height, left: 0, right: 0, bottom: 0 },
            ]}
          />
          <View
            style={[
              styles.panel,
              { backgroundColor: COACH_BACKDROP, top: hole.y, left: 0, width: hole.x, height: hole.height },
            ]}
          />
          <View
            style={[
              styles.panel,
              { backgroundColor: COACH_BACKDROP, top: hole.y, left: hole.x + hole.width, right: 0, height: hole.height },
            ]}
          />
          <View
            pointerEvents="none"
            style={[
              styles.ring,
              { top: hole.y, left: hole.x, width: hole.width, height: hole.height, borderColor: c.brand },
            ]}
          />
        </>
      ) : (
        <View style={[styles.panel, StyleSheet.absoluteFill, { backgroundColor: COACH_BACKDROP }]} />
      )}

      <View
        accessibilityViewIsModal
        onLayout={onCardLayout}
        style={[
          styles.card,
          {
            top: place.top,
            left: place.left,
            width: cardWidth,
            backgroundColor: c.surface,
            borderColor: c.line,
            opacity: target === undefined || cardSize === null ? 0 : 1,
          },
        ]}
      >
        <Txt variant="title" accessibilityRole="header">
          {title}
        </Txt>
        <Txt variant="sub">{t(step.bodyKey)}</Txt>
        <View style={styles.footer}>
          <View style={styles.footerSide}>
            {last ? null : <TextButton label={t('coach.skip')} tone="muted" onPress={onSkip} />}
          </View>
          <Txt variant="small">{t('coach.stepOf', stepLabelVars(index, count))}</Txt>
          <View style={[styles.footerSide, { alignItems: 'flex-end' }]}>
            <Button size="sm" label={last ? t('coach.done') : t('coach.next')} onPress={onNext} />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 9999, elevation: 9999 },
  panel: { position: 'absolute' },
  ring: { position: 'absolute', borderWidth: 2, borderRadius: radius.md },
  card: { position: 'absolute', borderWidth: 1, borderRadius: radius.lg, padding: 16, gap: 8 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  footerSide: { flex: 1, alignItems: 'flex-start' },
});
