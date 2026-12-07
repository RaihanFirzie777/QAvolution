// src/navigation/RootNavigator.tsx
// Saat cold start menghapus sesi tersimpan kecuali biometrik aktif, lalu memilih LoginScreen atau MainTabNavigator.
// Sesi berakhir otomatis setelah INACTIVITY_TIMEOUT_MS tanpa sentuhan (inactivity logout).
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import LoginScreen from '../screens/LoginScreen';
import MainTabNavigator from './MainTabNavigator';
import { shouldClearSessionOnColdStart } from './coldStart';
import { logoutBriam } from '../services/briam';
import { clearSession, Session } from '../utils/tokenStorage';
import { loadBiometricEnabled } from '../utils/biometric';
import { useInactivityLogout } from '../utils/inactivity';
import { FadeIn } from '../components/ui';
import SessionGuard from '../components/SessionGuard';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nProvider';
import { useSnackbar } from '../components/SnackbarProvider';

export default function RootNavigator() {
  const { c } = useTheme();
  const { t } = useI18n();
  const snackbar = useSnackbar();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  // Cold start (termasuk setelah di-kill pengguna atau dimatikan OS): sesi tersimpan
  // TIDAK dipulihkan di sini. Bila biometrik tidak aktif, sesi dihapus sekali lalu login
  // tampil (Requirement 13.1 dan 13.2). Revisi A14 (opsi 1): bila biometrik aktif
  // (loadBiometricEnabled true), sesi dibiarkan agar login biometrik di Layar_Login
  // memakainya (Requirement 86.2). Gagal baca flag dianggap tidak aktif, jadi sesi dihapus.
  // Kegagalan clearSession diabaikan tanpa snackbar. Pindah ke latar belakang lalu kembali
  // tidak me-mount ulang RootNavigator, jadi efek ini tidak jalan lagi (aturan 10 menit di SessionGuard).
  // PAT Confluence disimpan di key terpisah dan tidak tersentuh.
  useEffect(() => {
    loadBiometricEnabled()
      .catch(() => false)
      .then((enabled) => (shouldClearSessionOnColdStart(enabled) ? clearSession() : undefined))
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);

  // Mengakhiri sesi: cabut token BRIAM, hapus sesi lokal, lalu null-kan state.
  // Snackbar hanya tampil bila clearSession sukses, kecuali showOnFailure (sesi habis).
  // Bila clearSession melempar, error diteruskan (perilaku logout lama).
  const endSession = async (messageKey: string, showOnFailure: boolean) => {
    const token = session?.tokenId;
    try {
      if (token) await logoutBriam(token);
    } catch {
      /* logoutBriam tidak melempar; tetap lanjut hapus sesi lokal */
    }
    try {
      await clearSession();
    } catch (e) {
      if (showOnFailure) {
        setSession(null);
        snackbar.show(t(messageKey));
        return;
      }
      setSession(null);
      throw e;
    }
    setSession(null);
    snackbar.show(t(messageKey));
  };

  const logout = () => endSession('auth.logout.success', false);

  const handleExpire = () => {
    endSession('auth.session.expired', true).catch(() => {});
  };

  // Inactivity logout: dipasang pada View paling luar untuk menangkap sentuhan di mana saja.
  // Logout otomatis setelah INACTIVITY_TIMEOUT_MS tanpa sentuhan.
  const touchProps = useInactivityLogout(session !== null, () => {
    endSession('auth.session.inactivity', true).catch(() => {});
  });

  if (!ready) return <View style={{ flex: 1, backgroundColor: c.bg }} />;

  return (
    <FadeIn key={session ? 'main' : 'login'}>
      <View style={{ flex: 1 }} {...touchProps}>
        {session ? (
          <SessionGuard active={session !== null} onExpire={handleExpire}>
            <MainTabNavigator session={session} onLogout={logout} />
          </SessionGuard>
        ) : (
          <LoginScreen onLoggedIn={setSession} />
        )}
      </View>
    </FadeIn>
  );
}
