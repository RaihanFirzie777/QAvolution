// Pengaturan tampilan: bahasa (ID/EN) dan tema (sistem/terang/gelap). Dipakai di layar Profil.
import React from 'react';
import { View } from 'react-native';
import { Card, Segmented, Txt } from './ui';
import { useI18n, type Lang } from '../i18n/I18nProvider';
import { useTheme } from '../theme/ThemeProvider';
import type { ThemePref } from '../utils/prefsStorage';

export default function PreferencesCard() {
  const { t, lang, setLang } = useI18n();
  const { pref, setPref } = useTheme();
  return (
    <Card>
      <Txt variant="title">{t('pref.title')}</Txt>
      <View style={{ gap: 6 }}>
        <Txt variant="sub">{t('pref.language')}</Txt>
        <Segmented<Lang>
          accessibilityLabel={t('pref.language')}
          value={lang}
          onChange={setLang}
          options={[
            { value: 'id', label: t('pref.lang.id') },
            { value: 'en', label: t('pref.lang.en') },
          ]}
        />
      </View>
      <View style={{ gap: 6 }}>
        <Txt variant="sub">{t('pref.theme')}</Txt>
        <Segmented<ThemePref>
          accessibilityLabel={t('pref.theme')}
          value={pref}
          onChange={setPref}
          options={[
            { value: 'system', label: t('pref.theme.system') },
            { value: 'light', label: t('pref.theme.light') },
            { value: 'dark', label: t('pref.theme.dark') },
          ]}
        />
      </View>
    </Card>
  );
}
