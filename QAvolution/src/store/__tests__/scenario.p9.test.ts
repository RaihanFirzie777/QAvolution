// Feature: phase4-scenario-testing, Property 9: Model-based tally
// Validates: Requirements 6.2, 7.10
import fc from 'fast-check';

import type {
  Project,
  RunResult,
  RunTestCaseResult,
  ScenarioTestCase,
} from '../../types/scenario';
import { buildProjectRun } from '../scenario';

type Op =
  | { kind: 'set'; index: number; result: RunResult }
  | { kind: 'change'; index: number; result: RunResult }
  | { kind: 'clear'; index: number };

const RESULTS: RunResult[] = ['Pass', 'Fail', 'Blocked'];

const project: Project = {
  id: 'PRJ-1',
  title: 'Project',
  productId: 'p1',
  mode: 'manual',
  frdText: null,
  trdText: null,
  confluenceFolderUrl: null,
  status: 'Approved',
  createdAt: '2025-01-01T00:00:00.000Z',
};

function makeTestCases(n: number): ScenarioTestCase[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `STC-${i + 1}`,
    projectId: project.id,
    order: i + 1,
    functionName: 'Fn',
    name: `TC ${i + 1}`,
    testData: '',
    steps: ['step'],
    expectedResult: 'ok',
  }));
}

const resultArb = fc.constantFrom<RunResult>(...RESULTS);

const opArb = (n: number): fc.Arbitrary<Op> =>
  fc.oneof(
    fc.record({ kind: fc.constant('set' as const), index: fc.nat(n - 1), result: resultArb }),
    fc.record({ kind: fc.constant('change' as const), index: fc.nat(n - 1), result: resultArb }),
    fc.record({ kind: fc.constant('clear' as const), index: fc.nat(n - 1) }),
  ) as fc.Arbitrary<Op>;

const scenarioArb = fc
  .integer({ min: 1, max: 8 })
  .chain((n) => fc.tuple(fc.constant(n), fc.array(opArb(n), { maxLength: 40 })));

describe('Property 9: model-based tally', () => {
  it('buildProjectRun counts equal a reference Map after random set/change/clear', () => {
    fc.assert(
      fc.property(scenarioArb, ([n, ops]) => {
        const testCases = makeTestCases(n);
        let draft: RunTestCaseResult[] = [];
        const model = new Map<string, RunResult>();

        for (const op of ops) {
          const id = testCases[op.index].id;
          const existing = draft.find((r) => r.scenarioTestCaseId === id);
          if (op.kind === 'set') {
            // Set: record a result for a test case that has none yet.
            if (!existing || existing.result === null) {
              draft = existing
                ? draft.map((r) => (r === existing ? { ...r, result: op.result } : r))
                : [...draft, { scenarioTestCaseId: id, result: op.result, evidence: [] }];
              model.set(id, op.result);
            }
          } else if (op.kind === 'change') {
            // Change: replace an existing result.
            if (existing && existing.result !== null) {
              draft = draft.map((r) => (r === existing ? { ...r, result: op.result } : r));
              model.set(id, op.result);
            }
          } else if (existing) {
            // Clear: result goes back to null (not run).
            draft = draft.map((r) => (r === existing ? { ...r, result: null } : r));
            model.delete(id);
          }
        }

        const when = new Date('2025-01-02T00:00:00.000Z');
        const run = buildProjectRun(
          project,
          testCases,
          draft,
          when,
          when,
          { personalNumber: '123', displayName: null },
          'RUN-1',
        );

        const tally = (r: RunResult) => [...model.values()].filter((v) => v === r).length;
        expect(run.pass).toBe(tally('Pass'));
        expect(run.fail).toBe(tally('Fail'));
        expect(run.blocked).toBe(tally('Blocked'));
        expect(run.total).toBe(n);
        for (const r of run.results) {
          expect(r.result ?? null).toBe(model.get(r.scenarioTestCaseId) ?? null);
        }
      }),
      { numRuns: 200 },
    );
  });
});
