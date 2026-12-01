// src/navigation/MainTabNavigator.tsx
// Menu utama: isi tab terpilih + tab bar bawah (Req 1.1, 1.3, 1.5, 1.6).
// Setiap layar tab menggambar AppBar-nya sendiri. Semua menu berjalan di dalam
// StoreProvider; gagal simpan ditampilkan sebagai banner (Req 11.6).

import React, { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import MainTabBar, { type MainTab } from './MainTabBar';
import { Session } from '../utils/tokenStorage';
import { StoreProvider, useStore } from '../store/StoreProvider';
import { FadeIn, LoadingSkeleton, Notice, Screen } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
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
  const { t, tm } = useI18n();
  const { loading, saveError } = useStore();
  const [tab, setTab] = useState<MainTab>('dashboard');
  // Scenario flow overlay: null when closed, otherwise the step and project it shows.
  const [flow, setFlow] = useState<ScenarioFlowState | null>(null);

  const renderTab = () => {
    switch (tab) {
      case 'dashboard':
        return (
          <DashboardScreen
            session={session}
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
    <Screen>
      {saveError && (
        <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16 }}>
          <Notice text={tm(saveError)} tone="danger" icon="alert-circle-outline" />
        </View>
      )}

      <View style={{ flex: 1 }}>
        {loading ? (
          <View style={{ paddingTop: insets.top }}>
            <LoadingSkeleton label={t('common.loading')} />
          </View>
        ) : flow ? (
          <FadeIn key={`flow-${flow.step}`}>
            <ScenarioFlow
              flow={flow}
              session={session}
              onChange={setFlow}
              onClose={() => {
                setFlow(null);
                setTab('dashboard');
              }}
            />
          </FadeIn>
        ) : (
          <FadeIn key={`tab-${tab}`}>{renderTab()}</FadeIn>
        )}
      </View>

      {!flow && !loading && <MainTabBar active={tab} onChange={setTab} />}
    </Screen>
  );
}
