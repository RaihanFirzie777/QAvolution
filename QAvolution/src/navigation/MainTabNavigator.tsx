// src/navigation/MainTabNavigator.tsx
// Main Menu: the selected tab content and the four-tab bottom bar (Req 1.1, 1.3, 1.5, 1.6).
// Each tab screen draws its own AppBar. The whole menu runs inside StoreProvider;
// a failed save is shown as a banner (Req 11.6).
// SessionUiProvider (Phase 12 Enhancement 2, Requirement 66) membungkus isi menu di dalam CoachmarkProvider: filter,
// pencarian, dan halaman Defect Tracker serta Workspace bertahan saat pindah tab, dan hilang saat logout karena
// provider ikut dilepas bersama Main Menu.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import MainTabBar, { type MainTab } from './MainTabBar';
import { OverlayStackProvider, useBackClosable, useOverlayStackRef } from './OverlayStack';
import { resolveBackAction } from './backAction';
import { workspaceOpenTarget } from './scenarioBack';
import { SessionUiProvider } from './SessionUiState';
import { Session } from '../utils/tokenStorage';
import { createWorkspaceStorage } from '../services/workspaceSecureStorage';
import { StoreProvider, useStore } from '../store/StoreProvider';
import { isDeleteLocked } from '../store/deletion';
import { FadeIn, LoadingSkeleton, Notice, Screen } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import CoachmarkProvider, { useCoachmark } from '../components/coach/CoachmarkProvider';
import { tourStepsFor } from '../constants/coachSteps';
import { CoachGateContext } from '../hooks/useScreenTour';
import { loadCoachSeen, loadCoachSeenV2, loadCoachSeenV3, planTour, shouldStartTour } from '../utils/coachmark';
import LogoutDialog from '../components/LogoutDialog';
import DeleteRequestBanner from '../components/DeleteRequestBanner';
import { CollabInboxContext, useCollabInbox } from '../hooks/useCollabInbox';
import DashboardScreen from '../screens/DashboardScreen';
import DefectTrackerScreen from '../screens/DefectTrackerScreen';
import ProfileScreen from '../screens/ProfileScreen';
import ProjectDetailScreen from '../screens/ProjectDetailScreen';
import ScenarioFlow, { type ScenarioFlowState } from '../screens/scenario/ScenarioFlow';
import WorkspaceScreen from '../screens/WorkspaceScreen';

type Props = { session: Session; onLogout: () => void | Promise<void> };

export default function MainTabNavigator({ session, onLogout }: Props) {
  // State workspace dipisah per Personal Number dan kode bagikan disimpan di SecureStore (lihat workspaceSecureStorage).
  const workspaceStorage = useMemo(
    () => createWorkspaceStorage(AsyncStorage, SecureStore, session.personalNumber),
    [session.personalNumber],
  );
  return (
    <OverlayStackProvider>
      <StoreProvider storage={workspaceStorage}>
        <CoachmarkProvider>
          <SessionUiProvider>
            <MainTabContent session={session} onLogout={onLogout} />
          </SessionUiProvider>
        </CoachmarkProvider>
      </StoreProvider>
    </OverlayStackProvider>
  );
}

function MainTabContent({ session, onLogout }: Props) {
  const insets = useSafeAreaInsets();
  const { t, tm } = useI18n();
  const { state, loading, saveError, openProject } = useStore();
  const [tab, setTab] = useState<MainTab>('dashboard');
  // Scenario flow overlay: null when closed, otherwise the step and project it shows.
  const [flow, setFlow] = useState<ScenarioFlowState | null>(null);

  // Phase 11 Part 2 task 23.2 (Requirement 15.3): pengecekan berkala permintaan hapus project bersama. Dipicu saat
  // dipasang, saat tab berganti ke Dashboard atau Workspace, saat aplikasi kembali aktif, dan tiap 30 detik.
  const collabInbox = useCollabInbox(session, tab);
  // Banner persetujuan sedang tampil: tur coachmark menunggu (Requirement 17.4).
  const [bannerShown, setBannerShown] = useState(false);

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
    // Membuka project di editor atau run dihitung sebagai interaksi (tabel project terbaru di Dashboard).
    if (next !== null && next.projectId && (next.step === 'editor' || next.step === 'run')) {
      openProject(next.projectId);
    }
    // Asal Workspace dibawa saat editor project yang sama dibuka ulang, tidak ke run atau project lain.
    const keepFrom =
      next !== null &&
      next.from === undefined &&
      flow?.from === 'workspace' &&
      flow.projectId === next.projectId &&
      next.step === 'editor';
    setFlow(keepFrom ? { ...next, from: 'workspace' } : next);
  };
  // Pilih project di daftar Workspace: Draft langsung ke editor, lainnya ke Detail project (Req 110.1, 110.6).
  const openWorkspaceProject = (projectId: string) => {
    const project = state.projects.find((p) => p.id === projectId);
    if (project && workspaceOpenTarget(project) === 'editor') {
      setViewingProjectId(null);
      setFlow({ step: 'editor', projectId, from: 'workspace' });
      openProject(projectId);
      return;
    }
    setViewingProjectId(projectId);
    openProject(projectId);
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
  blockedRef.current = flow !== null || logoutOpen || viewingProjectId !== null || bannerShown;
  const startedMenusRef = useRef<Set<string>>(new Set());
  const screenReady = !loading && flow === null;
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const menu = tab;
    // Phase 11 Part 2 (Requirement 17.1): planTour memilih tur lengkap (belum v1), hanya fitur baru (sudah v1, belum
    // v2), atau tidak ada. Gagal membaca penanda dianggap sudah dilihat.
    void Promise.all([loadCoachSeen(menu), loadCoachSeenV2(menu), loadCoachSeenV3(menu)]).then(([seenV1, seenV2, seenV3]) => {
      if (cancelled) return;
      const plan = planTour({ menu, seenV1, seenV2, seenV3 });
      timer = setTimeout(() => {
        if (cancelled || tabRef.current !== menu || startedMenusRef.current.has(menu)) return;
        const blocked = blockedRef.current || stackRef.count() > 0 || coachActiveRef.current;
        if (!shouldStartTour({ seen: plan === 'none', ready: screenReady, blocked })) return;
        startedMenusRef.current.add(menu);
        startTour(menu, tourStepsFor(menu, plan), plan === 'whatsNew' ? 'whatsNew' : 'full');
      }, 500);
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [tab, screenReady, logoutOpen, viewingProjectId, bannerShown, startTour, stackRef]);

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
            onStartShareImport={(mode) =>
          changeFlow({ step: mode === 'restore' ? 'restoreImport' : 'shareImport', projectId: null })
        }
            // Draft dari My scenarios langsung ke editor, Approved ke run (Req 110.7, 110.8).
            // Tanpa asal workspace, jadi back kembali ke tab Dashboard (Req 110.9).
            // Step run mencatat asal Dashboard agar back menutup alur, bukan ke Detail project (Req 116.1).
            onResumeScenario={(projectId, step) =>
              changeFlow(step === 'run' ? { step, projectId, from: 'dashboard' } : { step, projectId })}
            // Project Completed dari tabel terbaru dibuka di Detail project (tab Workspace).
            onOpenProjectDetail={(projectId) => {
              setTab('workspace');
              setViewingProjectId(projectId);
              openProject(projectId);
            }}
            // Tautan "Lihat semua di Workspace": daftar penuh, bukan detail project yang mungkin masih terbuka.
            onOpenWorkspace={() => {
              setViewingProjectId(null);
              setTab('workspace');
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
              onContinue={(id, step, tcId) =>
                changeFlow(step === 'run' && tcId ? { step, projectId: id, focusTcId: tcId } : { step, projectId: id })}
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
        return <DefectTrackerScreen session={session} onBack={onBack} />;
      case 'profil':
        return <ProfileScreen session={session} onLogout={onLogout} onBack={onBack} />;
    }
  };

  // Tur layar baru (useScreenTour) menunggu bila banner persetujuan hapus sedang tampil (Requirement 17.4).
  const coachGate = useMemo(() => ({ bannerShown }), [bannerShown]);

  return (
    <CollabInboxContext.Provider value={collabInbox}>
    <CoachGateContext.Provider value={coachGate}>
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

      {/* Banner non-modal di atas tab bar; tab bar tidak tertutup. Selalu terpasang agar penghapusan yang sedang
          berjalan tidak terputus; tersembunyi saat alur scenario terbuka, data dimuat, atau tur berjalan. */}
      <DeleteRequestBanner
        session={session}
        visible={!flow && !loading && coachActive === null}
        onShownChange={setBannerShown}
      />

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
    </CoachGateContext.Provider>
    </CollabInboxContext.Provider>
  );
}
