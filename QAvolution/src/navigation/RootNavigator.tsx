// src/navigation/RootNavigator.tsx
// Memuat sesi tersimpan, lalu memilih LoginScreen atau MainTabNavigator.
// Sesi tidak dipulihkan setelah aplikasi dimatikan (kill app) dan berakhir otomatis
// setelah INACTIVITY_TIMEOUT_MS tanpa sentuhan.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import LoginScreen from '../screens/LoginScreen';
import MainTabNavigator from './MainTabNavigator';
import { logoutBriam } from '../services/briam';
import { clearSessionQuietly, loadSession, Session } from '../utils/tokenStorage';
import { useInactivityLogout } from '../utils/inactivity';
import { FadeIn } from '../components/ui';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nProvider';
import { useSnackbar } from '../components/SnackbarProvider';

export default function RootNavigator() {
  const { c } = useTheme();
  const { t } = useI18n();
  const snackbar = useSnackbar();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const sessionRef = useRef<Session | null>(null);
  sessionRef.current = session;

  useEffect(() => {
    // Sesi yang masih tersimpan saat aplikasi dibuka berarti aplikasi sebelumnya dimatikan
    // tanpa logout. Hapus sesi lokal, akhiri sesi di server tanpa menunggu, lalu minta login ulang.
    loadSession()
      .then(async (stale) => {
        await clearSessionQuietly();
        if (stale) void logoutBriam(stale.tokenId);
      })
      .catch(() => clearSessionQuietly())
      .finally(() => setReady(true));
  }, []);

  const logout = useCallback(async () => {
    const token = sessionRef.current?.tokenId;
    setSession(null);
    await clearSessionQuietly();
    if (token) void logoutBriam(token);
    // Tampilkan pesan sukses logout
    snackbar.show(t('auth.logout.success'));
  }, [t, snackbar]);

  const touchProps = useInactivityLogout(session !== null, logout);

  if (!ready) return <View style={{ flex: 1, backgroundColor: c.bg }} />;

  return (
    <FadeIn key={session ? 'main' : 'login'}>
      <View style={{ flex: 1 }} {...touchProps}>
        {session ? <MainTabNavigator session={session} onLogout={logout} /> : <LoginScreen onLoggedIn={setSession} />}
      </View>
    </FadeIn>
  );
}
