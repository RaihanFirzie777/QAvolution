// src/components/Breadcrumb.tsx
// Phase 9 Requirement 65: info navigasi "Langkah > Langkah > ...". Langkah dengan onPress bisa
// ditekan dan memanggil aksinya. Langkah tanpa onPress hanya teks.
import React from 'react';
import { Pressable, View } from 'react-native';

import { makeStyles, useTheme } from '../theme/ThemeProvider';
import type { BreadcrumbStep } from '../utils/breadcrumbSteps';
import { Txt } from './ui';

export type BreadcrumbProps = {
  steps: readonly BreadcrumbStep[];
};

const useStyles = makeStyles(() => ({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  hit: { paddingVertical: 4 },
  link: { textDecorationLine: 'underline' },
}));

export default function Breadcrumb({ steps }: BreadcrumbProps) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <View style={s.wrap}>
      {steps.map((step, i) => (
        <React.Fragment key={i}>
          {i > 0 ? <Txt variant="small" color={c.ink3}>{' > '}</Txt> : null}
          {step.onPress ? (
            <Pressable
              onPress={step.onPress}
              accessibilityRole="button"
              accessibilityLabel={step.label}
              style={s.hit}
            >
              <Txt variant="small" color={c.ink2} style={s.link}>
                {step.label}
              </Txt>
            </Pressable>
          ) : (
            <Txt variant="small" color={c.ink3}>
              {step.label}
            </Txt>
          )}
        </React.Fragment>
      ))}
    </View>
  );
}
