import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppBar, Button, Card, Content, Divider, Screen, Txt } from '../components/ui';
import { Session } from '../utils/tokenStorage';
import { fetchDisplayName } from '../services/profile';
import ConfluenceSettingsCard from '../components/ConfluenceSettingsCard';
import JiraSettingsCard from '../components/JiraSettingsCard';
import PreferencesCard from '../components/PreferencesCard';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../theme/ThemeProvider';

export type ProfileScreenProps = {
  session: Session;
  onLogout: () => void;
  /** Back button of the tab AppBar (to Dashboard). Omitted: no button. */
  onBack?: () => void;
};

/** Waktu login dalam format tanggal & jam sesuai bahasa; nilai mentah bila tidak valid. */
function formatLoginAt(iso: string, locale: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleString(locale);
}

/** Inisial dari maksimal dua kata pertama nama; null bila tidak ada nama. */
function initialsOf(name: string | null): string | null {
  if (!name) return null;
  const letters = name
    .split(/\s+/)
    .filter((w) => w !== '')
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
  return letters !== '' ? letters : null;
}

export default function ProfileScreen({ session, onLogout, onBack }: ProfileScreenProps) {
  const { t, locale } = useI18n();
  const { c } = useTheme();
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setDisplayName(null);
    // fetchDisplayName tidak pernah melempar dan tidak me-log token.
    fetchDisplayName(session.tokenId)
      .then((name) => {
        if (active) setDisplayName(name);
      })
      .catch(() => {
        if (active) setDisplayName(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session.tokenId]);

  const initials = initialsOf(displayName);
  const identity = displayName
    ? t('prof.identityName', { pn: session.personalNumber, name: displayName })
    : t('prof.identity', { pn: session.personalNumber });

  return (
    <Screen>
      <AppBar title={t('prof.title')} onBack={onBack} backLabel={t('common.back')} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
      >
      <Content>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 24,
                backgroundColor: c.brandTint,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {initials ? (
                <Txt variant="title" color={c.brand}>
                  {initials}
                </Txt>
              ) : (
                <Ionicons name="person" size={24} color={c.brand} />
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              {loading ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <ActivityIndicator size="small" color={c.brand} />
                  <Txt variant="sub">{t('prof.loadingName')}</Txt>
                </View>
              ) : (
                <Txt variant="h2">{displayName ?? t('prof.defaultName')}</Txt>
              )}
              <Txt variant="meta">{identity}</Txt>
            </View>
          </View>

          <Divider />

          <View style={{ gap: 2 }}>
            <Txt variant="small">{t('prof.loginAt')}</Txt>
            <Txt variant="rowTitle">{formatLoginAt(session.loginAt, locale)}</Txt>
          </View>
          <View style={{ gap: 2 }}>
            <Txt variant="small">{t('prof.sessionStatus')}</Txt>
            <Txt variant="rowTitle">{t('prof.sessionActive')}</Txt>
          </View>

          <Button variant="danger" icon="log-out-outline" label={t('prof.logout')} onPress={onLogout} />
        </Card>

        <PreferencesCard />

        <ConfluenceSettingsCard session={session} />

        <JiraSettingsCard session={session} />
      </Content>
      </KeyboardAvoidingView>
    </Screen>
  );
}
