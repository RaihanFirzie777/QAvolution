// src/navigation/RootNavigator.tsx
// Memuat sesi tersimpan, lalu memilih LoginScreen atau MainTabNavigator.
// Dipindahkan apa adanya dari App.tsx (restrukturisasi folder).
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import LoginScreen from '../screens/LoginScreen';
import MainTabNavigator from './MainTabNavigator';
import { logoutBriam } from '../services/briam';
import { clearSession, loadSession, Session } from '../utils/tokenStorage';
import { colors } from '../constants/theme';
export default function RootNavigator() {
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
  };
  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.accent2} />
      </View>
    );
  }
  return session ? <MainTabNavigator session={session} onLogout={logout} /> : <LoginScreen onLoggedIn={setSession} />;
}
