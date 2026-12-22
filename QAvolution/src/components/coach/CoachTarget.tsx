// Pembungkus elemen sasaran coachmark. Tidak mengubah layout anak selain style opsional.
// collapsable={false} menjaga View tetap ada di Android agar measureInWindow bisa dipakai.
import React, { useEffect, useRef } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useCoachmark, type CoachNode } from './CoachmarkProvider';

type Props = { id: string; style?: StyleProp<ViewStyle>; children?: React.ReactNode };

export default function CoachTarget({ id, style, children }: Props) {
  const { registerTarget } = useCoachmark();
  const ref = useRef<CoachNode | null>(null);

  useEffect(() => registerTarget(id, ref), [id, registerTarget]);

  return (
    <View collapsable={false} ref={ref} style={style}>
      {children}
    </View>
  );
}
