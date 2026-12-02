// src/screens/WorkspaceScreen.tsx
// Phase 7 task 5.9: Workspace tab of the Main Menu (Req 1, 6, 13, 15).
// Shows the active product header, the "Hasil Scenario" section (every ProjectRun,
// newest first), and the Scenario_Project list with delete (Hapus) per project.
// The Legacy modules (Requirement Analyzer, Test Case Studio, Evidence & Reporting) are not
// rendered and not imported here (Req 6.3).
// MainTabNavigator owns the gradient background, header and tab bar.

import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { PRODUCT_APPS, type ProductApp } from '../constants/config';
import { colors } from '../constants/theme';
import EvidenceViewer from '../components/EvidenceViewer';
import HapusDialog from '../components/HapusDialog';
import ScenarioProjectList from '../components/ScenarioProjectList';
import ScenarioResultsSection from '../components/ScenarioResultsSection';
import { useBackClosable } from '../navigation/OverlayStack';
import { useStore } from '../store/StoreProvider';
import { projectRunsNewestFirst } from '../store/scenario';
import { projectsNewestFirst, runsOfProject } from '../store/deletion';
import type { Session } from '../types/session';
import type { EvidenceItem, ScenarioTestCase } from '../types/scenario';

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
    if (pendingDelete) deleteScenarioProject(pendingDelete.projectId);
    setPendingDelete(null);
  };

  return (
    <View style={styles.fill}>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {activeProduct && (
          <View style={styles.header}>
            <Ionicons name="folder-open-outline" size={20} color={colors.accent2} />
            <Text style={styles.headerText} numberOfLines={1}>
              Workspace Aktif: {activeProduct.name}
            </Text>
          </View>
        )}

        <ScenarioResultsSection
          runs={runs}
          testCaseById={testCaseById}
          session={session}
          onOpenEvidence={setViewing}
        />

        <View style={styles.projectSection}>
          <Text style={styles.sectionTitle}>Scenario Project</Text>
          <ScenarioProjectList projects={projects} onDelete={handleDelete} isLocked={isLocked} />
        </View>
      </ScrollView>

      <HapusDialog
        visible={pendingDelete !== null}
        title="Hapus scenario?"
        message={
          pendingDelete
            ? `"${pendingDelete.title}" beserta ${pendingDelete.runCount} hasil run, semua test case, dan file evidence lokalnya akan dihapus.`
            : ''
        }
        busy={false}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />

      <EvidenceViewer item={viewing} onClose={() => setViewing(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: 24, paddingTop: 16, paddingBottom: 32 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  headerText: { color: colors.text, fontSize: 20, fontWeight: '800', flexShrink: 1 },
  projectSection: { marginTop: 8 },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '800', marginBottom: 10 },
});
