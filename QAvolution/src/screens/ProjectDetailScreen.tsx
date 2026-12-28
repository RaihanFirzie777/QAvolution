// src/screens/ProjectDetailScreen.tsx
// Phase 9 task 3.1: detail satu project. Header (judul, tag produk, status), satu RunCard per
// run (terbaru dulu), atau satu RunCard pratinjau di memori bila belum ada run. Evidence dibuka
// di EvidenceViewer. Tombol Hapus memakai HapusDialog.

import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Linking, View } from 'react-native';

import Breadcrumb from '../components/Breadcrumb';
import ChoiceDialog from '../components/ChoiceDialog';
import CoachTarget from '../components/coach/CoachTarget';
import { useCoachScroller } from '../components/coach/useCoachScroller';
import CollaboratorList from '../components/CollaboratorList';
import DeleteFlowDialogs from '../components/DeleteFlowDialogs';
import DeleteRequestCard, { showDeleteRequestCard } from '../components/DeleteRequestCard';
import { jiraBrowseUrl } from '../components/defect/defectTone';
import EvidenceViewer from '../components/EvidenceViewer';
import HapusDialog from '../components/HapusDialog';
import JiraTaskDialog from '../components/JiraTaskDialog';
import ProjectJiraTaskRow from '../components/ProjectJiraTaskRow';
import RunCard from '../components/RunCard';
import ShareProjectButton from '../components/ShareProjectButton';
import SharedSyncBar from '../components/SharedSyncBar';
import { useSnackbar } from '../components/SnackbarProvider';
import { useConfirmDialog } from '../components/useConfirmDialog';
import { AppBar, Button, Content, EmptyState, Screen, Tag, Txt } from '../components/ui';
import { COACH_SCREEN_STEPS } from '../constants/coachSteps';
import { PRODUCT_APPS } from '../constants/config';
import { useScreenTour } from '../hooks/useScreenTour';
import { useCollaboratorRefresh } from '../hooks/useCollaboratorRefresh';
import { useCollabInboxApi } from '../hooks/useCollabInbox';
import { useSharedDeletion } from '../hooks/useSharedDeletion';
import { useSharedSync } from '../hooks/useSharedSync';
import { useI18n } from '../i18n/I18nProvider';
import { useBackClosable } from '../navigation/OverlayStack';
import { runsOfProject } from '../store/deletion';
import { draftContinueStep } from '../store/draftSave';
import {
  allRecordedPassOrFail,
  projectProgress,
  savedEvidenceOf,
  savedResultOf,
  savedResultsOf,
} from '../store/projectProgress';
import { previewRunFor, scenarioTestCasesForProject, type ProjectJiraTask } from '../store/scenario';
import { jiraTestLabel } from '../store/scenarioJira';
import { useStore } from '../store/StoreProvider';
import type { EvidenceItem, ProjectRun, ProjectStatus, RunTester } from '../types/scenario';
import type { Session } from '../types/session';
import { projectBreadcrumbSteps, projectStatusKey } from '../utils/breadcrumbSteps';
import { screenScope } from '../utils/coachmark';
import { showCollaborators } from '../utils/collaborators';
import { requestStatus } from '../utils/deleteApproval';
import { haptic } from '../utils/haptics';
import { showSyncBar, tcSyncMarkers } from '../utils/sharedSyncView';
import ScPreviewScreen from './ScPreviewScreen';

export type ProjectDetailScreenProps = {
  projectId: string;
  /** BRIAM login session; null when unavailable. */
  session: Session | null;
  onBack: () => void;
  /** True bila project sedang dipakai ScenarioFlow. Menonaktifkan tombol Hapus. */
  isLocked?: (projectId: string) => boolean;
  /**
   * Lanjutkan project: Draft ke editor (Req 9.13), Approved ke run (task 33.1).
   * Completed tidak punya tombol.
   */
  onContinue?: (projectId: string, step: 'editor' | 'run') => void;
};

const STATUS_KEY: Record<ProjectStatus, string> = {
  Draft: 'hist.project.status.Draft',
  Approved: 'hist.project.status.Approved',
  Completed: 'hist.project.status.Completed',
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
  const { state, deleteScenarioProject, markProjectCompleted, setProjectJiraTask } = useStore();
  const { t } = useI18n();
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
  const [viewing, setViewing] = useState<EvidenceItem | null>(null);

  // Back Android menutup EvidenceViewer lebih dulu.
  useBackClosable(viewing !== null, () => setViewing(null));
  // Back Android menutup dialog hapus (tidak saat sedang menghapus).
  useBackClosable(pendingDelete !== null, () => {
    if (!deleting) setPendingDelete(null);
  });
  useBackClosable(choiceOpen, () => setChoiceOpen(false));
  // Phase 12 task 40.2 (Requirement 32.3, 32.9): Layar_Preview sebagai sub-layar penuh. Back sistem menutupnya
  // (EvidenceViewer di dalam Layar_Preview didaftarkan sesudah entri ini, jadi tertutup lebih dulu).
  const [previewOpen, setPreviewOpen] = useState(false);
  useBackClosable(previewOpen, () => setPreviewOpen(false));
  // Phase 12 task 52.3 (Requirement 50.4, 50.7): dialog Jira Task. State dideklarasikan sebelum return bersyarat;
  // JiraTaskDialog mendaftarkan entri OverlayStack-nya sendiri lewat useBackClosable(visible && !checking, onClose),
  // sehingga back sistem tidak menutup dialog selama pemeriksaan berjalan.
  const [jiraTaskOpen, setJiraTaskOpen] = useState(false);
  // Status permintaan hapus diperbarui saat layar dibuka (selanjutnya oleh pengecekan berkala di MainTabNavigator).
  useEffect(() => {
    void inbox.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const project = state.projects.find((p) => p.id === projectId);
  const runs = useMemo(() => newestFirst(runsOfProject(state, projectId)), [state, projectId]);
  const testCases = useMemo(() => scenarioTestCasesForProject(state, projectId), [state, projectId]);
  const testCaseById = useMemo(() => new Map(testCases.map((tc) => [tc.id, tc])), [testCases]);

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
  const syncMarkersOf = (tcId: string) => tcSyncMarkers(tcId, sync);
  // Phase 11 Part 2 task 21.1: Pembuat menyegarkan daftar collaborator satu kali saat layar dibuka (project tertaut
  // sudah dijangkau pembacaan berkala di atas).
  useCollaboratorRefresh(projectId, session);
  // Tur mini hanya untuk project yang punya SC Page (Pembuat atau project tertaut), Requirement 17.2.
  const coachScroll = useCoachScroller(screenScope('projectDetail'));
  useScreenTour('projectDetail', COACH_SCREEN_STEPS.projectDetail, showCollaborators(project));

  const deleteRequest = inbox.requests[projectId] ?? null;
  const deleteRequestActive = deleteRequest !== null && ['pending', 'approved'].includes(requestStatus(deleteRequest, Date.now()));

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
    Alert.alert(
      t('ws.complete.title'),
      t('ws.complete.partial', { n: progress.total - progress.pass - progress.fail }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('ws.complete.button'), onPress: finish },
      ],
    );
  };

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

  return (
    <Screen>
      <AppBar title={project.title.trim()} wrapTitle onBack={onBack} />
      <Content {...coachScroll}>
        <Breadcrumb
          steps={projectBreadcrumbSteps({
            workspaceLabel: t('ws.title'),
            statusLabel: t(projectStatusKey(project.status)),
            title: project.title,
            onBack,
          })}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Tag label={productName(project.productId)} tone="brand" />
          <Tag label={t(STATUS_KEY[project.status])} />
        </View>

        {/* Requirement 50.1 sampai 50.3, 50.9: baris Jira Task untuk semua project, termasuk project tertaut. */}
        <ProjectJiraTaskRow
          taskKey={project.jiraTaskKey ?? null}
          taskTitle={project.jiraTaskTitle ?? null}
          onEdit={() => setJiraTaskOpen(true)}
          onOpen={(key) => void openJiraTask(key)}
        />

        {showSyncBar(project) ? (
          <SharedSyncBar
            projectId={projectId}
            sync={sync}
            testCases={testCases}
            localResultOf={(tcId) => savedResultOf(state, tcId, projectId)}
          />
        ) : null}

        {continueStep !== null && onContinue ? (
          <Button
            variant="primary"
            label={t(continueStep === 'run' ? 'sc.draft.continueTesting' : 'sc.draft.continue')}
            onPress={() => onContinue(projectId, continueStep)}
          />
        ) : null}

        {project.status === 'Approved' ? (
          <Button variant="secondary" label={t('ws.complete.button')} onPress={completeProject} />
        ) : null}

        {/* Requirement 32.1, 32.2: tombol Preview SC Page di atas Share Project, hanya bila project punya test case. */}
        {testCases.length > 0 ? (
          <CoachTarget id="pd.preview">
            <Button
              variant="secondary"
              icon="document-text-outline"
              label={t('scp.open')}
              accessibilityLabel={t('scp.open.a11y')}
              onPress={() => setPreviewOpen(true)}
            />
          </CoachTarget>
        ) : null}

        <CoachTarget id="pd.share">
          <ShareProjectButton
            projectId={projectId}
            title={project.title}
            scPageUrl={project.scPage?.pageUrl}
            session={session}
            showCopy
          />
        </CoachTarget>

        {/* CollaboratorList tidak menampilkan apa pun tanpa SC Page; pembungkus ikut dilewati agar tidak ada target kosong. */}
        {showCollaborators(project) ? (
          <CoachTarget id="pd.collab">
            <CollaboratorList projectId={projectId} />
          </CoachTarget>
        ) : null}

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

        {runs.length > 0 ? (
          runs.map((run) => (
            <RunCard
              key={run.id}
              run={run}
              session={session}
              testCaseById={testCaseById}
              onOpenEvidence={setViewing}
              hideNotSentBadge={project.status === 'Approved'}
              scPageUrl={project.scPage?.pageUrl?.trim() || null}
              showNotYet
              showConfluenceStatus={false}
              showHeader={false}
              progress={progress}
              resultOf={(id) => savedResultOf(state, id, projectId)}
              evidenceOf={(id) => savedEvidenceOf(state, id, projectId)}
              jiraTestKeyOf={(id) => jiraTestLabel(project, id)}
              syncMarkersOf={syncMarkersOf}
            />
          ))
        ) : previewRun ? (
          <RunCard
            key={previewRun.id}
            run={previewRun}
            session={session}
            testCaseById={testCaseById}
            onOpenEvidence={setViewing}
            hideNotSentBadge={project.status === 'Approved'}
            scPageUrl={project.scPage?.pageUrl?.trim() || null}
            showNotYet
            showConfluenceStatus={false}
            showHeader={false}
            progress={progress}
            resultOf={(id) => savedResultOf(state, id, projectId)}
            evidenceOf={(id) => savedEvidenceOf(state, id, projectId)}
            jiraTestKeyOf={(id) => jiraTestLabel(project, id)}
            syncMarkersOf={syncMarkersOf}
            isPreview
          />
        ) : (
          <Txt variant="small">{t('ws.tc.none')}</Txt>
        )}

        {locked ? <Txt variant="small">{t('hist.project.locked')}</Txt> : null}
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
          <CoachTarget id="pd.delete">
            <Button
              variant="danger"
              label={t('hist.project.delete')}
              accessibilityLabel={t('hist.project.delete.a11y', { title: project.title })}
              style={{ minHeight: 56, paddingHorizontal: 28 }}
              disabled={locked}
              onPress={() =>
                sharedDeletable
                  ? setChoiceOpen(true)
                  : setPendingDelete({ projectId, title: project.title, runCount: runs.length })
              }
            />
          </CoachTarget>
        </View>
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

      <JiraTaskDialog
        visible={jiraTaskOpen}
        initialKey={project.jiraTaskKey ?? null}
        personalNumber={personalNumber}
        onClose={() => setJiraTaskOpen(false)}
        onSaved={saveJiraTask}
      />

      <EvidenceViewer item={viewing} onClose={() => setViewing(null)} />
    </Screen>
  );
}
