// Pesan singkat di bawah layar, mis. "Test case tersimpan". Pakai: const toast = useToast(); toast.show('...').
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { font, radius } from '../../theme/palette';
import { useTheme } from '../../theme/ThemeProvider';
import { haptic } from '../../utils/haptics';

type ToastKind = 'info' | 'success' | 'error';
type ToastApi = { show: (message: string, kind?: ToastKind) => void };

const ToastContext = createContext<ToastApi>({ show: () => {} });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [msg, setMsg] = useState<string | null>(null);
  const v = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback(
    (message: string, kind: ToastKind = 'info') => {
      if (kind === 'success') haptic.success();
      if (kind === 'error') haptic.error();
      setMsg(message);
      AccessibilityInfo.announceForAccessibility?.(message);
      if (timer.current) clearTimeout(timer.current);
      Animated.timing(v, { toValue: 1, duration: 160, useNativeDriver: true }).start();
      timer.current = setTimeout(() => {
        Animated.timing(v, { toValue: 0, duration: 160, useNativeDriver: true }).start(() => setMsg(null));
      }, 2400);
    },
    [v],
  );

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {msg ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.toast,
            {
              backgroundColor: c.toastBg,
              bottom: insets.bottom + 76,
              opacity: v,
              transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
            },
          ]}
        >
          <Text style={[styles.text, { color: c.toastText }]}>{msg}</Text>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  return useContext(ToastContext);
}

const styles = StyleSheet.create({
  toast: { position: 'absolute', left: 16, right: 16, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12 },
  text: { fontFamily: font.regular, fontSize: 13, lineHeight: 19 },
});
