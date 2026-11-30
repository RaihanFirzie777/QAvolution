import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import LoginScreen from './src/screens/LoginScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import { clearSessionQuietly, loadSession, Session } from './src/services/storage';
import { colors } from './src/theme';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    loadSession()
      .then(setSession)
      .catch(() => setSession(null))
      .finally(() => setReady(true));
  }, []);

  const logout = async () => {
    try {
      await clearSessionQuietly();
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

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {session ? <DashboardScreen session={session} onLogout={logout} /> : <LoginScreen onLoggedIn={setSession} />}
    </SafeAreaProvider>
  );
}
