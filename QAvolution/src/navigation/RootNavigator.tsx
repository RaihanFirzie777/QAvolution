// src/navigation/RootNavigator.tsx
// Saat cold start menghapus sesi tersimpan kecuali biometrik aktif, lalu memilih LoginScreen atau MainTabNavigator.
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import LoginScreen from '../screens/LoginScreen';
import MainTabNavigator from './MainTabNavigator';
import { shouldClearSessionOnColdStart } from './coldStart';
import { logoutBriam } from '../services/briam';
import { clearSession, Session } from '../utils/tokenStorage';
import { loadBiometricEnabled } from '../utils/biometric';
import { loadLastPn } from '../utils/lastPn';
import { loadOnboardingSeen, saveOnboardingSeen, shouldMarkSeenOnLogin, shouldShowOnboarding } from '../utils/onboarding';
import OnboardingScreen from '../screens/OnboardingScreen';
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
  const [onboarding, setOnboarding] = useState<'pending' | 'done'>('done');
  // Salinan flag "sudah lihat" di memori; false bila belum tersimpan.
  const seenRef = useRef(false);
  // Cold start (termasuk setelah di-kill pengguna atau dimatikan OS): sesi tersimpan
  // TIDAK dipulihkan di sini. Bila biometrik tidak aktif, sesi dihapus sekali lalu login
  // tampil (Requirement 13.1 dan 13.2). Revisi A14 (opsi 1): bila biometrik aktif
  // (loadBiometricEnabled true), sesi dibiarkan agar login biometrik di Layar_Login
  // memakainya (Requirement 86.2). Gagal baca flag dianggap tidak aktif, jadi sesi dihapus.
  // Kegagalan clearSession diabaikan tanpa snackbar. Pindah ke latar belakang lalu kembali
  // tidak me-mount ulang RootNavigator, jadi efek ini tidak jalan lagi (aturan 10 menit di SessionGuard).
  // PAT Confluence disimpan di key terpisah dan tidak tersentuh.
  useEffect(() => {
    const bio = loadBiometricEnabled().catch(() => false);
    const clear = bio
      .then((enabled) => (shouldClearSessionOnColdStart(enabled) ? clearSession() : undefined))
      .catch(() => undefined);
    // Gerbang onboarding (Requirement 40 dan 41): tampil di setiap pembukaan selama belum pernah login
    // berhasil (belum ada penanda, tanpa PN tersimpan, tanpa biometrik). Pengguna lama (pernah login)
    // ditandai sudah lihat otomatis (Requirement 40.6); pengguna baru ditandai saat login berhasil.
    // Gagal baca flag dianggap sudah lihat, jadi langsung ke login (Requirement 40.8).
    const gate = Promise.all([
      loadOnboardingSeen().catch(() => true),
      loadLastPn().catch(() => ''),
      bio,
    ])
      .then(([seen, lastPn, enabled]) => {
        const hasLastPn = lastPn !== '';
        seenRef.current = seen;
        if (shouldShowOnboarding({ seen, hasLastPn, biometricEnabled: enabled, hasSession: false })) {
          setOnboarding('pending');
        } else if (!seen && (hasLastPn || enabled)) {
          seenRef.current = true;
          void saveOnboardingSeen();
        }
      })
      .catch(() => undefined);
    Promise.all([clear, gate]).finally(() => setReady(true));
  }, []);

  // Lewati dan Lanjut ke login hanya membuka login; penanda TIDAK disimpan di sini (Requirement 41).
  const finishOnboarding = () => {
    setOnboarding('done');
  };
  // Penanda onboarding disimpan saat login berhasil (termasuk jalur biometrik), tanpa menunggu.
  const handleLoggedIn = (s: Session) => {
    if (shouldMarkSeenOnLogin(seenRef.current)) {
      seenRef.current = true;
      void saveOnboardingSeen();
    }
    setSession(s);
  };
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
        // Sesi habis: pengguna tetap harus login ulang.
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
    endSession('auth.session.expired', true).catch(() => {
      /* sudah ditangani di endSession */
    });
  };
  // Saat memuat sesi, splash animasi masih menutupi layar; cukup tampilkan latar.
  if (!ready) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  const showOnboarding = onboarding === 'pending';

  return (
    <FadeIn key={session ? 'main' : showOnboarding ? 'onboarding' : 'login'}>
      {session ? (
        <SessionGuard active={session !== null} onExpire={handleExpire}>
          <MainTabNavigator session={session} onLogout={logout} />
        </SessionGuard>
      ) : showOnboarding ? (
        <OnboardingScreen onDone={finishOnboarding} />
      ) : (
        <LoginScreen onLoggedIn={handleLoggedIn} />
      )}
    </FadeIn>
  );
}
