// src/screens/ProjectDetailScreen.tsx
// Phase 9 task 3.1: detail satu project. Tombol Hapus memakai HapusDialog (atau pilihan hapus bersama).
// Phase 13 (Requirement 73): Kartu_Ringkasan_Run (RunSummaryCard) untuk Run_Terbaru (run terbaru, atau run pratinjau
// di memori bila belum ada run).
// Phase 13 Part 2 (Requirement 82 sampai 85): tanpa breadcrumb; ⋮ di header membuka Sheet_Aksi_Proyek (Mark as done,
// Preview SC Page, Share Project & Code, Hapus); tombol "Continue testing" tunggal (tidak untuk Completed); chip Jira,
// Set, dan Collaborators yang masing-masing membuka bottom sheet; Recent Activity (In Progress) atau kartu Test Cases
// (Completed) yang membuka Continue Testing dengan TC tertentu.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, RefreshControl, View } from 'react-native';

import ChoiceDialog from '../components/ChoiceDialog';
import CoachTarget from '../components/coach/CoachTarget';
import { useCoachScroller } from '../components/coach/useCoachScroller';
import DeleteFlowDialogs from '../components/DeleteFlowDialogs';
import DeleteRequestCard, { showDeleteRequestCard } from '../components/DeleteRequestCard';
import { jiraBrowseUrl } from '../components/defect/defectTone';
import HapusDialog from '../components/HapusDialog';
import JiraTaskDialog from '../components/JiraTaskDialog';
import CollaboratorsSheet from '../components/project/CollaboratorsSheet';
import JiraTaskSheet from '../components/project/JiraTaskSheet';
import JiraTestSetSheet from '../components/project/JiraTestSetSheet';
import ProjectActionsSheet from '../components/project/ProjectActionsSheet';
import ProjectChips from '../components/project/ProjectChips';
import RecentActivityList from '../components/project/RecentActivityList';
import RunSummaryCard from '../components/project/RunSummaryCard';
import TestCasesCard from '../components/project/TestCasesCard';
import SharedSyncBar from '../components/SharedSyncBar';
import { useSnackbar } from '../components/SnackbarProvider';
import { useConfirmDialog } from '../components/useConfirmDialog';
import { AppBar, Button, Content, EmptyState, IconButton, Screen, Tag, Txt, type Tone } from '../components/ui';
import { COACH_SCREEN_STEPS } from '../constants/coachSteps';
import { PRODUCT_APPS } from '../constants/config';
import { useScreenTour } from '../hooks/useScreenTour';
import { useCollaboratorRefresh } from '../hooks/useCollaboratorRefresh';
import { useCollabInboxApi } from '../hooks/useCollabInbox';
import { useSharedDeletion } from '../hooks/useSharedDeletion';
import { useShareProject } from '../hooks/useShareProject';
import { useSharedSync } from '../hooks/useSharedSync';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../theme/ThemeProvider';
import { pullRefreshResult } from '../utils/detailRefresh';
import { useBackClosable } from '../navigation/OverlayStack';
import { runsOfProject } from '../store/deletion';
import { draftContinueStep } from '../store/draftSave';
import { allRecordedPassOrFail, projectProgress, savedResultOf, savedResultsOf } from '../store/projectProgress';
import { previewRunFor, scenarioTestCasesForProject, type ProjectJiraTask } from '../store/scenario';
import { jiraTestSetRowState, showJiraTestSetRow } from '../store/scenarioJira';
import { useStore } from '../store/StoreProvider';
import type { ProjectRun, ProjectStatus, RunTester } from '../types/scenario';
import type { Session } from '../types/session';
import { projectStatusKey } from '../utils/breadcrumbSteps';
import { screenScope } from '../utils/coachmark';
import { collaboratorSummary, showCollaborators } from '../utils/collaborators';
import { requestStatus } from '../utils/deleteApproval';
import { copyText } from '../utils/clipboard';
import { haptic } from '../utils/haptics';
import { projectActionStates } from '../utils/projectActions';
import { keyFromUrl } from '../utils/projectSummary';
import { recentActivity } from '../utils/recentActivity';
import { showSyncBar } from '../utils/sharedSyncView';
import ScPreviewScreen from './ScPreviewScreen';

export type ProjectDetailScreenProps = {
  projectId: string;
  /** BRIAM login session; null when unavailable. */
  session: Session | null;
  onBack: () => void;
  /** True bila project sedang dipakai ScenarioFlow. Menonaktifkan Hapus. */
  isLocked?: (projectId: string) => boolean;
  /**
   * Lanjutkan project: Draft ke editor (Req 9.13), Approved ke run (task 33.1). Phase 13 Part 2 (Requirement 85.7,
   * 85.8, 86.1): `tcId` membuka run dengan TC itu terbuka (Recent Activity atau kartu Test Cases, termasuk
   * Completed yang dibuka read-only).
   */
  onContinue?: (projectId: string, step: 'editor' | 'run', tcId?: string) => void;
};

/** Tone Tag status (Requirement 82.3): Completed hijau, In Progress kuning, Draft netral. */
const STATUS_TONE: Record<ProjectStatus, Tone> = {
  Draft: 'neutral',
  Approved: 'warn',
  Completed: 'ok',
};

function productName(productId: string): string {
  return PRODUCT_APPS.find((p) => p.id === productId)?.name ?? productId;
}

function timeOf(iso: string): number {
  const v = Date.parse(iso);
  return Number.isNaN(v) ? Number.NEGATIVE_INFINITY : v;
}

/** Runs by non-increasing finishedAt; ties by id descending. */
function newestFirst(runs: ProjectRun[]): ProjectRun[] {
  return [...runs].sort((a, b) => {
    const d = timeOf(b.finishedAt) - timeOf(a.finishedAt);
    if (d !== 0 && !Number.isNaN(d)) return d;
    return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
  });
}

export default function ProjectDetailScreen({ projectId, session, onBack, isLocked, onContinue }: ProjectDetailScreenProps) {
  const { state, deleteScenarioProject, markProjectCompleted, setProjectJiraTask, syncJiraTestsForProjectNow } = useStore();
  const { t, tm } = useI18n();
  const { c } = useTheme();
  const snackbar = useSnackbar();
  const [pendingDelete, setPendingDelete] = useState<{ projectId: string; title: string; runCount: number } | null>(null);
  const [deleting, setDeleting] = useState(false);
  // Phase 11 Part 2 task 23.2 (Requirement 15.1): pilihan hapus untuk project Approved yang punya SC Page.
  const [choiceOpen, setChoiceOpen] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const { confirm: confirmExecute, dialog: executeDialog } = useConfirmDialog();
  const inbox = useCollabInboxApi();
  const runner = useSharedDeletion({
    session,
    onRequested: (id, request, existing) => {
      inbox.setRequest(id, request);
      snackbar.show(t(existing ? 'cdel.snack.existing' : 'cdel.snack.requested'));
      void inbox.refresh();
    },
    onDeleted: () => onBack(),
  });

  // Back Android menutup dialog hapus (tidak saat sedang menghapus).
  useBackClosable(pendingDelete !== null, () => {
    if (!deleting) setPendingDelete(null);
  });
  useBackClosable(choiceOpen, () => setChoiceOpen(false));
  // Phase 12 task 40.2 (Requirement 32.3, 32.9): Layar_Preview sebagai sub-layar penuh. Back sistem menutupnya.
  const [previewOpen, setPreviewOpen] = useState(false);
  useBackClosable(previewOpen, () => setPreviewOpen(false));
  // Phase 12 task 52.3 (Requirement 50.4, 50.7): dialog Jira Task. State dideklarasikan sebelum return bersyarat;
  // JiraTaskDialog mendaftarkan entri OverlayStack-nya sendiri lewat useBackClosable(visible && !checking, onClose).
  const [jiraTaskOpen, setJiraTaskOpen] = useState(false);
  // Phase 13 Part 2 (Requirement 82.2, 83): Sheet_Aksi_Proyek dari ⋮ dan sheet chip Jira, Set, Collaborators. Back
  // sistem ditangani FilterSheetFrame. Konfirmasi Mark as done lewat dialog aplikasi.
  const [actionsOpen, setActionsOpen] = useState(false);
  const [jiraSheetOpen, setJiraSheetOpen] = useState(false);
  const [setSheetOpen, setSetSheetOpen] = useState(false);
  const [collabOpen, setCollabOpen] = useState(false);
  const { confirm: confirmComplete, dialog: completeDialog } = useConfirmDialog();
  // Phase 13 task 74.2 (Requirement 76.8): tombol "Buat Test Set dan Test". Satu sinkronisasi sekaligus (ref), dan
  // snackbar tidak ditampilkan setelah layar ditutup.
  const [jiraSyncing, setJiraSyncing] = useState(false);
  const jiraSyncingRef = useRef(false);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  // Status permintaan hapus diperbarui saat layar dibuka (selanjutnya oleh pengecekan berkala di MainTabNavigator).
  useEffect(() => {
    void inbox.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const project = state.projects.find((p) => p.id === projectId);
  const runs = useMemo(() => newestFirst(runsOfProject(state, projectId)), [state, projectId]);
  const testCases = useMemo(() => scenarioTestCasesForProject(state, projectId), [state, projectId]);

  // Run pratinjau di memori untuk project tanpa run. Tidak disimpan ke store.
  const personalNumber = session?.personalNumber ?? '';
  const previewRun = useMemo(() => {
    if (!project || runs.length > 0 || testCases.length === 0) return null;
    const tester: RunTester = { personalNumber, displayName: null };
    return previewRunFor(project, testCases, savedResultsOf(state, projectId), tester, new Date());
  }, [state, project, projectId, runs.length, testCases, personalNumber]);

  const locked = isLocked?.(projectId) ?? false;

  // Phase 11 task 8.1: sinkronisasi hanya aktif untuk Project_Tertaut (hook tidak membaca halaman untuk project lain).
  const sync = useSharedSync(projectId, session);
  // Phase 11 Part 2 task 21.1: Pembuat menyegarkan daftar collaborator satu kali saat layar dibuka.
  const collab = useCollaboratorRefresh(projectId, session);
  // Phase 13 task 117.2 (Requirement 119): tarik-untuk-segarkan. Satu proses sekaligus (ref), tanpa snackbar setelah unmount.
  const [refreshing, setRefreshing] = useState(false);
  const refreshingRef = useRef(false);
  // Phase 13 task 73.2 (Requirement 78): share, salin link berkode, dan buat kode baru untuk Sheet_Aksi_Proyek dan
  // sheet Collaborators. Dipanggil sebelum return bersyarat (aturan hook); dialog konfirmasinya dirender di bawah.
  const share = useShareProject({
    projectId,
    title: project?.title ?? '',
    scPageUrl: project?.scPage?.pageUrl,
    session,
  });
  // Tur mini hanya untuk project yang punya SC Page (Pembuat atau project tertaut), Requirement 17.2.
  const coachScroll = useCoachScroller(screenScope('projectDetail'));
  useScreenTour('projectDetail', COACH_SCREEN_STEPS.projectDetail, showCollaborators(project));

  const deleteRequest = inbox.requests[projectId] ?? null;
  const deleteRequestActive = deleteRequest !== null && ['pending', 'approved'].includes(requestStatus(deleteRequest, Date.now()));

  const onPullRefresh = async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);
    try {
      const outcomes = await Promise.all([sync.refreshNow(), collab.refreshNow(), inbox.refresh().then(() => null)]);
      if (!mountedRef.current) return;
      const result = pullRefreshResult(outcomes);
      snackbar.show(
        result.ok ? t('ws.detail.refreshDone') : t('ws.detail.refreshFailed', { message: tm(result.message) }),
      );
    } catch {
      // Pengaman: semua sumber tidak menolak; spinner tetap dilepas di finally.
    } finally {
      refreshingRef.current = false;
      if (mountedRef.current) setRefreshing(false);
    }
  };

  const cancelDeleteRequestNow = async () => {
    if (cancelBusy) return;
    setCancelBusy(true);
    try {
      const res = await inbox.cancelRequest(projectId);
      if (res.ok) {
        haptic.success();
        snackbar.show(t('cdel.snack.cancelled'));
      } else {
        haptic.error();
        snackbar.show(t('cdel.err.cancel', { message: res.message }));
      }
    } finally {
      setCancelBusy(false);
    }
  };

  const confirmDelete = () => {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    try {
      const res = deleteScenarioProject(pendingDelete.projectId);
      setPendingDelete(null);
      if (res.ok) {
        haptic.success();
        snackbar.show(t('sc.snack.projectDeleted'));
        onBack();
      } else {
        haptic.error();
      }
    } finally {
      setDeleting(false);
    }
  };

  // Semua hook sudah dipanggil di atas; Layar_Preview menggantikan isi Detail Project selama terbuka.
  if (previewOpen) {
    return <ScPreviewScreen projectId={projectId} session={session} onClose={() => setPreviewOpen(false)} />;
  }

  if (!project) {
    return (
      <Screen>
        <AppBar title={t('ws.detail.title')} onBack={onBack} />
        <Content>
          <EmptyState
            title={t('ws.detail.notFound')}
            body={t('ws.detail.notFoundBody')}
            action={<Button label={t('ws.detail.backToList')} onPress={onBack} />}
          />
        </Content>
      </Screen>
    );
  }

  // Hanya project Approved (In Progress) yang punya SC Page mendapat pilihan hapus; Draft dan Completed tetap memakai HapusDialog.
  const sharedDeletable = project.status === 'Approved' && (project.scPage?.pageId ?? '').trim() !== '';

  const continueStep = draftContinueStep(project);
  const progress = projectProgress(state, projectId);
  // Phase 13 (Requirement 73): hanya Run_Terbaru yang ditampilkan. Tanpa run: run pratinjau di memori.
  const latestRun: ProjectRun | null = runs[0] ?? previewRun;
  const savedResults = savedResultsOf(state, projectId);

  // Tandai selesai hanya mengubah status saat ditekan. Bila belum semua TC Pass atau Fail, user diminta
  // konfirmasi dulu; keputusan tetap di tangan user.
  const completeProject = () => {
    // Session BRIAM hanya menyediakan personalNumber. Nama tampilan tidak ada di session, jadi null.
    const tester: RunTester = { personalNumber: session?.personalNumber ?? '', displayName: null };
    const finish = () => {
      const out = markProjectCompleted(projectId, tester);
      if (out.ok) {
        haptic.success();
        snackbar.show(t('ws.complete.done'));
      } else {
        haptic.error();
      }
    };
    if (allRecordedPassOrFail(progress)) {
      finish();
      return;
    }
    // Phase 13 (Requirement 75.9): konfirmasi lewat dialog aplikasi, bukan dialog sistem.
    confirmComplete({
      title: t('ws.complete.title'),
      message: t('ws.complete.partial', { n: progress.total - progress.pass - progress.fail }),
      confirmLabel: t('ws.complete.button'),
      cancelLabel: t('common.cancel'),
      onConfirm: finish,
    });
  };

  // Phase 13 Part 2 (Requirement 84.4): Hapus dari Sheet_Aksi_Proyek.
  const requestDelete = () =>
    sharedDeletable ? setChoiceOpen(true) : setPendingDelete({ projectId, title: project.title, runCount: runs.length });

  // Phase 13 (Requirement 75.4 sampai 75.6) dan Part 2 (Requirement 84.3): aksi tidak berlaku tampil nonaktif.
  const actionStates = projectActionStates({
    status: project.status,
    testCaseCount: testCases.length,
    shareRole: share.role,
    hasSession: session !== null,
    locked,
  });

  // Requirement 50.5: Jira Task yang lolos pemeriksaan disimpan, dialog ditutup, lalu snackbar sukses.
  const saveJiraTask = (task: ProjectJiraTask) => {
    setProjectJiraTask(projectId, task);
    setJiraTaskOpen(false);
    haptic.success();
    snackbar.show(t('hist.project.jiraTask.saved'));
  };

  // Requirement 50.8: buka issue di Jira; gagal membuka menampilkan snackbar galat.
  const openJiraTask = async (key: string) => {
    try {
      await Linking.openURL(jiraBrowseUrl(key));
    } catch {
      haptic.error();
      snackbar.show(t('hist.project.jiraTask.openFailed'));
    }
  };

  // Phase 13 task 74.2 (Requirement 76.5): Test Set; project tertaut tidak menampilkan chip dan sheet-nya.
  const jiraRow = jiraTestSetRowState(project, testCases);
  const testSet = showJiraTestSetRow(project)
    ? { row: jiraRow, key: project.jiraTestSetKey?.trim() || keyFromUrl(jiraRow.url) }
    : null;

  // Phase 13 Part 2 (Requirement 83.6): salin key Jira Task atau Test Set, lalu snackbar hasil.
  const copyKey = async (key: string) => {
    const ok = await copyText(key);
    if (!mountedRef.current) return;
    if (ok) {
      haptic.success();
      snackbar.show(t('pd.jira.keyCopied'));
    } else {
      haptic.error();
      snackbar.show(t('sc.run.copyFailed'));
    }
  };

  const openTestSet = (url: string) => {
    Linking.openURL(url).catch(() => {
      haptic.error();
      snackbar.show(t('hist.openLinkFailed'));
    });
  };

  // Tombol "Buat Test Set dan Test": sinkronisasi yang sama dengan saat SC Page dibuat (Requirement 99.3, 99.4).
  async function createJiraTests() {
    if (jiraSyncingRef.current || !session) return;
    jiraSyncingRef.current = true;
    setJiraSyncing(true);
    try {
      const out = await syncJiraTestsForProjectNow(projectId, session);
      if (!mountedRef.current) return;
      if (out.status === 'failed') {
        haptic.error();
        snackbar.show(t('sc.jira.syncFailed', { msg: out.message }));
      } else if (out.scPageWarning !== undefined) {
        // Gagal memperbarui SC Page tidak menggagalkan sinkronisasi Jira (Requirement 100.4).
        haptic.error();
        snackbar.show(t('sc.jira.scPageWarning', { msg: out.scPageWarning }));
      } else if (out.scPageUpdated === true) {
        haptic.success();
        snackbar.show(t('sc.jira.scPageUpdated'));
      } else {
        haptic.success();
        snackbar.show(t(out.status === 'done' ? 'sc.jira.syncDone' : 'sc.jira.syncSkipped'));
      }
    } finally {
      jiraSyncingRef.current = false;
      if (mountedRef.current) setJiraSyncing(false);
    }
  }

  const collabSummary = collaboratorSummary(project);
  const statusLabel = project.status === 'Completed' ? t('pd.status.completed') : t(projectStatusKey(project.status));
  // Phase 13 Part 2 (Requirement 85.7, 85.8): Recent Activity untuk In Progress, kartu Test Cases untuk Completed.
  const activity = recentActivity(testCases, savedResults, 3);
  const testRows = testCases.map((tc, i) => ({
    tcId: tc.id,
    no: i + 1,
    name: tc.name,
    result: savedResultOf(state, tc.id, projectId),
  }));
  const openRunAt = (tcId?: string) => onContinue?.(projectId, 'run', tcId);

  return (
    <Screen>
      <AppBar
        title={project.title.trim()}
        wrapTitle
        onBack={onBack}
        right={
          <CoachTarget id="pd.more">
            <IconButton icon="ellipsis-vertical" label={t('pd.more')} onPress={() => setActionsOpen(true)} />
          </CoachTarget>
        }
      />
      <Content
        {...coachScroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onPullRefresh()}
            colors={[c.brand]}
            tintColor={c.brand}
            progressBackgroundColor={c.surface}
          />
        }
      >
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Tag label={productName(project.productId)} tone="brand" />
          <Tag label={statusLabel} tone={STATUS_TONE[project.status]} />
        </View>

        {showSyncBar(project) ? (
          <SharedSyncBar
            projectId={projectId}
            sync={sync}
            testCases={testCases}
            localResultOf={(tcId) => savedResultOf(state, tcId, projectId)}
          />
        ) : null}

        {/* Phase 13 (Requirement 73.1, 73.11): Kartu_Ringkasan_Run paling atas, atau teks tanpa test case. */}
        {latestRun ? (
          <CoachTarget id="pd.summary">
            <RunSummaryCard
              progress={progress}
              run={latestRun}
              isPreview={runs.length === 0}
              scPageUrl={project.scPage?.pageUrl?.trim() || null}
              session={session}
            />
          </CoachTarget>
        ) : (
          <Txt variant="small">{t('ws.tc.none')}</Txt>
        )}

        {/* Phase 13 Part 2 (Requirement 82.5): tombol tunggal; Completed tidak punya langkah lanjut. */}
        {continueStep !== null && onContinue ? (
          <CoachTarget id="pd.continue">
            <Button
              variant="primary"
              label={t(continueStep === 'run' ? 'sc.draft.continueTesting' : 'sc.draft.continue')}
              onPress={() => onContinue(projectId, continueStep)}
              style={{ minHeight: 52, elevation: 3 }}
            />
          </CoachTarget>
        ) : null}

        {/* Phase 13 Part 2 (Requirement 83.1): chip Jira, Set (bukan project tertaut), dan Collaborators (ada SC Page). */}
        <CoachTarget id="pd.chips">
          <ProjectChips
            taskKey={project.jiraTaskKey ?? null}
            onJira={() => setJiraSheetOpen(true)}
            testSet={testSet ? { key: testSet.key } : null}
            onSet={() => setSetSheetOpen(true)}
            collab={collabSummary.visible ? { count: collabSummary.count, code: share.canShare ? share.currentCode : null } : null}
            onCollab={() => setCollabOpen(true)}
          />
        </CoachTarget>

        {deleteRequest !== null && showDeleteRequestCard(deleteRequest, personalNumber, Date.now()) ? (
          <DeleteRequestCard
            request={deleteRequest}
            selfPn={personalNumber}
            busy={cancelBusy || runner.flow.kind !== 'idle'}
            onCancel={() => void cancelDeleteRequestNow()}
            onExecute={() =>
              confirmExecute({
                title: t('cdel.ready.title'),
                message: t('cdel.ready.message', { title: project.title.trim() }),
                confirmLabel: t('cdel.ready.action'),
                cancelLabel: t('common.cancel'),
                tone: 'danger',
                onConfirm: () => runner.execute(projectId),
              })
            }
          />
        ) : null}

        {project.status === 'Approved' ? (
          <CoachTarget id="pd.activity">
            <RecentActivityList items={activity} now={new Date()} onOpen={(tcId) => openRunAt(tcId)} />
          </CoachTarget>
        ) : project.status === 'Completed' && testRows.length > 0 ? (
          <CoachTarget id="pd.activity">
            <TestCasesCard
              rows={testRows}
              done={progress.pass + progress.fail + progress.blocked}
              total={progress.total}
              onOpen={(tcId) => openRunAt(tcId)}
              onViewAll={() => openRunAt()}
            />
          </CoachTarget>
        ) : null}
      </Content>

      <HapusDialog
        visible={pendingDelete !== null}
        title={t('ws.delete.title')}
        message={pendingDelete ? t('ws.delete.message', { title: pendingDelete.title, n: pendingDelete.runCount }) : ''}
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
      />

      <ChoiceDialog
        visible={choiceOpen}
        title={t('cdel.choice.title')}
        message={t('cdel.choice.message', { title: project.title.trim() })}
        options={[
          {
            label: t('cdel.choice.local'),
            variant: 'secondary',
            // Jalur hapus lokal yang ada: HapusDialog lalu deleteScenarioProject (Jira dan Confluence tidak disentuh).
            onPress: () => {
              setChoiceOpen(false);
              setPendingDelete({ projectId, title: project.title, runCount: runs.length });
            },
          },
          {
            label: t('cdel.choice.all'),
            variant: 'danger',
            onPress: () => {
              setChoiceOpen(false);
              if (deleteRequestActive) {
                snackbar.show(t('cdel.snack.existing'));
                return;
              }
              runner.start(projectId);
            },
          },
        ]}
        cancelLabel={t('common.cancel')}
        onCancel={() => setChoiceOpen(false)}
      />

      <DeleteFlowDialogs runner={runner} />
      {executeDialog}

      <ProjectActionsSheet
        visible={actionsOpen}
        onClose={() => setActionsOpen(false)}
        states={actionStates}
        onDone={completeProject}
        onPreview={() => setPreviewOpen(true)}
        onShare={() => void share.share()}
        onDelete={requestDelete}
      />

      <JiraTaskSheet
        visible={jiraSheetOpen}
        onClose={() => setJiraSheetOpen(false)}
        taskKey={project.jiraTaskKey ?? null}
        taskTitle={project.jiraTaskTitle ?? null}
        onOpen={(key) => void openJiraTask(key)}
        onEdit={() => setJiraTaskOpen(true)}
        onCopy={(key) => void copyKey(key)}
      />

      {testSet ? (
        <JiraTestSetSheet
          visible={setSheetOpen}
          onClose={() => setSetSheetOpen(false)}
          projectTitle={project.title}
          row={testSet.row}
          testSetKey={testSet.key}
          onOpen={openTestSet}
          onCopy={(key) => void copyKey(key)}
          onCreate={() => void createJiraTests()}
          creating={jiraSyncing}
          createDisabled={session === null}
        />
      ) : null}

      {collabSummary.visible ? (
        <CollaboratorsSheet
          visible={collabOpen}
          onClose={() => setCollabOpen(false)}
          projectId={projectId}
          count={collabSummary.count}
          shareTools={
            share.canShare
              ? {
                  code: share.currentCode,
                  onCopy: () => void share.copyLink(),
                  onRotate: () => {
                    setCollabOpen(false);
                    share.askRotate();
                  },
                  busy: share.busy !== null,
                }
              : null
          }
        />
      ) : null}

      {completeDialog}
      {share.dialog}

      <JiraTaskDialog
        visible={jiraTaskOpen}
        initialKey={project.jiraTaskKey ?? null}
        personalNumber={personalNumber}
        onClose={() => setJiraTaskOpen(false)}
        onSaved={saveJiraTask}
      />
    </Screen>
  );
}
