import fc from 'fast-check';
import { canDeleteTestCase } from '../deletion';
import { deleteScenarioTestCase } from '../scenario';
import { validateState } from '../../services/workspaceStorage';
import type { Project, ProjectStatus, ScenarioTestCase } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

// Feature: phase7-workspace-defect-navigation, Property 2: Hapus test case hanya untuk project Draft
// **Validates: Requirements 14.1, 14.8**

const NUM_RUNS = 100;
const CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789 '.split('');

const textArb = fc
  .array(fc.constantFrom(...CHARS), { minLength: 1, maxLength: 12 })
  .map((chars) => `x${chars.join('')}`);

type ProjectSpec = { status: ProjectStatus; tcCount: number; name: string };

const projectSpecArb: fc.Arbitrary<ProjectSpec> = fc.record({
  status: fc.constantFrom<ProjectStatus>('Draft', 'Approved', 'Completed'),
  tcCount: fc.integer({ min: 0, max: 4 }),
  name: textArb,
});

/** Builds a valid AppState. Project `proj-0` is the target project; the others are context. */
function buildState(specs: ProjectSpec[]): AppState {
  const projects: Project[] = [];
  const scenarioTestCases: ScenarioTestCase[] = [];
  specs.forEach((spec, i) => {
    const projectId = `proj-${i}`;
    projects.push({
      id: projectId,
      title: spec.name,
      productId: 'brimo',
      mode: 'manual',
      frdText: null,
      trdText: null,
      confluenceFolderUrl: null,
      status: spec.status,
      createdAt: '2025-01-01T00:00:00.000Z',
    });
    for (let j = 0; j < spec.tcCount; j++) {
      scenarioTestCases.push({
        id: `${projectId}-tc-${j}`,
        projectId,
        functionName: spec.name,
        name: `${spec.name} ${j + 1}`,
        testData: 'data',
        steps: ['langkah'],
        expectedResult: 'hasil',
        order: j + 1,
      });
    }
  });
  return {
    version: 2,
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

/**
 * A state plus a test case of `proj-0`. `proj-0` has at least one test case, so the target always exists.
 * The status of `proj-0` comes from `targetStatusArb`.
 */
function scenarioArb(targetStatusArb: fc.Arbitrary<ProjectStatus>) {
  return fc
    .record({
      targetStatus: targetStatusArb,
      targetTcCount: fc.integer({ min: 1, max: 4 }),
      targetName: textArb,
      others: fc.array(projectSpecArb, { maxLength: 3 }),
      pick: fc.nat(),
    })
    .map(({ targetStatus, targetTcCount, targetName, others, pick }) => {
      const specs: ProjectSpec[] = [
        { status: targetStatus, tcCount: targetTcCount, name: targetName },
        ...others,
      ];
      const state = buildState(specs);
      const targetTcs = state.scenarioTestCases.filter((t) => t.projectId === 'proj-0');
      const testCaseId = targetTcs[pick % targetTcs.length].id;
      return { state, testCaseId };
    });
}

describe('Property 2: Hapus test case hanya untuk project Draft', () => {
  it('Approved or Completed project: deleting a test case returns ok false and the same state', () => {
    fc.assert(
      fc.property(
        scenarioArb(fc.constantFrom<ProjectStatus>('Approved', 'Completed')),
        ({ state, testCaseId }) => {
          expect(validateState(state)).toBe(true);
          const target = state.scenarioTestCases.find((t) => t.id === testCaseId);
          const project = state.projects.find((p) => p.id === target?.projectId);
          expect(project).toBeDefined();
          expect(canDeleteTestCase(project!)).toBe(false);

          const { state: next, result } = deleteScenarioTestCase(state, testCaseId);

          expect(result.ok).toBe(false);
          expect(next).toBe(state);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  it('Draft project: deleting a test case follows deleteScenarioTestCase (ok true, one test case fewer)', () => {
    fc.assert(
      fc.property(scenarioArb(fc.constant<ProjectStatus>('Draft')), ({ state, testCaseId }) => {
        expect(validateState(state)).toBe(true);
        const project = state.projects.find((p) => p.id === 'proj-0');
        expect(canDeleteTestCase(project!)).toBe(true);

        const { state: next, result } = deleteScenarioTestCase(state, testCaseId);

        expect(result.ok).toBe(true);
        expect(next.scenarioTestCases.length).toBe(state.scenarioTestCases.length - 1);
        expect(next.scenarioTestCases.some((t) => t.id === testCaseId)).toBe(false);
        // Remaining test cases of the project are renumbered 1..N-1.
        const orders = next.scenarioTestCases
          .filter((t) => t.projectId === 'proj-0')
          .map((t) => t.order)
          .sort((a, b) => a - b);
        const count = state.scenarioTestCases.filter((t) => t.projectId === 'proj-0').length;
        expect(orders).toStrictEqual(Array.from({ length: count - 1 }, (_, i) => i + 1));
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
