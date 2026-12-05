import fc from 'fast-check';
import { projectRunCounts, projectRunsNewestFirst } from '../scenario';
import type { AppState } from '../../types/workspace';
import type { ProjectRun } from '../../types/scenario';

// Small pool so ties on finishedAt are frequent; includes unparseable stamps.
const stampArb = fc.constantFrom(
  '2025-01-01T00:00:00.000Z',
  '2025-01-02T00:00:00.000Z',
  '2025-03-05T10:20:30.000Z',
  '2026-01-01T00:00:00.000Z',
  'not-a-date',
);

const runsArb: fc.Arbitrary<ProjectRun[]> = fc
  .array(
    fc.record({
      finishedAt: stampArb,
      pass: fc.integer({ min: 0, max: 10 }),
      fail: fc.integer({ min: 0, max: 10 }),
      blocked: fc.integer({ min: 0, max: 10 }),
      extra: fc.integer({ min: 0, max: 10 }),
    }),
    { maxLength: 15 },
  )
  .map((items) =>
    items.map(
      (it, i): ProjectRun => ({
        id: `RUN-${String(i).padStart(3, '0')}`,
        projectId: 'PRJ-1',
        title: `Run ${i}`,
        productId: 'brimo',
        finishedAt: it.finishedAt,
        confirmedAt: it.finishedAt,
        testerPersonalNumber: '12345',
        testerDisplayName: null,
        results: [],
        pass: it.pass,
        fail: it.fail,
        blocked: it.blocked,
        total: it.pass + it.fail + it.blocked + it.extra,
        confluence: { status: 'not_sent' },
      }),
    ),
  )
  .chain((runs) =>
    fc.shuffledSubarray(runs, { minLength: runs.length, maxLength: runs.length }),
  );

function stateOf(runs: ProjectRun[]): AppState {
  return { projectRuns: runs } as unknown as AppState;
}

function time(iso: string): number {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? Number.NEGATIVE_INFINITY : t;
}

// Feature: phase4-scenario-testing, Property 15: Selector ordering
// **Validates: Requirements 10.1, 10.2**
describe('Property 15: selector ordering', () => {
  it('projectRunsNewestFirst is ordered, a permutation and non-mutating', () => {
    fc.assert(
      fc.property(runsArb, (runs) => {
        const input = [...runs];
        const state = stateOf(input);
        const out = projectRunsNewestFirst(state);

        // does not mutate input
        expect(state.projectRuns).toBe(input);
        expect(input.map((r) => r.id)).toEqual(runs.map((r) => r.id));
        expect(out).not.toBe(input);

        // permutation (same objects)
        expect(out).toHaveLength(runs.length);
        expect(out.map((r) => r.id).sort()).toEqual(runs.map((r) => r.id).sort());
        for (const r of out) expect(runs).toContain(r);

        // non-increasing finishedAt, ties by id descending
        for (let i = 1; i < out.length; i++) {
          const a = out[i - 1];
          const b = out[i];
          const ta = time(a.finishedAt);
          const tb = time(b.finishedAt);
          expect(ta).toBeGreaterThanOrEqual(tb);
          if (ta === tb) expect(a.id > b.id).toBe(true);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('projectRunCounts equals the stored counts', () => {
    fc.assert(
      fc.property(runsArb, (runs) => {
        for (const r of runs) {
          const c = projectRunCounts(r);
          expect(c.pass).toBe(r.pass);
          expect(c.fail).toBe(r.fail);
          expect(c.blocked).toBe(r.blocked);
          expect(c.total).toBe(r.total);
          expect(c.notRun).toBe(r.total - r.pass - r.fail - r.blocked);
        }
      }),
      { numRuns: 100 },
    );
  });
});
