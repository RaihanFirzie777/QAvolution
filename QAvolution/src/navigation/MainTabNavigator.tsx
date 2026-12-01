// src/navigation/MainTabNavigator.tsx
// Phase 3 Main Menu: gradient background, header, the selected tab content
// and the four-tab bottom bar (Req 1.1, 1.3, 1.5, 1.6).
// The whole menu runs inside StoreProvider; a failed save is surfaced as a
// visible Indonesian banner (Req 11.6).

import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import MainTabBar, { type MainTab } from './MainTabBar';
import { Session } from '../utils/tokenStorage';
import { StoreProvider, useStore } from '../store/StoreProvider';
import { colors } from '../constants/theme';
import DashboardScreen from '../screens/DashboardScreen';
import HistoryScreen from '../screens/HistoryScreen';
import ProfileScreen from '../screens/ProfileScreen';
import ScenarioFlow, { type ScenarioFlowState } from '../screens/scenario/ScenarioFlow';
import WorkspaceScreen from '../screens/WorkspaceScreen';

type Props = { session: Session; onLogout: () => void };

export default function MainTabNavigator({ session, onLogout }: Props) {
  return (
    <StoreProvider>
      <MainTabContent session={session} onLogout={onLogout} />
    </StoreProvider>
  );
}

function MainTabContent({ session, onLogout }: Props) {
  const insets = useSafeAreaInsets();
  const { loading, saveError } = useStore();
  const [tab, setTab] = useState<MainTab>('dashboard');
  // Scenario flow overlay: null when closed, otherwise the step and project it shows.
  const [flow, setFlow] = useState<ScenarioFlowState | null>(null);

  const renderTab = () => {
    switch (tab) {
      case 'dashboard':
        return (
          <DashboardScreen
            onStartScenario={() => setFlow({ step: 'new', projectId: null })}
            onResumeScenario={(projectId, step) => setFlow({ step, projectId })}
          />
        );
      case 'workspace':
        return <WorkspaceScreen onOpenDashboard={() => setTab('dashboard')} />;
      case 'history':
        return <HistoryScreen session={session} />;
      case 'profil':
        return <ProfileScreen session={session} onLogout={onLogout} />;
    }
  };

  return (
    <LinearGradient colors={[colors.bg1, colors.bg2, colors.bg3]} style={styles.fill}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.title}>
          QA<Text style={{ color: colors.accent2 }}>volution</Text>
        </Text>
        <Text style={styles.greeting}>Halo, {session.personalNumber}</Text>
      </View>

      {saveError && (
        <View style={styles.errorBox} accessibilityRole="alert">
          <Ionicons name="alert-circle" size={18} color={colors.danger} />
          <Text style={styles.errorText}>{saveError}</Text>
        </View>
      )}

      <View style={styles.fill}>
        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator size="large" color={colors.accent2} />
            <Text style={styles.loadingText}>Memuat data...</Text>
          </View>
        ) : flow ? (
          <ScenarioFlow
            flow={flow}
            session={session}
            onChange={setFlow}
            onClose={() => {
              setFlow(null);
              setTab('dashboard');
            }}
          />
        ) : (
          renderTab()
        )}
      </View>

      {!flow && <MainTabBar active={tab} onChange={setTab} />}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { paddingHorizontal: 24, paddingBottom: 8 },
  title: { fontSize: 28, fontWeight: '800', color: colors.text, letterSpacing: 0.5 },
  greeting: { color: colors.muted, fontSize: 14, marginTop: 2 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: colors.muted, fontSize: 14 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,107,107,0.12)',
    borderRadius: 10,
    padding: 10,
    marginHorizontal: 24,
    marginBottom: 8,
  },
  errorText: { color: colors.danger, flex: 1, fontSize: 13 },
});
