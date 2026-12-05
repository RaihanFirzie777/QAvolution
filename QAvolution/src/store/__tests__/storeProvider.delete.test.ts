// src/store/__tests__/storeProvider.delete.test.ts
// Phase 7 task 4.3: delete actions of the workspace store.
// The save-then-remove order lives in saveThenRemoveEvidence (exported from StoreProvider.tsx),
// so these tests run without rendering the provider.

import { saveThenRemoveEvidence } from '../StoreProvider';
import { deleteScenarioProject } from '../deletion';
import { deleteScenarioTestCase } from '../scenario';
import type { AppState } from '../../types/workspace';
import type { Project, ProjectRun, ScenarioTestCase } from '../../types/scenario';

const DOC = 'file:///data/app/files/';
const EVIDENCE_A = `${DOC}evidence/a.jpg`;
const EVIDENCE_B = `${DOC}evidence/b.mp4`;
const OUTSIDE = 'file:///data/app/other/c.jpg';

function project(id: string, status: Project['status']): Project {
  return {
    id,
    title: `Project ${id}`,
    productId: 'BRImo',
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: null,
    status,
    createdAt: '2025-01-01T00:00:00.000Z',
  };
}

function testCase(id: string, projectId: string, order: number): ScenarioTestCase {
  return {
    id,
    projectId,
    functionName: 'Login',
    name: `TC ${id}`,
    testData: '',
    steps: ['buka aplikasi'],
    expectedResult: 'berhasil',
    order,
  };
}

function run(id: string, projectId: string, uris: string[]): ProjectRun {
  return {
    id,
    projectId,
    title: `Run ${id}`,
    productId: 'BRImo',
    finishedAt: '2025-01-02T00:00:00.000Z',
    confirmedAt: '2025-01-02T00:00:00.000Z',
    testerPersonalNumber: '12345',
    testerDisplayName: null,
    results: [
      {
        scenarioTestCaseId: `${id}-tc`,
        result: 'Pass',
        evidence: uris.map((uri, i) => ({
          id: `${id}-ev-${i}`,
          testCaseId: `${id}-tc`,
          type: 'image' as const,
          uri,
          device: 'Android',
          capturedAt: '2025-01-02T00:00:00.000Z',
        })),
      },
    ],
    pass: 1,
    fail: 0,
    blocked: 0,
    total: 1,
    confluence: { status: 'not_sent' },
  };
}

function stateWith(partial: Partial<AppState>): AppState {
  return {
    version: 2,
    activeProductId: null,
    requirements: [],
    testCases: [],
    evidence: [],
    activities: [],
    projects: [],
    scenarioTestCases: [],
    projectRuns: [],
    lastFolderUrlByProduct: {},
    ...partial,
  };
}

describe('saveThenRemoveEvidence', () => {
  it('does not call removeEvidence when the save fails', async () => {
    const removed: string[] = [];
    const next = stateWith({});
    const saved = await saveThenRemoveEvidence(
      async () => false,
      async (uri) => {
        removed.push(uri);
      },
      next,
      [EVIDENCE_A, EVIDENCE_B],
    );
    expect(saved).toBe(false);
    expect(removed).toEqual([]);
  });

  it('calls removeEvidence exactly once for each uri after a successful save', async () => {
    const calls: string[] = [];
    const next = stateWith({});
    const saved = await saveThenRemoveEvidence(
      async () => true,
      async (uri) => {
        calls.push(uri);
      },
      next,
      [EVIDENCE_A, EVIDENCE_B],
    );
    expect(saved).toBe(true);
    expect(calls.sort()).toEqual([EVIDENCE_A, EVIDENCE_B].sort());
  });

  it('removes files only after the save has resolved', async () => {
    const log: string[] = [];
    await saveThenRemoveEvidence(
      async () => {
        await Promise.resolve();
        log.push('save');
        return true;
      },
      async (uri) => {
        log.push(`remove:${uri}`);
      },
      stateWith({}),
      [EVIDENCE_A],
    );
    expect(log).toEqual(['save', `remove:${EVIDENCE_A}`]);
  });

  it('still resolves true and removes the other files when one removal throws', async () => {
    const calls: string[] = [];
    const saved = await saveThenRemoveEvidence(
      async () => true,
      async (uri) => {
        calls.push(uri);
        if (uri === EVIDENCE_A) throw new Error('disk error');
      },
      stateWith({}),
      [EVIDENCE_A, EVIDENCE_B],
    );
    expect(saved).toBe(true);
    expect(calls).toEqual([EVIDENCE_A, EVIDENCE_B]);
  });
});

describe('deleteScenarioProject followed by saveThenRemoveEvidence', () => {
  it('passes only the evidence files inside the evidence folder, once each', async () => {
    const state = stateWith({
      projects: [project('p1', 'Completed'), project('p2', 'Draft')],
      projectRuns: [
        run('r1', 'p1', [EVIDENCE_A, EVIDENCE_A, OUTSIDE]),
        run('r2', 'p1', [EVIDENCE_B]),
        run('r3', 'p2', [EVIDENCE_A]),
      ],
    });
    const out = deleteScenarioProject(state, 'p1', DOC);
    expect(out.result.ok).toBe(true);
    if (!out.result.ok) return;

    const calls: string[] = [];
    const saved = await saveThenRemoveEvidence(
      async () => true,
      async (uri) => {
        calls.push(uri);
      },
      out.state,
      out.result.value.evidenceUris,
    );
    expect(saved).toBe(true);
    expect(calls.sort()).toEqual([EVIDENCE_A, EVIDENCE_B].sort());
    expect(out.state.projectRuns.map((r) => r.id)).toEqual(['r3']);
  });

  it('removes nothing when the save of the deleted state fails', async () => {
    const state = stateWith({
      projects: [project('p1', 'Completed')],
      projectRuns: [run('r1', 'p1', [EVIDENCE_A])],
    });
    const out = deleteScenarioProject(state, 'p1', DOC);
    if (!out.result.ok) throw new Error('expected delete to succeed');

    const calls: string[] = [];
    const saved = await saveThenRemoveEvidence(
      async () => false,
      async (uri) => {
        calls.push(uri);
      },
      out.state,
      out.result.value.evidenceUris,
    );
    expect(saved).toBe(false);
    expect(calls).toEqual([]);
  });
});

describe('deleteScenarioTestCase', () => {
  it('rejects a test case whose project is Approved and leaves the state unchanged', () => {
    const state = stateWith({
      projects: [project('p1', 'Approved')],
      scenarioTestCases: [testCase('t1', 'p1', 1), testCase('t2', 'p1', 2)],
    });
    const out = deleteScenarioTestCase(state, 't1');
    expect(out.result.ok).toBe(false);
    expect(out.state).toBe(state);
  });

  it('rejects a test case whose project is Completed and leaves the state unchanged', () => {
    const state = stateWith({
      projects: [project('p1', 'Completed')],
      scenarioTestCases: [testCase('t1', 'p1', 1)],
    });
    const out = deleteScenarioTestCase(state, 't1');
    expect(out.result.ok).toBe(false);
    expect(out.state).toBe(state);
  });

  it('renumbers the remaining test cases of a Draft project to 1..N', () => {
    const state = stateWith({
      projects: [project('p1', 'Draft')],
      scenarioTestCases: [testCase('t1', 'p1', 1), testCase('t2', 'p1', 2), testCase('t3', 'p1', 3)],
    });
    const out = deleteScenarioTestCase(state, 't2');
    expect(out.result.ok).toBe(true);
    const orders = out.state.scenarioTestCases.map((t) => [t.id, t.order]);
    expect(orders).toEqual([
      ['t1', 1],
      ['t3', 2],
    ]);
  });

  it('renumbers from 1 when the first test case is deleted', () => {
    const state = stateWith({
      projects: [project('p1', 'Draft')],
      scenarioTestCases: [testCase('t1', 'p1', 1), testCase('t2', 'p1', 2), testCase('t3', 'p1', 3)],
    });
    const out = deleteScenarioTestCase(state, 't1');
    expect(out.state.scenarioTestCases.map((t) => [t.id, t.order])).toEqual([
      ['t2', 1],
      ['t3', 2],
    ]);
  });
});
