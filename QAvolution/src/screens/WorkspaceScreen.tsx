// src/screens/WorkspaceScreen.tsx
// Phase 7 task 5.9: Workspace tab of the Main Menu (Req 1, 6, 13, 15).
// Shows the active product header, the "Hasil Scenario" section (every ProjectRun,
// newest first), and the Scenario_Project list with delete (Hapus) per project.
// The Legacy modules (Requirement Analyzer, Test Case Studio, Evidence & Reporting) are not
// rendered and not imported here (Req 6.3).
// The screen draws its own AppBar; MainTabNavigator owns only the tab bar.

import React, { useMemo, useState } from 'react';

import { PRODUCT_APPS, type ProductApp } from '../constants/config';
import { AppBar, Content, Screen, SectionLabel } from '../components/ui';
import EvidenceViewer from '../components/EvidenceViewer';
import HapusDialog from '../components/HapusDialog';
import ScenarioProjectList from '../components/ScenarioProjectList';
import ScenarioResultsSection from '../components/ScenarioResultsSection';
import { useSnackbar } from '../components/SnackbarProvider';
import { useI18n } from '../i18n/I18nProvider';
import { useBackClosable } from '../navigation/OverlayStack';
import { useStore } from '../store/StoreProvider';
import { projectRunsNewestFirst, scenarioTestCasesForProject } from '../store/scenario';
import { latestTestCaseResult } from '../store/testCaseStatus';
import { projectsNewestFirst, runsOfProject } from '../store/deletion';
import type { Session } from '../types/session';
import type { EvidenceItem, ScenarioTestCase } from '../types/scenario';
import { haptic } from '../utils/haptics';

export type WorkspaceScreenProps = {
  /** BRIAM login session from MainTabNavigator; null when unavailable. Passed to RunCard. */
  session: Session | null;
  /** True when a Scenario_Flow on this project blocks delete (Req 15.1). */
  isLocked: (projectId: string) => boolean;
  /** Passed by MainTabNavigator. Not used here: the product gate is gone (Req 6). */
  onOpenDashboard: () => void;
};

/** Project waiting for confirmation in HapusDialog. */
type PendingDelete = { kind: 'project'; projectId: string; title: string; runCount: number };

/** Product of the active product id, or undefined when none is set or the id is unknown. */
function findActiveProduct(activeProductId: string | null): ProductApp | undefined {
  return PRODUCT_APPS.find((p) => p.id === activeProductId);
}

export default function WorkspaceScreen({ session, isLocked }: WorkspaceScreenProps) {
  const { state, deleteScenarioProject } = useStore();
  const { t } = useI18n();
  const snackbar = useSnackbar();
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [viewing, setViewing] = useState<EvidenceItem | null>(null);

  // Back Android menutup overlay teratas lebih dulu, dan tetap di tab Workspace (Req 5.6, 8.2).
  useBackClosable(viewing !== null, () => setViewing(null));
  useBackClosable(pendingDelete !== null, () => setPendingDelete(null));

  const activeProduct = findActiveProduct(state.activeProductId);
  const runs = useMemo(() => projectRunsNewestFirst(state), [state]);
  const projects = useMemo(() => projectsNewestFirst(state), [state]);
  const testCaseById = useMemo(() => {
    const map = new Map<string, ScenarioTestCase>();
    for (const tc of state.scenarioTestCases) map.set(tc.id, tc);
    return map;
  }, [state.scenarioTestCases]);

  const handleDelete = (projectId: string) => {
    const project = state.projects.find((p) => p.id === projectId);
    if (!project) return;
    setPendingDelete({
      kind: 'project',
      projectId,
      title: project.title,
      runCount: runsOfProject(state, projectId).length,
    });
  };

  const handleConfirmDelete = () => {
    if (pendingDelete) {
      const removed = deleteScenarioProject(pendingDelete.projectId);
      if (removed.ok) {
        haptic.success();
        snackbar.show(t('sc.snack.projectDeleted'));
      }
    }
    setPendingDelete(null);
  };

  return (
    <Screen>
      <AppBar
        title={t('ws.title')}
        subtitle={activeProduct ? t('ws.active', { name: activeProduct.name }) : undefined}
      />
      <Content>
        <ScenarioResultsSection
          runs={runs}
          testCaseById={testCaseById}
          session={session}
          onOpenEvidence={setViewing}
        />

        <SectionLabel text={t('ws.projects')} count={projects.length} />
        <ScenarioProjectList
          projects={projects}
          onDelete={handleDelete}
          isLocked={isLocked}
          testCasesOf={(projectId) => scenarioTestCasesForProject(state, projectId)}
          statusOf={(id) => latestTestCaseResult(state, id)}
        />
      </Content>

      <HapusDialog
        visible={pendingDelete !== null}
        title={t('ws.delete.title')}
        message={
          pendingDelete
            ? t('ws.delete.message', { title: pendingDelete.title, n: pendingDelete.runCount })
            : ''
        }
        busy={false}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />

      <EvidenceViewer item={viewing} onClose={() => setViewing(null)} />
    </Screen>
  );
}
