// Phase 13 Part 2 task 79.1: updatedAt dan updatedBy di hasil TC saat dimuat dan disimpan (Requirement 85.1 sampai 85.3).
import { deserialize, sanitizeResultsActivity, serialize } from '../workspaceStorage';
import { STATE_VERSION } from '../../store/seed';
import { saveProjectDraft } from '../../store/scenario';
import type { Project, RunTestCaseResult, ScenarioTestCase } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

const project = (over: Partial<Project> = {}): Project => ({
  id: 'P1',
  title: 'Project',
  productId: 'brimo',
  mode: 'manual',
  frdText: null,
  trdText: null,
  confluenceFolderUrl: null,
  status: 'Approved',
  createdAt: '2026-01-02T03:00:00.000Z',
  ...over,
});

const tc: ScenarioTestCase = {
  id: 'T1',
  projectId: 'P1',
  functionName: 'F',
  name: 'N',
  testData: '',
  steps: ['s'],
  expectedResult: 'e',
  order: 1,
};

const stateWith = (projects: Project[]): AppState => ({
  version: STATE_VERSION,
  activeProductId: null,
  requirements: [],
  testCases: [],
  evidence: [],
  activities: [],
  projects,
  scenarioTestCases: [tc],
  projectRuns: [],
  lastFolderUrlByProduct: {},
});

const good: RunTestCaseResult = {
  scenarioTestCaseId: 'T1',
  result: 'Pass',
  evidence: [],
  updatedAt: '2026-12-30T01:02:03.000Z',
  updatedBy: { pn: '90187245', name: 'Raihan' },
};

describe('updatedAt dan updatedBy (STATE_VERSION tetap 2)', () => {
  it('STATE_VERSION tetap 2', () => {
    expect(STATE_VERSION).toBe(2);
  });

  it('field valid bertahan saat serialize lalu deserialize', () => {
    const loaded = deserialize(serialize(stateWith([project({ draftResults: [good] })])));
    expect(loaded?.projects[0].draftResults).toEqual([good]);
  });

  it('field rusak dibuang per entri tanpa menolak state', () => {
    const bad = { ...good, updatedAt: 'bukan tanggal', updatedBy: { pn: 5 } } as unknown as RunTestCaseResult;
    const loaded = deserialize(serialize(stateWith([project({ draftResults: [bad] })])));
    expect(loaded).not.toBeNull();
    expect(loaded?.projects[0].draftResults).toEqual([{ scenarioTestCaseId: 'T1', result: 'Pass', evidence: [] }]);
  });

  it('state tanpa field aktivitas dikembalikan apa adanya oleh sanitizer', () => {
    const s = stateWith([project({ draftResults: [{ scenarioTestCaseId: 'T1', result: null, evidence: [] }] })]);
    expect(sanitizeResultsActivity(s)).toBe(s);
  });

  it('saveProjectDraft mempertahankan updatedAt dan updatedBy', () => {
    const next = saveProjectDraft(stateWith([project()]), 'P1', [good]);
    expect(next.projects[0].draftResults).toEqual([good]);
  });
});
