import fc from 'fast-check';
import {
  SCENARIO_MESSAGES,
  addScenarioTestCase,
  deleteScenarioTestCase,
  updateScenarioTestCase,
} from '../scenario';
import { STATE_VERSION } from '../seed';
import type { Project, ProjectStatus, ScenarioTestCase } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

const lockedStatusArb = fc.constantFrom<ProjectStatus>('Approved', 'Completed');
const modeArb = fc.constantFrom<'manual' | 'ai'>('manual', 'ai');

const textArb = fc.string({ maxLength: 20 });
const inputArb = fc.record({
  functionName: textArb,
  name: textArb,
  testData: textArb,
  steps: fc.array(textArb, { maxLength: 4 }),
  expectedResult: textArb,
  jiraKey: fc.option(textArb, { nil: '' }),
});

const validInput = {
  jiraKey: '',
  functionName: 'Login',
  name: 'Login berhasil',
  testData: '',
  steps: ['Buka aplikasi'],
  expectedResult: 'Masuk ke beranda',
};

function projectOf(id: string, status: ProjectStatus, mode: 'manual' | 'ai'): Project {
  return {
    id,
    title: `Project ${id}`,
    productId: 'brimo',
    mode,
    frdText: mode === 'ai' ? 'FRD' : null,
    trdText: null,
    confluenceFolderUrl: null,
    status,
    createdAt: '2025-01-01T00:00:00.000Z',
  };
}

function testCaseOf(id: string, projectId: string, order: number): ScenarioTestCase {
  return {
    id,
    projectId,
    order,
    functionName: 'Fn',
    name: `TC ${id}`,
    testData: '',
    steps: ['langkah'],
    expectedResult: 'hasil',
  };
}

function stateWith(projects: Project[], scenarioTestCases: ScenarioTestCase[]): AppState {
  return {
    version: STATE_VERSION,
    activeProductId: null,
    requirements: [],
    testCases: [],
    evidence: [],
    activities: [],
    projects,
    scenarioTestCases,
    projectRuns: [],
    lastFolderUrlByProduct: {},
  };
}

describe('Property 6: Lock after approval', () => {
  // Feature: phase4-scenario-testing, Property 6: Lock after approval
  // **Validates: Requirements 2.10**
  it('add, update and delete return the identical state with the locked message for Approved/Completed projects', () => {
    fc.assert(
      fc.property(
        lockedStatusArb,
        modeArb,
        fc.integer({ min: 1, max: 4 }),
        fc.integer({ min: 0, max: 3 }),
        inputArb,
        fc.integer({ min: 0, max: 1000 }),
        (status, mode, count, pick, input, counter) => {
          const project = projectOf('PRJ-L', status, mode);
          const tcs = Array.from({ length: count }, (_, i) => testCaseOf(`STC-${i}`, project.id, i + 1));
          const state = stateWith([project], tcs);
          const target = tcs[pick % count];
          const seed = { counter, now: 1700000000000 };

          const added = addScenarioTestCase(state, project.id, input, seed);
          expect(added.state).toBe(state);
          expect(added.result.ok).toBe(false);
          if (!added.result.ok) expect(Object.values(added.result.errors)).toContain(SCENARIO_MESSAGES.locked);

          const updated = updateScenarioTestCase(state, target.id, input);
          expect(updated.state).toBe(state);
          expect(updated.result.ok).toBe(false);
          if (!updated.result.ok) expect(Object.values(updated.result.errors)).toContain(SCENARIO_MESSAGES.locked);

          const deleted = deleteScenarioTestCase(state, target.id);
          expect(deleted.state).toBe(state);
          expect(deleted.result.ok).toBe(false);
          if (!deleted.result.ok) expect(Object.values(deleted.result.errors)).toContain(SCENARIO_MESSAGES.locked);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('locked takes precedence even for fully valid input', () => {
    for (const status of ['Approved', 'Completed'] as const) {
      const project = projectOf('PRJ-L', status, 'manual');
      const tc = testCaseOf('STC-0', project.id, 1);
      const state = stateWith([project], [tc]);
      const added = addScenarioTestCase(state, project.id, validInput, { counter: 0, now: 1 });
      expect(added.state).toBe(state);
      expect(updateScenarioTestCase(state, tc.id, validInput).state).toBe(state);
      expect(deleteScenarioTestCase(state, tc.id).state).toBe(state);
    }
  });
});
