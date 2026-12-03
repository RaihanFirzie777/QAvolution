// src/navigation/MainTabNavigator.tsx
// Main Menu: the selected tab content and the four-tab bottom bar (Req 1.1, 1.3, 1.5, 1.6).
// Each tab screen draws its own AppBar. The whole menu runs inside StoreProvider;
// a failed save is shown as a banner (Req 11.6).

import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import MainTabBar, { type MainTab } from './MainTabBar';
import { OverlayStackProvider, useBackClosable, useOverlayStackRef } from './OverlayStack';
import { resolveBackAction } from './backAction';
import { Session } from '../utils/tokenStorage';
import { StoreProvider, useStore } from '../store/StoreProvider';
import { isDeleteLocked } from '../store/deletion';
import { FadeIn, LoadingSkeleton, Notice, Screen } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import LogoutDialog from '../components/LogoutDialog';
import { SnackbarProvider } from '../components/SnackbarProvider';
import DashboardScreen from '../screens/DashboardScreen';
import HistoryScreen from '../screens/HistoryScreen';
import ProfileScreen from '../screens/ProfileScreen';
import ScenarioFlow, { type ScenarioFlowState } from '../screens/scenario/ScenarioFlow';
import WorkspaceScreen from '../screens/WorkspaceScreen';

type Props = { session: Session; onLogout: () => void | Promise<void> };

export default function MainTabNavigator({ session, onLogout }: Props) {
  return (
    <OverlayStackProvider>
      <StoreProvider>
        <SnackbarProvider>
          <MainTabContent session={session} onLogout={onLogout} />
        </SnackbarProvider>
      </StoreProvider>
    </OverlayStackProvider>
  );
}

function MainTabContent({ session, onLogout }: Props) {
  const insets = useSafeAreaInsets();
  const { t, tm } = useI18n();
  const { loading, saveError } = useStore();
  const [tab, setTab] = useState<MainTab>('dashboard');
  // Scenario flow overlay: null when closed, otherwise the step and project it shows.
  const [flow, setFlow] = useState<ScenarioFlowState | null>(null);

  // Back_Handler (Req 8, 9, 10, 11). The listener reads the latest tab and overlay
  // count through refs, so it never works with stale values.
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const stackRef = useOverlayStackRef();

  // Logout dialog (Req 9). logoutBusy disables the buttons. logoutBusyRef blocks a second
  // call in the same tick, before React has re-rendered with the disabled state.
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const logoutBusyRef = useRef(false);
  useBackClosable(logoutOpen, () => setLogoutOpen(false));

  const handleLogout = () => {
    if (logoutBusyRef.current) return;
    logoutBusyRef.current = true;
    setLogoutBusy(true);
    Promise.resolve()
      .then(() => onLogout())
      .catch(() => undefined)
      .finally(() => {
        logoutBusyRef.current = false;
        setLogoutBusy(false);
        setLogoutOpen(false);
      });
  };

  useEffect(() => {
    if (Platform.OS !== 'android' || flow !== null) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const action = resolveBackAction({
        flowOpen: false,
        openOverlays: stackRef.count(),
        tab: tabRef.current,
      });
      if (action === 'closeTopOverlay') {
        stackRef.closeTop();
      } else if (action === 'goDashboard') {
        setTab('dashboard');
      } else if (action === 'openLogout') {
        setLogoutOpen(true);
      }
      return true;
    });
    return () => sub.remove();
  }, [flow, stackRef]);

  const renderTab = () => {
    switch (tab) {
      case 'dashboard':
        return (
          <DashboardScreen
            session={session}
            onStartScenario={() => setFlow({ step: 'new', projectId: null })}
            onStartImport={() => setFlow({ step: 'import', projectId: null })}
            onResumeScenario={(projectId, step) => setFlow({ step, projectId })}
          />
        );
      case 'workspace':
        return (
          <WorkspaceScreen
            session={session}
            isLocked={(id) => flow !== null && isDeleteLocked(flow, id)}
            onOpenDashboard={() => setTab('dashboard')}
          />
        );
      case 'history':
        return <HistoryScreen />;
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

      <LogoutDialog
        visible={logoutOpen}
        busy={logoutBusy}
        onLogout={handleLogout}
        onCancel={() => setLogoutOpen(false)}
      />
    </Screen>
  );
}
