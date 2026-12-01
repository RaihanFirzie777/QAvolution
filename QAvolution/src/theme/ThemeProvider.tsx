import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';
import { dark, light, type Palette } from './palette';
import { loadPrefs, savePrefs, type ThemePref } from '../utils/prefsStorage';

type ThemeValue = {
  /** Palet aktif. */
  c: Palette;
  scheme: 'light' | 'dark';
  isDark: boolean;
  /** Pilihan pengguna: ikuti sistem, terang, atau gelap. */
  pref: ThemePref;
  setPref: (p: ThemePref) => void;
  ready: boolean;
};

// Nilai bawaan (mode terang) dipakai bila komponen dirender di luar provider,
// mis. sesaat setelah Fast Refresh memuat ulang modul ini. Aplikasi tidak boleh crash karenanya.
const FALLBACK: ThemeValue = { c: light, scheme: 'light', isDark: false, pref: 'system', setPref: () => {}, ready: true };

const ThemeContext = createContext<ThemeValue>(FALLBACK);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [pref, setPrefState] = useState<ThemePref>('system');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    loadPrefs().then((p) => {
      if (p.theme) setPrefState(p.theme);
      setReady(true);
    });
  }, []);

  const setPref = useCallback((p: ThemePref) => {
    setPrefState(p);
    void savePrefs({ theme: p });
  }, []);

  const scheme: 'light' | 'dark' = pref === 'system' ? (system === 'dark' ? 'dark' : 'light') : pref;
  const value = useMemo<ThemeValue>(
    () => ({ c: scheme === 'dark' ? dark : light, scheme, isDark: scheme === 'dark', pref, setPref, ready }),
    [scheme, pref, setPref, ready],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  return useContext(ThemeContext);
}

/**
 * Membuat hook style yang ikut berganti saat tema berubah.
 *
 *   const useStyles = makeStyles((c) => ({ box: { backgroundColor: c.surface } }));
 *   const s = useStyles();
 */
type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

export function makeStyles<T extends NamedStyles<T>>(factory: (c: Palette) => T) {
  return function useStyles(): T {
    const { c } = useTheme();
    return useMemo(() => StyleSheet.create(factory(c)) as T, [c]);
  };
}
