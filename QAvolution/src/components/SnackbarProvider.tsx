// src/components/SnackbarProvider.tsx
// Snackbar global di paling atas layar (Req 20.3 sampai 20.5, D15). Hanya satu pesan aktif: pesan baru
// menggantikan yang lama. Pesan hilang otomatis dan dapat ditutup lewat tombol X.
// Container memakai pointerEvents="box-none", sehingga area kosong tidak menghalangi isi layar.
//
// Pakai: const snackbar = useSnackbar(); snackbar.show(t('sc.snack.testCaseAdded'));
// Panggil show dari layar atau komponen, bukan dari fungsi store yang murni.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '../i18n/I18nProvider';
import { font, radius } from '../theme/palette';
import { useTheme } from '../theme/ThemeProvider';
import { SNACKBAR_SLIDE_OFFSET, snackbarTopMargin } from '../utils/snackbarLayout';

/** Lama pesan tampil sebelum hilang otomatis (Req 20.5: "beberapa detik"). */
export const SNACKBAR_DURATION_MS = 4000;

export type SnackbarApi = {
  /** Menampilkan pesan. Pesan yang sedang tampil langsung diganti. */
  show: (message: string) => void;
  /** Menutup pesan yang sedang tampil. */
  dismiss: () => void;
};

const SnackbarContext = createContext<SnackbarApi>({ show: () => {}, dismiss: () => {} });

export function SnackbarProvider({ children }: { children: React.ReactNode }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [message, setMessage] = useState<string | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const dismiss = useCallback(() => {
    clearTimer();
    Animated.timing(opacity, { toValue: 0, duration: 160, useNativeDriver: true }).start(({ finished }) => {
      // Bila show dipanggil lagi di tengah animasi, animasi ini berhenti dan teks tidak dihapus.
      if (finished) setMessage(null);
    });
  }, [clearTimer, opacity]);

  const show = useCallback(
    (text: string) => {
      clearTimer();
      setMessage(text);
      AccessibilityInfo.announceForAccessibility?.(text);
      Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }).start();
      timer.current = setTimeout(dismiss, SNACKBAR_DURATION_MS);
    },
    [clearTimer, dismiss, opacity],
  );

  useEffect(() => clearTimer, [clearTimer]);

  const api = useMemo<SnackbarApi>(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <SnackbarContext.Provider value={api}>
      {children}
      {message !== null ? (
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.overlay]}>
          <Animated.View
            accessibilityLiveRegion="polite"
            style={[
              styles.bar,
              {
                backgroundColor: c.toastBg,
                marginTop: snackbarTopMargin(insets.top),
                opacity,
                transform: [
                  { translateY: opacity.interpolate({ inputRange: [0, 1], outputRange: [SNACKBAR_SLIDE_OFFSET, 0] }) },
                ],
              },
            ]}
          >
            <Text style={[styles.text, { color: c.toastText }]}>{message}</Text>
            <Pressable
              onPress={dismiss}
              accessibilityRole="button"
              accessibilityLabel={t('sc.snack.close')}
              hitSlop={8}
              style={styles.close}
            >
              <Ionicons name="close" size={18} color={c.toastText} />
            </Pressable>
          </Animated.View>
        </View>
      ) : null}
    </SnackbarContext.Provider>
  );
}

/** Hook untuk memanggil snackbar. Di luar SnackbarProvider, show dan dismiss tidak melakukan apa-apa. */
export function useSnackbar(): SnackbarApi {
  return useContext(SnackbarContext);
}

const styles = StyleSheet.create({
  overlay: { justifyContent: 'flex-start', zIndex: 9999, elevation: 9999 },
  bar: {
    elevation: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 16,
    borderRadius: radius.md,
    paddingLeft: 14,
    paddingRight: 8,
    paddingVertical: 10,
  },
  text: { flex: 1, fontFamily: font.regular, fontSize: 13, lineHeight: 19 },
  close: { padding: 6 },
});
