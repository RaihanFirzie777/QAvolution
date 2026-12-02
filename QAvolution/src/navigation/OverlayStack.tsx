// src/navigation/OverlayStack.tsx
// Stack of open overlays (modals, dialogs, evidence viewer) used by the Android
// back rule. The back listener reads count() and calls closeTop(), so the
// topmost overlay closes first and the user stays on the current tab
// (Req 8.2, 9.4). The stack lives in a ref: it changes without re-rendering.

import React, { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';

export type OverlayStackRef = {
  /** Number of overlays currently open. */
  count: () => number;
  /** Closes the topmost overlay. Does nothing when no overlay is open. */
  closeTop: () => void;
};

type OverlayEntry = { id: number; close: () => void };

type OverlayStackContextValue = OverlayStackRef & {
  /** Pushes an overlay onto the stack. Returns a function that removes it. */
  register: (close: () => void) => () => void;
};

const OverlayStackContext = createContext<OverlayStackContextValue | null>(null);

type ProviderProps = { children: ReactNode };

/** Holds the overlay stack for everything below it. Used once in MainTabNavigator. */
export function OverlayStackProvider({ children }: ProviderProps) {
  const entriesRef = useRef<OverlayEntry[]>([]);
  const nextIdRef = useRef(1);

  const value = useMemo<OverlayStackContextValue>(() => {
    const register = (close: () => void) => {
      const id = nextIdRef.current;
      nextIdRef.current += 1;
      entriesRef.current = [...entriesRef.current, { id, close }];
      return () => {
        entriesRef.current = entriesRef.current.filter((entry) => entry.id !== id);
      };
    };

    const count = () => entriesRef.current.length;

    const closeTop = () => {
      const entries = entriesRef.current;
      const top = entries[entries.length - 1];
      if (!top) return;
      // Remove the entry before calling close, so count() is already correct
      // even if the close callback does not unmount the overlay right away.
      entriesRef.current = entries.slice(0, -1);
      top.close();
    };

    return { register, count, closeTop };
  }, []);

  return <OverlayStackContext.Provider value={value}>{children}</OverlayStackContext.Provider>;
}

function useOverlayStackContext(): OverlayStackContextValue {
  const ctx = useContext(OverlayStackContext);
  if (!ctx) throw new Error('OverlayStack harus dipakai di dalam OverlayStackProvider');
  return ctx;
}

/** Stable handle to the stack: count() for the back rule, closeTop() to close the top overlay. */
export function useOverlayStackRef(): OverlayStackRef {
  const { count, closeTop } = useOverlayStackContext();
  return useMemo(() => ({ count, closeTop }), [count, closeTop]);
}

/**
 * Registers an overlay while `open` is true. The overlay is removed when `open`
 * becomes false or the component unmounts. Back closes it by calling `onClose`.
 * The latest `onClose` is always used, so callers may pass a new function each render.
 */
export function useBackClosable(open: boolean, onClose: () => void): void {
  const { register } = useOverlayStackContext();
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    return register(() => onCloseRef.current());
  }, [open, register]);
}
