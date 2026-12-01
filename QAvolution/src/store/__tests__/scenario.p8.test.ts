import fc from 'fast-check';
import { buildProjectRun, projectRunCounts } from '../scenario';
import type {
  Project,
  RunResult,
  RunTestCaseResult,
  ScenarioTestCase,
} from '../../types/scenario';

const resultArb = fc.constantFrom<RunResult | null>('Pass', 'Fail', 'Blocked', null);

const projectArb: fc.Arbitrary<Project> = fc.record({
  id: fc.constant('PRJ-1'),
  title: fc.string({ minLength: 1, maxLength: 20 }),
  productId: fc.constantFrom('brimo', 'qris'),
  mode: fc.constantFrom<'manual' | 'ai'>('manual', 'ai'),
  frdText: fc.constant(null),
  trdText: fc.constant(null),
  confluenceFolderUrl: fc.constant(null),
  status: fc.constantFrom<'Draft' | 'Approved' | 'Completed'>('Draft', 'Approved', 'Completed'),
  createdAt: fc.constant('2025-01-01T00:00:00.000Z'),
});

const dateArb = fc.date({ min: new Date('2020-01-01'), max: new Date('2030-01-01'), noInvalidDate: true });

const testerArb = fc.record({
  personalNumber: fc.string({ minLength: 1, maxLength: 10 }),
  displayName: fc.option(fc.string({ maxLength: 10 }), { nil: null }),
});

// A scenario: n test cases (ids distinct, order shuffled), a result entry for a random
// subset of them (or none), plus entries for unknown ids that must be ignored.
const scenarioArb = fc
  .integer({ min: 0, max: 12 })
  .chain((n) =>
    fc.record({
      n: fc.constant(n),
      orders: fc.shuffledSubarray(Array.from({ length: n }, (_, i) => i + 1), {
        minLength: n,
        maxLength: n,
      }),
      given: fc.array(fc.option(resultArb, { nil: undefined }), { minLength: n, maxLength: n }),
      unknown: fc.array(resultArb, { maxLength: 3 }),
      resultOrder: fc.integer({ min: 0, max: 1000 }),
    }),
  );

function buildInputs(s: {
  n: number;
  orders: number[];
  given: Array<RunResult | null | undefined>;
  unknown: Array<RunResult | null>;
  resultOrder: number;
}) {
  const testCases: ScenarioTestCase[] = s.orders.map((order, i) => ({
    id: `STC-${i}`,
    projectId: 'PRJ-1',
    functionName: 'Fn',
    name: `TC ${i}`,
    testData: '',
    steps: ['langkah'],
    expectedResult: 'hasil',
    order,
  }));
  const results: RunTestCaseResult[] = [];
  s.given.forEach((g, i) => {
    if (g !== undefined) results.push({ scenarioTestCaseId: `STC-${i}`, result: g, evidence: [] });
  });
  s.unknown.forEach((u, i) => results.push({ scenarioTestCaseId: `UNKNOWN-${i}`, result: u, evidence: [] }));
  // rotate results to vary their order
  const k = results.length ? s.resultOrder % results.length : 0;
  return { testCases, results: [...results.slice(k), ...results.slice(0, k)] };
}

describe('Property 8: Run-count invariant', () => {
  // Feature: phase4-scenario-testing, Property 8: Run-count invariant
  // **Validates: Requirements 7.3, 7.6, 7.9**
  it('counts add up, notRun is the remainder and confluence starts as not_sent', () => {
    fc.assert(
      fc.property(projectArb, scenarioArb, dateArb, dateArb, testerArb, (project, s, finishedAt, confirmedAt, tester) => {
        const { testCases, results } = buildInputs(s);
        const run = buildProjectRun(project, testCases, results, finishedAt, confirmedAt, tester, 'RUN-1');

        const withResult = new Set(
          results
            .filter((r) => r.result !== null && testCases.some((t) => t.id === r.scenarioTestCaseId))
            .map((r) => r.scenarioTestCaseId),
        );

        expect(run.total).toBe(testCases.length);
        expect(run.results).toHaveLength(run.total);
        expect(run.pass + run.fail + run.blocked).toBe(withResult.size);
        expect(run.pass).toBeGreaterThanOrEqual(0);
        expect(run.fail).toBeGreaterThanOrEqual(0);
        expect(run.blocked).toBeGreaterThanOrEqual(0);
        expect(run.results.filter((r) => r.result !== null)).toHaveLength(withResult.size);

        const counts = projectRunCounts(run);
        expect(counts.notRun).toBe(run.total - run.pass - run.fail - run.blocked);
        expect(counts.notRun).toBeGreaterThanOrEqual(0);
        expect(counts.notRun).toBe(run.results.filter((r) => r.result === null).length);
        expect(counts.total).toBe(run.total);

        expect(run.confluence).toEqual({ status: 'not_sent' });
      }),
      { numRuns: 100 },
    );
  });

  it('a run with no results has every test case not run', () => {
    const project = {
      id: 'PRJ-1', title: 'T', productId: 'brimo', mode: 'manual', frdText: null, trdText: null,
      confluenceFolderUrl: null, status: 'Approved', createdAt: '2025-01-01T00:00:00.000Z',
    } as Project;
    const tcs: ScenarioTestCase[] = [1, 2].map((order) => ({
      id: `STC-${order}`, projectId: 'PRJ-1', functionName: 'F', name: 'n', testData: '',
      steps: ['s'], expectedResult: 'e', order,
    }));
    const run = buildProjectRun(project, tcs, [], new Date(0), new Date(1), { personalNumber: '1', displayName: null }, 'R');
    expect(projectRunCounts(run)).toEqual({ pass: 0, fail: 0, blocked: 0, notRun: 2, total: 2 });
    expect(run.confluence.status).toBe('not_sent');
  });
});
