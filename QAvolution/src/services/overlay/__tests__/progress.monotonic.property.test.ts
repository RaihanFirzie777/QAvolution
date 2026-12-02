// Feature: phase6-test-overlay, Property 2: Marking done is monotonic and BACK keeps progress
// **Validates: Requirements 4.1, 4.2, 4.3**
import fc from 'fast-check';
import {
  applyProgressAction,
  type ProgressAction,
  type ProgressState,
} from '../progress';

const actionArb: fc.Arbitrary<ProgressAction> = fc.constantFrom(
  { type: 'DONE' } as const,
  { type: 'BACK' } as const,
);

// State acak dengan done = subset acak dari testCaseIds (urut menurut testCaseIds).
const stateArb: fc.Arbitrary<ProgressState> = fc
  .uniqueArray(fc.integer({ min: 0, max: 100000 }), { minLength: 1, maxLength: 30 })
  .chain((nums) => {
    const ids = nums.map((n) => `tc-${n}`);
    return fc
      .tuple(
        fc.integer({ min: 0, max: ids.length - 1 }),
        fc.array(fc.boolean(), { minLength: ids.length, maxLength: ids.length }),
      )
      .map(([index, flags]) => ({
        projectId: 'p1',
        revision: 0,
        index,
        total: ids.length,
        testCaseIds: ids,
        done: ids.filter((_, i) => flags[i]),
        runDevice: null,
        sensitiveWarningShown: false,
        updatedAt: '2025-01-01T00:00:00.000Z',
      }));
  });

const sameSet = (a: string[], b: string[]) =>
  a.length === b.length && a.every((x) => b.includes(x));

describe('Property 2: marking done is monotonic and BACK keeps progress', () => {
  it('done never shrinks across any DONE/BACK sequence', () => {
    fc.assert(
      fc.property(stateArb, fc.array(actionArb, { maxLength: 80 }), (initial, actions) => {
        let s = initial;
        for (const a of actions) {
          const next = applyProgressAction(s, a);
          if (!s.done.every((id) => next.done.includes(id))) return false;
          s = next;
        }
        return true;
      }),
      { numRuns: 200 },
    );
  });

  it('DONE adds the active test case to done', () => {
    fc.assert(
      fc.property(stateArb, (s) => {
        const next = applyProgressAction(s, { type: 'DONE' });
        return next.done.includes(s.testCaseIds[s.index]);
      }),
      { numRuns: 200 },
    );
  });

  it('DONE twice on the same active test case equals DONE once', () => {
    fc.assert(
      fc.property(stateArb, (s) => {
        const once = applyProgressAction(s, { type: 'DONE' });
        // Kembalikan index ke test case yang sama agar DONE kedua menandai id yang sama.
        const twice = applyProgressAction({ ...once, index: s.index }, { type: 'DONE' });
        return sameSet(once.done, twice.done);
      }),
      { numRuns: 200 },
    );
  });

  it('DONE twice at the last index equals DONE once', () => {
    fc.assert(
      fc.property(stateArb, (s) => {
        const last = { ...s, index: s.total - 1 };
        const once = applyProgressAction(last, { type: 'DONE' });
        const twice = applyProgressAction(once, { type: 'DONE' });
        return sameSet(once.done, twice.done);
      }),
      { numRuns: 200 },
    );
  });

  it('BACK leaves done unchanged', () => {
    fc.assert(
      fc.property(stateArb, (s) => {
        const next = applyProgressAction(s, { type: 'BACK' });
        return next.done.length === s.done.length && next.done.every((id, i) => id === s.done[i]);
      }),
      { numRuns: 200 },
    );
  });
});
