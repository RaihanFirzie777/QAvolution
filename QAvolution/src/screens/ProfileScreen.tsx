import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import CoachTarget from '../components/coach/CoachTarget';
import { useCoachScroller } from '../components/coach/useCoachScroller';
import { AppBar, Button, Card, Content, Divider, Screen, Txt } from '../components/ui';
import { Session } from '../utils/tokenStorage';
import { fetchDisplayName } from '../services/profile';
import ConfluenceSettingsCard from '../components/ConfluenceSettingsCard';
import JiraSettingsCard from '../components/JiraSettingsCard';
import PreferencesCard from '../components/PreferencesCard';
import { useI18n } from '../i18n/I18nProvider';
import { useBackClosable } from '../navigation/OverlayStack';
import { useTheme } from '../theme/ThemeProvider';
import DocTrasherScreen from './DocTrasherScreen';
import HelpCenterScreen from './HelpCenterScreen';
import {
  authenticateBiometric,
  checkBiometricDevice,
  detectBiometricSupport,
  loadBiometricEnabled,
  saveBiometricEnabled,
  type BiometricSupport,
} from '../utils/biometric';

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

/**
 * Toggle login biometrik (Requirement 87). Toggle ON hanya disimpan setelah verifikasi biometrik berhasil.
 * Perangkat tanpa biometrik melihat toggle nonaktif dengan keterangan.
 */
function BiometricCard() {
  const { t } = useI18n();
  const { c } = useTheme();
  // null: pemeriksaan perangkat masih berjalan.
  const [support, setSupport] = useState<BiometricSupport | null>(null);
  const [enabled, setEnabled] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [failed, setFailed] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    Promise.all([checkBiometricDevice(), loadBiometricEnabled()])
      .then(([info, on]) => {
        if (!active) return;
        setSupport(detectBiometricSupport(info));
        setEnabled(on);
      })
      .catch(() => {
        if (active) setSupport('none');
      });
    return () => {
      active = false;
    };
  }, []);

  const supported = support !== null && support !== 'none';
  const on = supported && enabled;
  const typeName = support === 'face' ? t('prof.bio.face') : support === 'fingerprint' ? t('prof.bio.fingerprint') : null;
  const label = typeName ? t('prof.bio.toggle', { type: typeName }) : t('prof.bio.title');

  async function onToggle(next: boolean) {
    if (busy || !supported) return;
    setFailed(false);
    if (!next) {
      setEnabled(false);
      await saveBiometricEnabled(false);
      return;
    }
    setBusy(true);
    try {
      const result = await authenticateBiometric(t('prof.bio.prompt'));
      if (result.success) {
        setEnabled(true);
        await saveBiometricEnabled(true);
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <Txt variant="title">{t('prof.bio.title')}</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Txt variant="rowTitle" style={{ flex: 1 }}>
          {label}
        </Txt>
        <Switch
          accessibilityRole="switch"
          accessibilityLabel={label}
          value={on}
          onValueChange={(next) => void onToggle(next)}
          disabled={!supported || busy}
          trackColor={{ false: c.placeholder, true: c.ok }}
          thumbColor="#FFFFFF"
          ios_backgroundColor={c.placeholder}
        />
      </View>
      {support === 'none' ? <Txt variant="sub">{t('prof.bio.unsupported')}</Txt> : null}
      {failed ? (
        <Txt variant="sub" color={c.warn}>
          {t('prof.bio.failed')}
        </Txt>
      ) : null}
    </Card>
  );
}

/**
 * Kartu submenu "Pusat Bantuan" (Requirement 16.1): baris ber-ikon dengan chevron.
 * Satu elemen akar, jadi mudah dibungkus CoachTarget.
 */
function HelpMenuCard({ onPress }: { onPress: () => void }) {
  const { t } = useI18n();
  const { c } = useTheme();
  return (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={t('help.menu.a11y')}
        style={({ pressed }) => [
          { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
          pressed && { backgroundColor: c.surface2 },
        ]}
      >
        <Ionicons name="help-circle-outline" size={24} color={c.brand} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt variant="rowTitle">{t('help.title')}</Txt>
          <Txt variant="sub">{t('help.menu.subtitle')}</Txt>
        </View>
        <Ionicons name="chevron-forward" size={20} color={c.ink3} />
      </Pressable>
    </Card>
  );
}

/**
 * Kartu submenu "Doc Trasher" (Requirement 14.1): baris ber-ikon dengan chevron.
 * Satu elemen akar, jadi mudah dibungkus CoachTarget.
 */
function DocTrasherMenuCard({ onPress }: { onPress: () => void }) {
  const { t } = useI18n();
  const { c } = useTheme();
  return (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={t('trasher.menu.a11y')}
        style={({ pressed }) => [
          { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
          pressed && { backgroundColor: c.surface2 },
        ]}
      >
        <Ionicons name="trash-outline" size={24} color={c.brand} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt variant="rowTitle">{t('trasher.title')}</Txt>
          <Txt variant="sub">{t('trasher.menu.subtitle')}</Txt>
        </View>
        <Ionicons name="chevron-forward" size={20} color={c.ink3} />
      </Pressable>
    </Card>
  );
}

export default function ProfileScreen({ session, onLogout, onBack }: ProfileScreenProps) {
  const { t, locale } = useI18n();
  const { c } = useTheme();
  // Sub-layar di dalam tab Profile. Terdaftar di OverlayStack saat terbuka, jadi back sistem Android
  // (resolveBackAction: closeTopOverlay) menutupnya dan tetap berada di tab Profile.
  const [helpOpen, setHelpOpen] = useState<boolean>(false);
  useBackClosable(helpOpen, () => setHelpOpen(false));
  // Sub-layar Doc Trasher (Requirement 14.1). Pola sama dengan Pusat Bantuan; keduanya tidak terbuka bersamaan
  // karena baris menu hanya tampil saat tidak ada sub-layar.
  const [trasherOpen, setTrasherOpen] = useState<boolean>(false);
  useBackClosable(trasherOpen, () => setTrasherOpen(false));
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const coachScroll = useCoachScroller('profil');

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

  if (helpOpen) return <HelpCenterScreen onBack={() => setHelpOpen(false)} />;
  if (trasherOpen) return <DocTrasherScreen session={session} onBack={() => setTrasherOpen(false)} />;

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
      <Content {...coachScroll}>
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

        <CoachTarget id="prof.prefs">
          <PreferencesCard />
        </CoachTarget>

        <CoachTarget id="prof.bio">
          <BiometricCard />
        </CoachTarget>

        <CoachTarget id="prof.patConfluence">
          <ConfluenceSettingsCard session={session} />
        </CoachTarget>

        <CoachTarget id="prof.patJira">
          <JiraSettingsCard session={session} />
        </CoachTarget>

        <CoachTarget id="prof.help">
          <HelpMenuCard onPress={() => setHelpOpen(true)} />
        </CoachTarget>

        <CoachTarget id="prof.trasher">
          <DocTrasherMenuCard onPress={() => setTrasherOpen(true)} />
        </CoachTarget>
      </Content>
      </KeyboardAvoidingView>
    </Screen>
  );
}
