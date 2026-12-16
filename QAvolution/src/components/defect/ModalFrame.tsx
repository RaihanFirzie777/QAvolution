// Bingkai layar penuh untuk Modal edge-to-edge (statusBarTranslucent + navigationBarTranslucent).
// SafeAreaProvider sendiri di dalam Modal agar inset status bar dan navigation bar diukur dari jendela Modal
// (jendela Modal terpisah dari jendela utama). AppBar memakai inset atas; padding bawah ditambahkan di sini
// supaya konten tidak tertutup navigation bar.
import React from 'react';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Screen } from '../ui';

function Frame({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return <Screen style={{ paddingBottom: insets.bottom }}>{children}</Screen>;
}

export default function ModalFrame({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaProvider>
      <Frame>{children}</Frame>
    </SafeAreaProvider>
  );
}
