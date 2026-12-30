// src/components/useSheetAnimation.ts
// Phase 13 Part 2 (Requirement 88): animasi bottom sheet. Modal dipasang tanpa animasi bawaan; backdrop muncul dengan
// fade (opacity) dan hanya sheet yang naik dari bawah (translateY). Saat `visible` menjadi false, animasi tutup
// berjalan dulu, lalu `mounted` false sehingga Modal dan isinya dilepas. Reduce Motion: durasi 0.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';

export const SHEET_OPEN_MS = 240;
export const SHEET_CLOSE_MS = 180;

export type SheetAnimation = {
  /** Modal dan isi dipasang selama true (termasuk selama animasi tutup). */
  mounted: boolean;
  /** 0 tertutup, 1 terbuka. Dipakai untuk opacity backdrop dan translateY sheet. */
  progress: Animated.Value;
};

export function useSheetAnimation(visible: boolean): SheetAnimation {
  const [mounted, setMounted] = useState(visible);
  const progress = useRef(new Animated.Value(0)).current;
  const reduceRef = useRef(false);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => {
        if (alive) reduceRef.current = reduce === true;
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);

  useEffect(() => {
    if (!mounted) return undefined;
    const reduce = reduceRef.current;
    const anim = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: reduce ? 0 : visible ? SHEET_OPEN_MS : SHEET_CLOSE_MS,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
    return () => anim.stop();
  }, [visible, mounted, progress]);

  return { mounted, progress };
}
