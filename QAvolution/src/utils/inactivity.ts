import { useEffect, useMemo, useRef } from 'react';
import { AppState } from 'react-native';
import { INACTIVITY_TIMEOUT_MS } from '../constants/config';

export type InactivityTracker = {
  start: () => void;
  stop: () => void;
  touch: () => void;
  /** Periksa waktu diam sekarang; memanggil onTimeout bila sudah melewati batas. */
  check: () => void;
};

/**
 * Pelacak waktu diam. Waktu dihitung dari selisih timestamp (bukan hanya timer),
 * sehingga tetap benar saat aplikasi di background dan timer JS dijeda oleh OS.
 */
export function createInactivityTracker(
  timeoutMs: number,
  onTimeout: () => void,
  now: () => number = Date.now,
): InactivityTracker {
  let last = now();
  let active = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  const schedule = (delay: number) => {
    clearTimer();
    timer = setTimeout(check, delay);
  };
  function check() {
    if (!active) return;
    const idle = now() - last;
    if (idle >= timeoutMs) {
      stop();
      onTimeout();
    } else {
      schedule(timeoutMs - idle);
    }
  }
  function stop() {
    active = false;
    clearTimer();
  }
  return {
    start() {
      active = true;
      last = now();
      schedule(timeoutMs);
    },
    stop,
    touch() {
      if (active) last = now();
    },
    check,
  };
}

/**
 * Logout otomatis setelah `timeoutMs` tanpa sentuhan. Pasang `touchProps` pada View
 * paling luar. Sentuhan hanya dicatat dan tidak diambil alih dari komponen di dalamnya.
 */
export function useInactivityLogout(enabled: boolean, onTimeout: () => void, timeoutMs = INACTIVITY_TIMEOUT_MS) {
  const onTimeoutRef = useRef(onTimeout);
  onTimeoutRef.current = onTimeout;

  const tracker = useMemo(() => createInactivityTracker(timeoutMs, () => onTimeoutRef.current()), [timeoutMs]);

  useEffect(() => {
    if (!enabled) return;
    tracker.start();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') tracker.check();
    });
    return () => {
      sub.remove();
      tracker.stop();
    };
  }, [enabled, tracker]);

  const touchProps = useMemo(
    () => ({
      onStartShouldSetResponderCapture: () => {
        tracker.touch();
        return false;
      },
    }),
    [tracker],
  );

  return touchProps;
}
