// Phase 7 task 2.8: unit examples for evidenceUrisOfRuns and deleteScenarioProject
// in src/store/deletion.ts.
// Validates: Requirements 13.4, 13.5, 16.1

import { deleteScenarioProject, evidenceUrisOfRuns } from '../deletion';
import { SCENARIO_MESSAGES } from '../scenario';
import { createSeedData } from '../seed';
import type {
  EvidenceItem,
  Project,
  ProjectRun,
  RunTestCaseResult,
  ScenarioTestCase,
} from '../../types/scenario';
import type { AppState } from '../../types/workspace';

const NOW = new Date('2026-03-10T09:30:00.000Z');
const DOC_DIR = 'file:///data/user/0/app/files/';
const EVIDENCE_DIR = `${DOC_DIR}evidence/`;

function evidence(id: string, uri: string): EvidenceItem {
  return {
    id,
    testCaseId: 'tc-1',
    type: 'image',
    uri,
    device: 'Android',
    capturedAt: '2026-03-10T09:00:00.000Z',
  };
}

function tcResult(scenarioTestCaseId: string, items: EvidenceItem[]): RunTestCaseResult {
  return { scenarioTestCaseId, result: 'Pass', evidence: items };
}

function run(id: string, projectId: string, results: RunTestCaseResult[]): ProjectRun {
  return {
    id,
    projectId,
    title: 'Login',
    productId: 'brimo',
    finishedAt: '2026-03-10T09:10:00.000Z',
    confirmedAt: '2026-03-10T09:11:00.000Z',
    testerPersonalNumber: '90187245',
    testerDisplayName: null,
    results,
    pass: results.length,
    fail: 0,
    blocked: 0,
    total: results.length,
    confluence: { status: 'not_sent' },
  };
}

function project(id: string): Project {
  return {
    id,
    title: `Project ${id}`,
    productId: 'brimo',
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: null,
    status: 'Draft',
    createdAt: '2026-03-01T08:00:00.000Z',
  };
}

function testCase(id: string, projectId: string): ScenarioTestCase {
  return {
    id,
    projectId,
    functionName: 'Login',
    name: 'Login berhasil',
    testData: '',
    steps: ['Buka aplikasi'],
    expectedResult: 'Masuk beranda',
    order: 1,
  };
}

function stateWith(parts: {
  projects: Project[];
  scenarioTestCases: ScenarioTestCase[];
  projectRuns: ProjectRun[];
}): AppState {
  return { ...createSeedData(NOW), ...parts };
}

describe('evidenceUrisOfRuns', () => {
  it('returns an empty list when the runs have no evidence', () => {
    const runs = [run('r1', 'p1', [tcResult('tc-1', []), tcResult('tc-2', [])])];
    expect(evidenceUrisOfRuns(runs, DOC_DIR)).toEqual([]);
  });

  it('returns an empty list when there are no runs', () => {
    expect(evidenceUrisOfRuns([], DOC_DIR)).toEqual([]);
  });

  it('leaves out uris outside the evidence folder', () => {
    const inside = `${EVIDENCE_DIR}a.jpg`;
    const runs = [
      run('r1', 'p1', [
        tcResult('tc-1', [
          evidence('e1', inside),
          evidence('e2', `${DOC_DIR}photos/b.jpg`),
          evidence('e3', `${EVIDENCE_DIR}../b.jpg`),
          evidence('e4', 'file:///elsewhere/evidence/c.jpg'),
        ]),
      ]),
    ];
    expect(evidenceUrisOfRuns(runs, DOC_DIR)).toEqual([inside]);
  });

  it('returns an empty list when documentDirectory is null', () => {
    const runs = [run('r1', 'p1', [tcResult('tc-1', [evidence('e1', `${EVIDENCE_DIR}a.jpg`)])])];
    expect(evidenceUrisOfRuns(runs, null)).toEqual([]);
  });

  it('keeps a duplicate uri once, at the position of its first occurrence', () => {
    const a = `${EVIDENCE_DIR}a.jpg`;
    const b = `${EVIDENCE_DIR}b.jpg`;
    const c = `${EVIDENCE_DIR}c.jpg`;
    const runs = [
      run('r1', 'p1', [tcResult('tc-1', [evidence('e1', a), evidence('e2', b)])]),
      run('r2', 'p1', [tcResult('tc-2', [evidence('e3', b), evidence('e4', a), evidence('e5', c)])]),
    ];
    expect(evidenceUrisOfRuns(runs, DOC_DIR)).toEqual([a, b, c]);
  });
});

describe('deleteScenarioProject', () => {
  it('removes a project whose run has no evidence, and returns no evidence uris', () => {
    const state = stateWith({
      projects: [project('p1'), project('p2')],
      scenarioTestCases: [testCase('tc-1', 'p1'), testCase('tc-2', 'p2')],
      projectRuns: [
        run('r1', 'p1', [tcResult('tc-1', [])]),
        run('r2', 'p2', [tcResult('tc-2', [])]),
      ],
    });

    const out = deleteScenarioProject(state, 'p1', DOC_DIR);

    expect(out.result).toEqual({ ok: true, value: { evidenceUris: [] } });
    expect(out.state.projects.map((p) => p.id)).toEqual(['p2']);
    expect(out.state.scenarioTestCases.map((t) => t.id)).toEqual(['tc-2']);
    expect(out.state.projectRuns.map((r) => r.id)).toEqual(['r2']);
  });

  it('returns each evidence uri of the removed runs once', () => {
    const a = `${EVIDENCE_DIR}a.jpg`;
    const state = stateWith({
      projects: [project('p1')],
      scenarioTestCases: [testCase('tc-1', 'p1')],
      projectRuns: [
        run('r1', 'p1', [tcResult('tc-1', [evidence('e1', a)])]),
        run('r2', 'p1', [tcResult('tc-1', [evidence('e2', a)])]),
      ],
    });

    const out = deleteScenarioProject(state, 'p1', DOC_DIR);

    expect(out.result).toEqual({ ok: true, value: { evidenceUris: [a] } });
    expect(out.state.projectRuns).toEqual([]);
  });

  it('returns the same state and ok false with the not-found message when the project is unknown', () => {
    const state = stateWith({
      projects: [project('p1')],
      scenarioTestCases: [testCase('tc-1', 'p1')],
      projectRuns: [run('r1', 'p1', [tcResult('tc-1', [])])],
    });

    const out = deleteScenarioProject(state, 'missing', DOC_DIR);

    expect(out.state).toBe(state);
    expect(out.result).toEqual({
      ok: false,
      errors: { projectId: SCENARIO_MESSAGES.projectNotFound },
    });
    expect(SCENARIO_MESSAGES.projectNotFound).toBe('Project tidak ditemukan');
  });
});
