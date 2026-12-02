import fc from 'fast-check';
import { projectRunsNewestFirst } from '../scenario';
import type { AppState } from '../../types/workspace';
import type { ProjectRun } from '../../types/scenario';

// Feature: phase7-workspace-defect-navigation, Property 5: Urutan run terbaru dulu
// **Validates: Requirements 1.4, 12.4**

// Mix of a wide valid ISO range and a small pool, so ties on finishedAt are common.
const POOL_STAMPS = [
  '2025-01-01T00:00:00.000Z',
  '2025-01-02T00:00:00.000Z',
  '2025-03-05T10:20:30.000Z',
  '2026-01-01T00:00:00.000Z',
];

const finishedAtArb: fc.Arbitrary<string> = fc.oneof(
  { weight: 1, arbitrary: fc.date({ min: new Date('2000-01-01T00:00:00.000Z'), max: new Date('2030-12-31T23:59:59.999Z'), noInvalidDate: true }).map((d) => d.toISOString()) },
  { weight: 2, arbitrary: fc.constantFrom(...POOL_STAMPS) },
);

const runsArb: fc.Arbitrary<ProjectRun[]> = fc
  .array(
    fc.record({
      title: fc.string({ maxLength: 20 }),
      productId: fc.string({ maxLength: 10 }),
      finishedAt: finishedAtArb,
      pass: fc.integer({ min: 0, max: 10 }),
      fail: fc.integer({ min: 0, max: 10 }),
      blocked: fc.integer({ min: 0, max: 10 }),
    }),
    { maxLength: 20 },
  )
  .map((items) =>
    items.map(
      (it, i): ProjectRun => ({
        id: `RUN-${String(i).padStart(3, '0')}`,
        projectId: 'PRJ-1',
        title: it.title,
        productId: it.productId,
        finishedAt: it.finishedAt,
        confirmedAt: it.finishedAt,
        testerPersonalNumber: '12345',
        testerDisplayName: null,
        results: [],
        pass: it.pass,
        fail: it.fail,
        blocked: it.blocked,
        total: it.pass + it.fail + it.blocked,
        confluence: { status: 'not_sent' },
      }),
    ),
  )
  // Random input order, so the property is checked against unsorted input.
  .chain((runs) => fc.shuffledSubarray(runs, { minLength: runs.length, maxLength: runs.length }));

function stateOf(runs: ProjectRun[]): AppState {
  return { projectRuns: runs } as unknown as AppState;
}

function timeOf(iso: string): number {
  return Date.parse(iso);
}

describe('Property 5: urutan run terbaru dulu', () => {
  it('projectRunsNewestFirst returns a permutation of the input, ordered by finishedAt descending', () => {
    fc.assert(
      fc.property(runsArb, (runs) => {
        const inputIds = runs.map((r) => r.id);
        const out = projectRunsNewestFirst(stateOf(runs));

        // Input is not mutated.
        expect(runs.map((r) => r.id)).toEqual(inputIds);

        // Permutation: same length and the same members.
        expect(out).toHaveLength(runs.length);
        expect(out.map((r) => r.id).sort()).toEqual([...inputIds].sort());
        for (const r of out) expect(runs).toContain(r);

        // finishedAt is non-increasing from one element to the next.
        for (let i = 1; i < out.length; i++) {
          expect(timeOf(out[i - 1].finishedAt)).toBeGreaterThanOrEqual(timeOf(out[i].finishedAt));
        }
      }),
      { numRuns: 100 },
    );
  });

  it('projectRunsNewestFirst is idempotent: applying it to its own output keeps the same order', () => {
    fc.assert(
      fc.property(runsArb, (runs) => {
        const once = projectRunsNewestFirst(stateOf(runs));
        const twice = projectRunsNewestFirst(stateOf(once));
        expect(twice.map((r) => r.id)).toEqual(once.map((r) => r.id));
      }),
      { numRuns: 100 },
    );
  });
});
