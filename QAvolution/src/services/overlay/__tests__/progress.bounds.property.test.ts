// Feature: phase6-test-overlay, Property 1: Progress stays within bounds
// **Validates: Requirements 3.1, 4.1, 4.2**
import fc from 'fast-check';
import {
  applyProgressAction,
  progressLabel,
  type ProgressAction,
  type ProgressState,
} from '../progress';

const actionArb: fc.Arbitrary<ProgressAction> = fc.constantFrom(
  { type: 'DONE' } as const,
  { type: 'BACK' } as const,
);

const stateArb: fc.Arbitrary<ProgressState> = fc
  .uniqueArray(fc.integer({ min: 0, max: 100000 }), { minLength: 1, maxLength: 30 })
  .chain((nums) => {
    const ids = nums.map((n) => `tc-${n}`);
    return fc.integer({ min: 0, max: ids.length - 1 }).map((index) => ({
      projectId: 'p1',
      revision: 0,
      index,
      total: ids.length,
      testCaseIds: ids,
      done: [],
      runDevice: null,
      sensitiveWarningShown: false,
      updatedAt: '2025-01-01T00:00:00.000Z',
    }));
  });

describe('Property 1: progress stays within bounds', () => {
  it('index in [0, N-1] and 0 <= x <= N after any DONE/BACK sequence', () => {
    fc.assert(
      fc.property(stateArb, fc.array(actionArb, { maxLength: 80 }), (initial, actions) => {
        let s = initial;
        for (const a of actions) {
          s = applyProgressAction(s, a);
          if (s.index < 0 || s.index > s.total - 1) return false;
          const x = new Set(s.done).size;
          if (x < 0 || x > s.total || x !== s.done.length) return false;
          if (progressLabel(s) !== `${s.done.length}/${s.total}`) return false;
        }
        return true;
      }),
      { numRuns: 200 },
    );
  });
});
