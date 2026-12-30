// Notifikasi sukses hijau di dalam jendela Modal. Snackbar global tidak terlihat di atas Modal (jendela
// terpisah), jadi toast ini dirender oleh pemanggil di dalam Modal (di bawah ModalFrame, yang menyediakan
// SafeAreaProvider). Container memakai pointerEvents="box-none" agar konten di bawahnya tetap bisa disentuh.
import React, { useCallback, useEffect, useReducer, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '../../i18n/I18nProvider';
import { font, radius } from '../../theme/palette';
import { useTheme } from '../../theme/ThemeProvider';
import { nextToastState, TOAST_DEFAULT_MS, TOAST_INITIAL } from '../../utils/modalToast';
import { SNACKBAR_SLIDE_OFFSET, snackbarTopMargin } from '../../utils/snackbarLayout';

export type ModalToastProps = {
  message: string | null;
  visible?: boolean;
  onDismiss: () => void;
  /** Bila diisi, toast menutup dirinya sendiri lewat onDismiss setelah durasi ini. */
  durationMs?: number;
};

export default function ModalToast({ message, visible = true, onDismiss, durationMs }: ModalToastProps) {
  const { c } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const opacity = useRef(new Animated.Value(0)).current;
  const shown = visible && !!message;

  useEffect(() => {
    if (!shown) return undefined;
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }).start();
    if (durationMs === undefined) return undefined;
    const id = setTimeout(onDismiss, durationMs);
    return () => clearTimeout(id);
  }, [shown, message, durationMs, onDismiss, opacity]);

  if (!shown) return null;

  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.overlay]}>
      <Animated.View
        accessibilityLiveRegion="polite"
        style={[
          styles.bar,
          {
            backgroundColor: c.ok,
            marginTop: snackbarTopMargin(insets.top),
            opacity,
            transform: [
              { translateY: opacity.interpolate({ inputRange: [0, 1], outputRange: [SNACKBAR_SLIDE_OFFSET, 0] }) },
            ],
          },
        ]}
      >
        <Ionicons name="checkmark-circle" size={20} color={c.onBrand} />
        <Text style={[styles.text, { color: c.onBrand }]}>{message}</Text>
        <Pressable
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel={t('sc.snack.close')}
          hitSlop={8}
          style={styles.close}
        >
          <Ionicons name="close" size={18} color={c.onBrand} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

export type ModalToastApi = {
  toast: React.ReactElement | null;
  show: (message: string) => void;
  dismiss: () => void;
};

/** Hook: render `toast` di dalam Modal. show mengganti pesan dan memulai ulang timer hilang otomatis. */
export function useModalToast(durationMs: number = TOAST_DEFAULT_MS): ModalToastApi {
  const [state, dispatch] = useReducer(nextToastState, TOAST_INITIAL);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const dismiss = useCallback(() => {
    clearTimer();
    dispatch({ type: 'dismiss' });
  }, [clearTimer]);

  const show = useCallback(
    (message: string) => {
      if (typeof message !== 'string' || message.trim() === '') return;
      clearTimer();
      dispatch({ type: 'show', message });
      timer.current = setTimeout(dismiss, durationMs);
    },
    [clearTimer, dismiss, durationMs],
  );

  useEffect(() => clearTimer, [clearTimer]);

  const toast = state.message !== null ? <ModalToast message={state.message} onDismiss={dismiss} /> : null;
  return { toast, show, dismiss };
}

const styles = StyleSheet.create({
  overlay: { justifyContent: 'flex-start', zIndex: 9999, elevation: 9999 },
  bar: {
    elevation: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    borderRadius: radius.md,
    paddingLeft: 14,
    paddingRight: 8,
    paddingVertical: 10,
  },
  text: { flex: 1, fontFamily: font.regular, fontSize: 13, lineHeight: 19 },
  close: { padding: 6 },
});
