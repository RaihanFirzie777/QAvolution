// src/components/ScenarioResultsSection.tsx
// Phase 7 task 5.3: "Hasil Scenario" section on the Workspace tab (Req 1.1 - 1.5).
// Lists one RunCard per ProjectRun, all products. The caller passes runs already ordered
// by projectRunsNewestFirst(state) (Req 1.4); this component renders them in the given order.

import React from 'react';
import { View } from 'react-native';

import { useI18n } from '../i18n/I18nProvider';
import type { Session } from '../types/session';
import type { EvidenceItem, ProjectRun, ScenarioTestCase } from '../types/scenario';
import RunCard from './RunCard';
import { EmptyState, SectionLabel } from './ui';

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
  const { t } = useI18n();
  return (
    <View style={{ marginBottom: 8 }}>
      <SectionLabel text={t('hist.runs.title')} />
      {runs.length === 0 ? (
        <EmptyState body={t('hist.runs.empty')} />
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
