// src/screens/ProjectDetailScreen.tsx
// Phase 9 task 3.1: detail satu project. Header (judul, tag produk, status), satu RunCard per
// run (terbaru dulu), atau satu RunCard pratinjau di memori bila belum ada run. Evidence dibuka
// di EvidenceViewer. Tombol Hapus memakai HapusDialog.

import React, { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';

import Breadcrumb from '../components/Breadcrumb';
import EvidenceViewer from '../components/EvidenceViewer';
import HapusDialog from '../components/HapusDialog';
import RunCard from '../components/RunCard';
import { useSnackbar } from '../components/SnackbarProvider';
import { AppBar, Button, Content, EmptyState, Screen, Tag, Txt } from '../components/ui';
import { PRODUCT_APPS } from '../constants/config';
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
import { previewRunFor, scenarioTestCasesForProject } from '../store/scenario';
import { jiraTestLabel } from '../store/scenarioJira';
import { useStore } from '../store/StoreProvider';
import type { EvidenceItem, ProjectRun, ProjectStatus, RunTester } from '../types/scenario';
import type { Session } from '../types/session';
import { projectBreadcrumbSteps, projectStatusKey } from '../utils/breadcrumbSteps';
import { haptic } from '../utils/haptics';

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
  const { state, deleteScenarioProject, markProjectCompleted } = useStore();
  const { t } = useI18n();
  const snackbar = useSnackbar();
  const [pendingDelete, setPendingDelete] = useState<{ projectId: string; title: string; runCount: number } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [viewing, setViewing] = useState<EvidenceItem | null>(null);

  // Back Android menutup EvidenceViewer lebih dulu.
  useBackClosable(viewing !== null, () => setViewing(null));
  // Back Android menutup dialog hapus (tidak saat sedang menghapus).
  useBackClosable(pendingDelete !== null, () => {
    if (!deleting) setPendingDelete(null);
  });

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

  return (
    <Screen>
      <AppBar title={project.title.trim()} wrapTitle onBack={onBack} />
      <Content>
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
            isPreview
          />
        ) : (
          <Txt variant="small">{t('ws.tc.none')}</Txt>
        )}

        {locked ? <Txt variant="small">{t('hist.project.locked')}</Txt> : null}
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
          <Button
            variant="danger"
            label={t('hist.project.delete')}
            accessibilityLabel={t('hist.project.delete.a11y', { title: project.title })}
            style={{ minHeight: 56, paddingHorizontal: 28 }}
            disabled={locked}
            onPress={() => setPendingDelete({ projectId, title: project.title, runCount: runs.length })}
          />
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

      <EvidenceViewer item={viewing} onClose={() => setViewing(null)} />
    </Screen>
  );
}
