// src/components/ScenarioResultsSection.tsx
// Phase 7 task 5.3: "Hasil Scenario" section on the Workspace tab (Req 1.1 - 1.5).
// Lists one RunCard per ProjectRun, all products. The caller passes runs already ordered
// by projectRunsNewestFirst(state) (Req 1.4); this component renders them in the given order.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/theme';
import type { Session } from '../types/session';
import type { EvidenceItem, ProjectRun, ScenarioTestCase } from '../types/scenario';
import RunCard from './RunCard';

type Props = {
  /** Project runs, newest first. Pass projectRunsNewestFirst(state). */
  runs: ProjectRun[];
  testCaseById: Map<string, ScenarioTestCase>;
  /** BRIAM login session; null when unavailable. */
  session: Session | null;
  onOpenEvidence: (item: EvidenceItem) => void;
};

/** Workspace section that shows every confirmed scenario run as a RunCard. */
export default function ScenarioResultsSection({ runs, testCaseById, session, onOpenEvidence }: Props) {
  return (
    <View style={styles.section}>
      <Text style={styles.title}>Hasil Scenario</Text>
      {runs.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>Belum ada hasil scenario</Text>
        </View>
      ) : (
        runs.map((run) => (
          <RunCard
            key={run.id}
            run={run}
            session={session}
            testCaseById={testCaseById}
            onOpenEvidence={onOpenEvidence}
          />
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 8 },
  title: { color: colors.text, fontSize: 16, fontWeight: '800', marginTop: 8, marginBottom: 10 },
  emptyCard: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 18,
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
});
