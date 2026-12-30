// Phase 12 Enhancement Filter (task 60.1): kerangka bottom sheet bersama (Requirement 61).
// Modal transparan edge-to-edge dengan backdrop, handle, header (judul dan tombol tutup), dan ScrollView berisi
// `children` dengan tinggi maksimal 85% layar. Ditutup lewat tombol tutup, ketukan di backdrop, atau back sistem
// (BackGuard dan onRequestClose). Isi hanya dipasang saat terlihat, jadi draft di dalam `children` selalu mulai dari
// filter yang diterapkan.
// Phase 13 Part 2 (Requirement 88): Modal tanpa animasi bawaan. Backdrop muncul dengan fade dan hanya sheet yang naik
// (useSheetAnimation), jadi latar gelap tidak ikut bergeser dari bawah. Isi dilepas setelah animasi tutup selesai.
// `headerRight` (mis. chip key) dan `hideClose` opsional untuk sheet Detail Project.
import React from 'react';
import { Animated, Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt } from './ui';
import { useSheetAnimation } from './useSheetAnimation';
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
  /** Opsional. Isi di kanan judul (mis. chip key Jira). */
  headerRight?: React.ReactNode;
  /** Opsional. Sembunyikan tombol tutup (backdrop dan back sistem tetap menutup sheet). */
  hideClose?: boolean;
};

export const SHEET_MAX_RATIO = 0.85;

const useStyles = makeStyles((c) => ({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)' },
  fill: { flex: 1 },
  sheet: {
    backgroundColor: c.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    overflow: 'hidden',
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.line, marginTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingLeft: 16, paddingRight: 8, paddingVertical: 4, minHeight: 52 },
  headerRight: { flexShrink: 0, paddingRight: 8 },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 16, paddingTop: 4, gap: 10 },
}));

/** Mendaftarkan sheet di tumpukan overlay selama terlihat: back sistem menutupnya. */
function BackGuard({ active, onBack }: { active: boolean; onBack: () => void }) {
  useBackClosable(active, onBack);
  return null;
}

type BodyProps = Omit<FilterSheetFrameProps, 'visible'> & { visible: boolean; progress: Animated.Value };

function FrameBody({ visible, progress, title, closeA11y, onClose, children, headerRight, hideClose }: BodyProps) {
  const { c } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [windowHeight, 0] });

  return (
    <View style={s.root}>
      <BackGuard active={visible} onBack={onClose} />
      <Animated.View style={[s.backdrop, { opacity: progress }]}>
        <Pressable style={s.fill} onPress={onClose} accessibilityRole="button" accessibilityLabel={closeA11y} />
      </Animated.View>
      <Animated.View
        style={[s.sheet, { maxHeight: windowHeight * SHEET_MAX_RATIO, paddingBottom: insets.bottom, transform: [{ translateY }] }]}
      >
        <View style={s.handle} />
        <View style={s.header}>
          <Txt variant="title" style={{ flexShrink: 1 }}>{title}</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {headerRight ? <View style={hideClose ? s.headerRight : null}>{headerRight}</View> : null}
            {hideClose ? null : (
              <Pressable
                onPress={onClose}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel={closeA11y}
                style={s.closeBtn}
              >
                <Ionicons name="close" size={22} color={c.ink2} />
              </Pressable>
            )}
          </View>
        </View>
        <ScrollView
          style={{ flexGrow: 0 }}
          contentContainerStyle={[s.body, { paddingBottom: 16 }]}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

export default function FilterSheetFrame({ visible, ...rest }: FilterSheetFrameProps) {
  const { mounted, progress } = useSheetAnimation(visible);
  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={rest.onClose}
    >
      {mounted ? (
        <SafeAreaProvider>
          <FrameBody visible={visible} progress={progress} {...rest} />
        </SafeAreaProvider>
      ) : null}
    </Modal>
  );
}
