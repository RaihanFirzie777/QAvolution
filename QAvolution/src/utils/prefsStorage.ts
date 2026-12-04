// Preferensi tampilan (tema & bahasa). Bukan data rahasia, jadi cukup AsyncStorage.
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'qavolution.prefs.v1';

export type ThemePref = 'system' | 'light' | 'dark';
export type Lang = 'id' | 'en';
export type Prefs = { theme?: ThemePref; lang?: Lang };

export async function loadPrefs(): Promise<Prefs> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return {};
    const p = JSON.parse(raw) as Prefs;
    return {
      theme: p.theme === 'light' || p.theme === 'dark' || p.theme === 'system' ? p.theme : undefined,
      lang: p.lang === 'id' || p.lang === 'en' ? p.lang : undefined,
    };
  } catch {
    return {};
  }
}

export async function savePrefs(patch: Prefs): Promise<void> {
  try {
    const current = await loadPrefs();
    await AsyncStorage.setItem(KEY, JSON.stringify({ ...current, ...patch }));
  } catch {
    // Gagal simpan preferensi tidak boleh mengganggu aplikasi.
  }
}
