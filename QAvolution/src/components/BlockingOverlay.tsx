// src/components/BlockingOverlay.tsx
// Phase 13 Draft Redesign (Requirement 94.3): lapisan penuh selama proses yang tidak boleh diganggu (Approve & Start).
// Hanya spinner di kotak kecil di tengah layar, tanpa teks terlihat. Label untuk pembaca layar lewat `label`.
// Sentuhan ditahan Modal dan back sistem diabaikan (onRequestClose tidak melakukan apa-apa).

import React from 'react';
import { ActivityIndicator, Modal, View } from 'react-native';

import { radius } from '../theme/palette';
import { makeStyles, useTheme } from '../theme/ThemeProvider';

export type BlockingOverlayProps = {
  visible: boolean;
  /** Label aksesibilitas spinner (tidak tampil sebagai teks). */
  label: string;
};

const useStyles = makeStyles((c) => ({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.overlay },
  box: {
    width: 88,
    height: 88,
    borderRadius: radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface,
  },
}));

const ignoreBack = () => {};

export default function BlockingOverlay({ visible, label }: BlockingOverlayProps) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={ignoreBack}>
      <View style={s.root} accessibilityViewIsModal>
        <View style={s.box} accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite">
          <ActivityIndicator size="large" color={c.brand} />
        </View>
      </View>
    </Modal>
  );
}
