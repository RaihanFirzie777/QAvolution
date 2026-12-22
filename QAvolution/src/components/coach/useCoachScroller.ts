// Mendaftarkan ScrollView layar ke coachmark agar sasaran di luar layar bisa digulir ke area terlihat.
// Pakai: const coachScroll = useCoachScroller('history'); <Content {...coachScroll}>.
import { useCallback, useEffect, useRef, type ComponentProps, type Ref } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native';

import type { CoachViewport } from '../../utils/coachmark';
import { useCoachmark } from './CoachmarkProvider';

/** Tipe instance ScrollView (di RN 0.8x `ScrollView` adalah nilai komponen, bukan tipe instance). */
type ScrollInstance = ComponentProps<typeof ScrollView> extends { ref?: Ref<infer T> } ? T : never;

/** `menu` = id menu tab, atau screenScope(id) untuk layar baru dengan tur mini. */
export function useCoachScroller(menu: string) {
  const { registerScroller } = useCoachmark();
  const scrollRef = useRef<ScrollInstance>(null);
  const offsetRef = useRef(0);

  useEffect(
    () =>
      registerScroller(
        menu,
        (y) => scrollRef.current?.scrollTo({ y, animated: true }),
        () => offsetRef.current,
        // Batas area gulir di jendela: atasnya tepat di bawah AppBar, bawahnya di atas tab bar.
        () =>
          new Promise<CoachViewport | null>((resolve) => {
            const node = scrollRef.current;
            if (!node) {
              resolve(null);
              return;
            }
            try {
              node.measureInWindow((_x, y, _w, h) => resolve(Number.isFinite(y) && Number.isFinite(h) && h > 0 ? { top: y, bottom: y + h } : null));
            } catch {
              resolve(null);
            }
          }),
      ),
    [menu, registerScroller],
  );

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offsetRef.current = e.nativeEvent.contentOffset.y;
  }, []);

  return { scrollRef, onScroll, scrollEventThrottle: 16 };
}
