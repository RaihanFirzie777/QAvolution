import React, { useCallback, useEffect, useRef } from 'react';
import { AppState, AppStateStatus, View } from 'react-native';
import {
  SESSION_IDLE_TIMEOUT_MS,
  endDeferral,
  isSessionExpired,
  msUntilExpiry,
} from '../utils/sessionTimeout';
import { isOperationBusy, subscribeOperationBusy } from '../utils/operationBusy';

interface Props {
  children: React.ReactNode;
  /** True bila ada sesi. Penjaga tidak berjalan bila false. */
  active: boolean;
  onExpire: () => void;
  /** Hanya untuk tes. Default SESSION_IDLE_TIMEOUT_MS. */
  timeoutMs?: number;
}

/**
 * Penjaga_Sesi (D22). Mencatat sentuhan tanpa mengklaimnya dan memanggil
 * `onExpire` sekali bila sesi tidak aktif melewati batas. Penundaan dari
 * operationBusy menahan kedaluwarsa (D23).
 */
export default function SessionGuard({
  children,
  active,
  onExpire,
  timeoutMs = SESSION_IDLE_TIMEOUT_MS,
}: Props) {
  const lastActivityRef = useRef<number>(Date.now());
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  const handleTouch = useCallback(() => {
    lastActivityRef.current = Date.now();
    return false; // tidak mengklaim: scroll dan tombol tetap normal
  }, []);

  useEffect(() => {
    if (!active) return undefined;

    lastActivityRef.current = Date.now();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let expired = false;

    const clearTimer = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const schedule = () => {
      clearTimer();
      if (expired) return;
      // Saat ditunda tidak ada timer; langganan menjadwalkan ulang setelah selesai.
      if (isOperationBusy()) return;
      const wait = msUntilExpiry(lastActivityRef.current, Date.now(), timeoutMs);
      timer = setTimeout(check, wait);
    };

    const check = () => {
      timer = null;
      if (expired) return;
      const now = Date.now();
      if (isSessionExpired(lastActivityRef.current, now, timeoutMs, isOperationBusy())) {
        expired = true;
        clearTimer();
        onExpireRef.current();
        return;
      }
      schedule();
    };

    const onAppState = (state: AppStateStatus) => {
      if (state === 'active') check();
    };

    const appSub = AppState.addEventListener('change', onAppState);
    const unsubscribeBusy = subscribeOperationBusy((busy) => {
      if (expired) return;
      if (busy) {
        clearTimer();
      } else {
        lastActivityRef.current = endDeferral(lastActivityRef.current, Date.now());
        schedule();
      }
    });

    schedule();

    return () => {
      expired = true;
      clearTimer();
      appSub.remove();
      unsubscribeBusy();
    };
  }, [active, timeoutMs]);

  return (
    <View
      style={{ flex: 1 }}
      onStartShouldSetResponderCapture={handleTouch}
      onMoveShouldSetResponderCapture={handleTouch}
    >
      {children}
    </View>
  );
}
