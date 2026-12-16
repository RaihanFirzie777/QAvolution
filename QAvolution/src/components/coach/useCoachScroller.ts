// Mendaftarkan ScrollView layar ke coachmark agar sasaran di luar layar bisa digulir ke area terlihat.
// Pakai: const coachScroll = useCoachScroller('history'); <Content {...coachScroll}>.
import { useCallback, useEffect, useRef, type ComponentProps, type Ref } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native';

import type { CoachMenu } from '../../utils/coachmark';
import { useCoachmark } from './CoachmarkProvider';

/** Tipe instance ScrollView (di RN 0.8x `ScrollView` adalah nilai komponen, bukan tipe instance). */
type ScrollInstance = ComponentProps<typeof ScrollView> extends { ref?: Ref<infer T> } ? T : never;

export function useCoachScroller(menu: CoachMenu) {
  const { registerScroller } = useCoachmark();
  const scrollRef = useRef<ScrollInstance>(null);
  const offsetRef = useRef(0);

  useEffect(
    () =>
      registerScroller(
        menu,
        (y) => scrollRef.current?.scrollTo({ y, animated: true }),
        () => offsetRef.current,
      ),
    [menu, registerScroller],
  );

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offsetRef.current = e.nativeEvent.contentOffset.y;
  }, []);

  return { scrollRef, onScroll, scrollEventThrottle: 16 };
}
