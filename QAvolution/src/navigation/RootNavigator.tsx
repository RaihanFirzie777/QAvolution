// src/navigation/RootNavigator.tsx
// Memuat sesi tersimpan, lalu memilih LoginScreen atau MainTabNavigator.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import LoginScreen from '../screens/LoginScreen';
import MainTabNavigator from './MainTabNavigator';
import { logoutBriam } from '../services/briam';
import { clearSession, loadSession, Session } from '../utils/tokenStorage';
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
  useEffect(() => {
    loadSession()
      .then(setSession)
      .catch(() => setSession(null))
      .finally(() => setReady(true));
  }, []);
  const logout = async () => {
    const token = session?.tokenId;
    try {
      if (token) await logoutBriam(token);
    } catch {
      /* logoutBriam tidak melempar; tetap lanjut hapus sesi lokal */
    }
    try {
      await clearSession();
    } finally {
      setSession(null);
    }
    // Hanya tercapai bila clearSession selesai tanpa error (bila melempar, error tetap diteruskan).
    snackbar.show(t('auth.logout.success'));
  };
  // Saat memuat sesi, splash animasi masih menutupi layar; cukup tampilkan latar.
  if (!ready) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  return (
    <FadeIn key={session ? 'main' : 'login'}>
      {session ? <MainTabNavigator session={session} onLogout={logout} /> : <LoginScreen onLoggedIn={setSession} />}
    </FadeIn>
  );
}
