import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import {
  IBMPlexSans_400Regular,
  IBMPlexSans_500Medium,
  IBMPlexSans_600SemiBold,
  IBMPlexSans_700Bold,
} from '@expo-google-fonts/ibm-plex-sans';
import { IBMPlexMono_400Regular, IBMPlexMono_500Medium } from '@expo-google-fonts/ibm-plex-mono';
import RootNavigator from './src/navigation/RootNavigator';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';
import { I18nProvider, useI18n } from './src/i18n/I18nProvider';
import { ToastProvider } from './src/components/ui/Toast';
import { SnackbarProvider } from './src/components/SnackbarProvider';
import AnimatedSplash from './src/components/brand/AnimatedSplash';

// Tahan splash bawaan sampai font siap dan splash animasi menggantikannya.
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  // Jika font gagal dimuat, aplikasi tetap jalan dengan font sistem.
  const [fontsLoaded, fontError] = useFonts({
    IBMPlexSans_400Regular,
    IBMPlexSans_500Medium,
    IBMPlexSans_600SemiBold,
    IBMPlexSans_700Bold,
    IBMPlexMono_400Regular,
    IBMPlexMono_500Medium,
  });
  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <I18nProvider>
          <ToastProvider>
            <Shell />
          </ToastProvider>
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function Shell() {
  const { c, isDark } = useTheme();
  const { t } = useI18n();
  const [splash, setSplash] = useState(true);
  const hideNative = useCallback(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);
  const done = useCallback(() => setSplash(false), []);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={splash ? 'light' : isDark ? 'light' : 'dark'} />
      <SnackbarProvider>
        <RootNavigator />
      </SnackbarProvider>
      {splash && <AnimatedSplash onReady={hideNative} onDone={done} label={t('splash.label')} />}
    </View>
  );
}
