// Phase 12 Enhancement Filter (task 60.1): kerangka bottom sheet filter bersama (Requirement 61).
// Diambil dari components/defect/DefectFilterSheet.tsx tanpa mengubah nilai gaya. Modal transparan edge-to-edge
// dengan backdrop, handle, header (judul dan tombol tutup), dan ScrollView berisi `children` dengan tinggi maksimal
// 85% layar. Ditutup lewat tombol tutup, ketukan di backdrop, atau back sistem (BackGuard dan onRequestClose).
// Isi hanya dipasang saat terlihat, jadi draft di dalam `children` selalu mulai dari filter yang diterapkan.
import React from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt } from './ui';
import { useBackClosable } from '../navigation/OverlayStack';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';

export type FilterSheetFrameProps = {
  visible: boolean;
  title: string;
  /** Label aksesibilitas backdrop dan tombol tutup. */
  closeA11y: string;
  onClose: () => void;
  children: React.ReactNode;
};

export const SHEET_MAX_RATIO = 0.85;

const useStyles = makeStyles((c) => ({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: c.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    overflow: 'hidden',
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.line, marginTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16, paddingRight: 8, paddingVertical: 4 },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 16, paddingTop: 4, gap: 10 },
}));

/** Mendaftarkan sheet di tumpukan overlay selama terlihat: back sistem menutupnya. */
function BackGuard({ onBack }: { onBack: () => void }) {
  useBackClosable(true, onBack);
  return null;
}

function FrameBody({ title, closeA11y, onClose, children }: Omit<FilterSheetFrameProps, 'visible'>) {
  const { c } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  return (
    <View style={s.root}>
      <BackGuard onBack={onClose} />
      <Pressable style={s.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel={closeA11y} />
      <View style={[s.sheet, { maxHeight: windowHeight * SHEET_MAX_RATIO, paddingBottom: insets.bottom }]}>
        <View style={s.handle} />
        <View style={s.header}>
          <Txt variant="title">{title}</Txt>
          <Pressable
            onPress={onClose}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={closeA11y}
            style={s.closeBtn}
          >
            <Ionicons name="close" size={22} color={c.ink2} />
          </Pressable>
        </View>
        <ScrollView
          style={{ flexGrow: 0 }}
          contentContainerStyle={[s.body, { paddingBottom: 16 }]}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      </View>
    </View>
  );
}

export default function FilterSheetFrame({ visible, ...rest }: FilterSheetFrameProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={rest.onClose}
    >
      {visible ? (
        <SafeAreaProvider>
          <FrameBody {...rest} />
        </SafeAreaProvider>
      ) : null}
    </Modal>
  );
}
