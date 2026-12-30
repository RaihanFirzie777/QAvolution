import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getLocales } from 'expo-localization';
import { loadPrefs, savePrefs, type Lang } from '../utils/prefsStorage';
import { DICT } from './locales';
import { localizeId, translateMessage } from './messages';

export type { Lang };
export type Vars = Record<string, string | number>;

type I18nValue = {
  lang: Lang;
  setLang: (l: Lang) => void;
  /** Teks UI berdasarkan key, mis. t('common.save') atau t('ws.tcCount', { n: 3 }). */
  t: (key: string, vars?: Vars) => string;
  /**
   * Terjemahkan teks yang berasal dari service/store/data (pesan validasi, error Confluence,
   * status seperti "Aktif"). Teks aslinya tetap Bahasa Indonesia agar test service tidak berubah.
   * Bahasa id memakai localizeId (pesan BRIAM dari services/briam.ts tampil sebagai BRIlian ID).
   */
  tm: (message: string | null | undefined) => string;
  /** Locale untuk toLocaleString / toLocaleDateString. */
  locale: string;
};

// Nilai bawaan (Bahasa Indonesia) dipakai bila komponen dirender di luar provider,
// mis. sesaat setelah Fast Refresh memuat ulang modul ini. Aplikasi tidak boleh crash karenanya.
const FALLBACK: I18nValue = {
  lang: 'id',
  setLang: () => {},
  t: (key, vars) => translate('id', key, vars),
  tm: (m) => (m ? localizeId(m) : ''),
  locale: 'id-ID',
};

const I18nContext = createContext<I18nValue>(FALLBACK);

function deviceLang(): Lang {
  try {
    const code = getLocales()[0]?.languageCode;
    return code === 'en' ? 'en' : 'id';
  } catch {
    return 'id';
  }
}

export function interpolate(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

export function translate(lang: Lang, key: string, vars?: Vars): string {
  const text = DICT[lang][key] ?? DICT.id[key];
  if (text === undefined) {
    if (__DEV__) console.warn(`[i18n] key tidak ada: ${key}`);
    return key;
  }
  return interpolate(text, vars);
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(deviceLang);

  useEffect(() => {
    loadPrefs().then((p) => {
      if (p.lang) setLangState(p.lang);
    });
  }, []);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    void savePrefs({ lang: l });
  }, []);

  const value = useMemo<I18nValue>(
    () => ({
      lang,
      setLang,
      t: (key, vars) => translate(lang, key, vars),
      tm: (m) => (m ? (lang === 'en' ? translateMessage(m) : localizeId(m)) : ''),
      locale: lang === 'en' ? 'en-GB' : 'id-ID',
    }),
    [lang, setLang],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  return useContext(I18nContext);
}
