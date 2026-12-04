// src/screens/ProjectDetailScreen.tsx
// Phase 9 task 3.1: detail satu project. Header (judul, tag produk, status), satu RunCard per
// run (terbaru dulu), atau daftar test case sebagai dropdown bila belum ada run. Evidence dibuka
// di EvidenceViewer. Tombol Hapus memakai HapusDialog.

import React, { useMemo, useState } from 'react';
import { View } from 'react-native';

import EvidenceViewer from '../components/EvidenceViewer';
import HapusDialog from '../components/HapusDialog';
import ProjectTestCaseDropdown from '../components/ProjectTestCaseDropdown';
import RunCard from '../components/RunCard';
import { useSnackbar } from '../components/SnackbarProvider';
import { AppBar, Button, Content, EmptyState, Screen, Tag, Txt } from '../components/ui';
import { PRODUCT_APPS } from '../constants/config';
import { useI18n } from '../i18n/I18nProvider';
import { useBackClosable } from '../navigation/OverlayStack';
import { runsOfProject } from '../store/deletion';
import { draftContinueStep } from '../store/draftSave';
import { scenarioTestCasesForProject } from '../store/scenario';
import { useStore } from '../store/StoreProvider';
import { latestTestCaseResult } from '../store/testCaseStatus';
import type { EvidenceItem, ProjectMode, ProjectRun, ProjectStatus } from '../types/scenario';
import type { Session } from '../types/session';
import { haptic } from '../utils/haptics';
import { formatProjectHeaderLines } from '../utils/projectHeader';

export type ProjectDetailScreenProps = {
  projectId: string;
  /** BRIAM login session; null when unavailable. */
  session: Session | null;
  onBack: () => void;
  /** True bila project sedang dipakai ScenarioFlow. Menonaktifkan tombol Hapus. */
  isLocked?: (projectId: string) => boolean;
  /** Lanjutkan project Draft ke langkah tersimpan (Req 9.13). */
  onContinue?: (projectId: string, step: 'editor') => void;
};

const STATUS_KEY: Record<ProjectStatus, string> = {
  Draft: 'hist.project.status.Draft',
  Approved: 'hist.project.status.Approved',
  Completed: 'hist.project.status.Completed',
};

const MODE_KEY: Record<ProjectMode, string> = {
  manual: 'ws.mode.manual',
  ai: 'ws.mode.ai',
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
  const { state, deleteScenarioProject } = useStore();
  const { t } = useI18n();
  const snackbar = useSnackbar();
  const [pendingDelete, setPendingDelete] = useState<{ projectId: string; title: string; runCount: number } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [viewing, setViewing] = useState<EvidenceItem | null>(null);
  const [openCases, setOpenCases] = useState<Set<string>>(() => new Set());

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

  const toggleCase = (id: string) =>
    setOpenCases((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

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
  const [headerTitle, headerSubtitle] = formatProjectHeaderLines(
    project.title,
    t(MODE_KEY[project.mode]),
    t(STATUS_KEY[project.status]),
    testCases.length,
  );

  return (
    <Screen>
      <AppBar title={headerTitle} subtitle={headerSubtitle} wrapTitle onBack={onBack} />
      <Content>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Tag label={productName(project.productId)} tone="brand" />
          <Tag label={t(STATUS_KEY[project.status])} />
        </View>

        {continueStep !== null && onContinue ? (
          <Button
            variant="primary"
            label={t('sc.draft.continue')}
            onPress={() => onContinue(projectId, continueStep)}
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
            />
          ))
        ) : testCases.length === 0 ? (
          <Txt variant="small">{t('ws.tc.none')}</Txt>
        ) : (
          <View>
            {testCases.map((tc) => (
              <ProjectTestCaseDropdown
                key={tc.id}
                testCase={tc}
                status={latestTestCaseResult(state, tc.id)}
                expanded={openCases.has(tc.id)}
                onToggle={() => toggleCase(tc.id)}
              />
            ))}
          </View>
        )}

        {locked ? <Txt variant="small">{t('hist.project.locked')}</Txt> : null}
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
          <Button
            variant="danger"
            size="sm"
            label={t('hist.project.delete')}
            accessibilityLabel={t('hist.project.delete.a11y', { title: project.title })}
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
