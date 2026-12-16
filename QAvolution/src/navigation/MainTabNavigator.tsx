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
import { workspaceOpenTarget } from './scenarioBack';
import { Session } from '../utils/tokenStorage';
import { StoreProvider, useStore } from '../store/StoreProvider';
import { isDeleteLocked } from '../store/deletion';
import { FadeIn, LoadingSkeleton, Notice, Screen } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import CoachmarkProvider, { useCoachmark } from '../components/coach/CoachmarkProvider';
import { COACH_STEPS_BY_MENU } from '../constants/coachSteps';
import { loadCoachSeen, shouldStartTour } from '../utils/coachmark';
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
        <CoachmarkProvider>
          <MainTabContent session={session} onLogout={onLogout} />
        </CoachmarkProvider>
      </StoreProvider>
    </OverlayStackProvider>
  );
}

function MainTabContent({ session, onLogout }: Props) {
  const insets = useSafeAreaInsets();
  const { t, tm } = useI18n();
  const { state, loading, saveError } = useStore();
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
    // Asal Workspace dibawa antara editor dan review project yang sama, tidak ke run atau project lain.
    const keepFrom =
      next !== null &&
      next.from === undefined &&
      flow?.from === 'workspace' &&
      flow.projectId === next.projectId &&
      (next.step === 'editor' || next.step === 'review');
    setFlow(keepFrom ? { ...next, from: 'workspace' } : next);
  };
  // Pilih project di daftar Workspace: Draft langsung ke editor, lainnya ke Detail project (Req 110.1, 110.6).
  const openWorkspaceProject = (projectId: string) => {
    const project = state.projects.find((p) => p.id === projectId);
    if (project && workspaceOpenTarget(project) === 'editor') {
      setViewingProjectId(null);
      setFlow({ step: 'editor', projectId, from: 'workspace' });
      return;
    }
    setViewingProjectId(projectId);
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

  // Coachmark per menu (Req 42). Tur mulai 500 ms setelah tab aktif, hanya bila belum dilihat, layar siap,
  // dan tidak ada flow, dialog, detail project, overlay lain, atau tur yang sedang berjalan.
  const { startTour, active: coachActive } = useCoachmark();
  const coachActiveRef = useRef(coachActive !== null);
  coachActiveRef.current = coachActive !== null;
  const blockedRef = useRef(false);
  blockedRef.current = flow !== null || logoutOpen || viewingProjectId !== null;
  const startedMenusRef = useRef<Set<string>>(new Set());
  const screenReady = !loading && flow === null;
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const menu = tab;
    void loadCoachSeen(menu).then((seen) => {
      if (cancelled) return;
      timer = setTimeout(() => {
        if (cancelled || tabRef.current !== menu || startedMenusRef.current.has(menu)) return;
        const blocked = blockedRef.current || stackRef.count() > 0 || coachActiveRef.current;
        if (!shouldStartTour({ seen, ready: screenReady, blocked })) return;
        startedMenusRef.current.add(menu);
        startTour(menu, COACH_STEPS_BY_MENU[menu]);
      }, 500);
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [tab, screenReady, logoutOpen, viewingProjectId, startTour, stackRef]);

  useEffect(() => {
    if (Platform.OS !== 'android' || flow !== null) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // Saat tur aktif, back dipegang overlay coachmark (onRequestClose): jangan pindah tab atau keluar app.
      if (coachActiveRef.current) return true;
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
    // Tombol back AppBar memakai resolveBackAction (selalu ke Dashboard); Dashboard tidak punya tombol back.
    const onBack =
      tab === 'dashboard'
        ? undefined
        : () => {
            const action = resolveBackAction({
              flowOpen: false,
              openOverlays: 0,
              tab,
              projectDetailOpen: false,
            });
            if (action === 'goDashboard') setTab('dashboard');
          };
    switch (tab) {
      case 'dashboard':
        return (
          <DashboardScreen
            session={session}
            onStartScenario={() => changeFlow({ step: 'new', projectId: null })}
            onStartImport={() => changeFlow({ step: 'import', projectId: null })}
            // Draft dari My scenarios langsung ke editor, Approved ke run (Req 110.7, 110.8).
            // Tanpa asal workspace, jadi back kembali ke tab Dashboard (Req 110.9).
            // Step run mencatat asal Dashboard agar back menutup alur, bukan ke Detail project (Req 116.1).
            onResumeScenario={(projectId, step) =>
              changeFlow(step === 'run' ? { step, projectId, from: 'dashboard' } : { step, projectId })}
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
            onOpenProject={openWorkspaceProject}
            onBack={onBack}
          />
        );
      case 'history':
        return <HistoryScreen session={session} onBack={onBack} />;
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
                // Kembali ke tab asal alur (tab tidak berubah selama alur terbuka); from workspace
                // tetap ke Workspace (Req 110.5).
                const backTab: MainTab = flow.from === 'workspace' ? 'workspace' : tab;
                changeFlow(null);
                setTab(backTab);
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
