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
import { tabBackTarget } from './tabBack';
import { resumeOpensDetail } from './scenarioBack';
import { Session } from '../utils/tokenStorage';
import { StoreProvider, useStore } from '../store/StoreProvider';
import { isDeleteLocked } from '../store/deletion';
import { FadeIn, LoadingSkeleton, Notice, Screen } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import LogoutDialog from '../components/LogoutDialog';
import DashboardScreen from '../screens/DashboardScreen';
import HistoryScreen from '../screens/HistoryScreen';
import ProfileScreen from '../screens/ProfileScreen';
import ProjectDetailScreen from '../screens/ProjectDetailScreen';
import ScenarioFlow, { type ScenarioFlowState } from '../screens/scenario/ScenarioFlow';
import WorkspaceScreen from '../screens/WorkspaceScreen';

type Props = { session: Session; onLogout: () => void | Promise<void> };

export default function MainTabNavigator({ session, onLogout }: Props) {
  return (
    <OverlayStackProvider>
      <StoreProvider>
        <MainTabContent session={session} onLogout={onLogout} />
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
  // Phase 9: project whose detail is open in the Workspace tab (null = list).
  const [viewingProjectId, setViewingProjectId] = useState<string | null>(null);
  const viewingRef = useRef(viewingProjectId);
  viewingRef.current = viewingProjectId;
  const changeFlow = (next: ScenarioFlowState | null) => {
    setViewingProjectId(null);
    setFlow(next);
  };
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
        projectDetailOpen: tabRef.current === 'workspace' && viewingRef.current !== null,
      });
      if (action === 'closeTopOverlay') {
        stackRef.closeTop();
      } else if (action === 'closeProjectDetail') {
        setViewingProjectId(null);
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
    // Back button only for tabs with a back target (Dashboard has none).
    const onBack = tabBackTarget(tab) !== null ? () => setTab(tabBackTarget(tab) ?? 'dashboard') : undefined;
    switch (tab) {
      case 'dashboard':
        return (
          <DashboardScreen
            session={session}
            onStartScenario={() => changeFlow({ step: 'new', projectId: null })}
            onStartImport={() => changeFlow({ step: 'import', projectId: null })}
            onResumeScenario={(projectId, step) => {
              // Task 87.1 (Req 70.1): Draft dibuka di Detail project di Workspace, seperti Workspace > Draft.
              if (resumeOpensDetail(step)) {
                setFlow(null);
                setTab('workspace');
                setViewingProjectId(projectId);
                return;
              }
              changeFlow({ step, projectId });
            }}
          />
        );
      case 'workspace':
        if (viewingProjectId !== null) {
          return (
            <ProjectDetailScreen
              projectId={viewingProjectId}
              session={session}
              onBack={() => setViewingProjectId(null)}
              onContinue={(id, step) => changeFlow({ step, projectId: id })}
              isLocked={(id) => flow !== null && isDeleteLocked(flow, id)}
            />
          );
        }
        return (
          <WorkspaceScreen
            session={session}
            isLocked={(id) => flow !== null && isDeleteLocked(flow, id)}
            onOpenDashboard={() => setTab('dashboard')}
            onOpenProject={setViewingProjectId}
            onBack={onBack}
          />
        );
      case 'history':
        return <HistoryScreen onBack={onBack} />;
      case 'profil':
        return <ProfileScreen session={session} onLogout={onLogout} onBack={onBack} />;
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
              onChange={changeFlow}
              onClose={() => {
                changeFlow(null);
                setTab('dashboard');
              }}
              onOpenProject={(projectId) => {
                // Keluar dari run: buka Detail_Project project itu di tab Workspace (Req 44.4).
                setFlow(null);
                setTab('workspace');
                setViewingProjectId(projectId);
              }}
            />
          </FadeIn>
        ) : (
          <FadeIn key={`tab-${tab}`}>{renderTab()}</FadeIn>
        )}
      </View>

      {!flow && !loading && <MainTabBar active={tab} onChange={(next) => {
          setViewingProjectId(null);
          setTab(next);
        }} />}

      <LogoutDialog
        visible={logoutOpen}
        busy={logoutBusy}
        onLogout={handleLogout}
        onCancel={() => setLogoutOpen(false)}
      />
    </Screen>
  );
}
