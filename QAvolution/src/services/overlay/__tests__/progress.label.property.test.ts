// Feature: phase6-test-overlay, Property 9: Progress label matches the state
// **Validates: Requirements 3.1, 3.3**
import fc from 'fast-check';
import {
  activeTestCase,
  applyProgressAction,
  progressLabel,
  type ProgressAction,
  type ProgressState,
} from '../progress';

const actionArb: fc.Arbitrary<ProgressAction> = fc.constantFrom(
  { type: 'DONE' } as const,
  { type: 'BACK' } as const,
);

// done adalah subset testCaseIds menurut urutan; index boleh di luar daftar (-3..N+3).
const stateArb: fc.Arbitrary<ProgressState> = fc
  .uniqueArray(fc.integer({ min: 0, max: 100000 }), { minLength: 1, maxLength: 30 })
  .chain((nums) => {
    const ids = nums.map((n) => `tc-${n}`);
    return fc
      .tuple(
        fc.array(fc.boolean(), { minLength: ids.length, maxLength: ids.length }),
        fc.integer({ min: -3, max: ids.length + 3 }),
      )
      .map(([flags, index]) => ({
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

describe('Property 9: progress label matches the state', () => {
  it('label equals `${done.length}/${total}` and done ids belong to testCaseIds', () => {
    fc.assert(
      fc.property(stateArb, fc.array(actionArb, { maxLength: 40 }), (initial, actions) => {
        let s = initial;
        const check = (st: ProgressState) =>
          progressLabel(st) === `${st.done.length}/${st.total}` &&
          st.done.every((id) => st.testCaseIds.includes(id));
        if (!check(s)) return false;
        for (const a of actions) {
          s = applyProgressAction(s, a);
          if (!check(s)) return false;
        }
        return true;
      }),
      { numRuns: 200 },
    );
  });

  it('activeTestCase matches testCaseIds[index], and is null when index is out of range', () => {
    fc.assert(
      fc.property(stateArb, (s) => {
        const active = activeTestCase(s);
        if (s.index >= 0 && s.index < s.testCaseIds.length) {
          return active === s.testCaseIds[s.index] && s.testCaseIds.includes(active as string);
        }
        return active === null;
      }),
      { numRuns: 200 },
    );
  });

  it('activeTestCase is never null after any DONE/BACK sequence from an in-range index', () => {
    fc.assert(
      fc.property(
        stateArb.filter((s) => s.index >= 0 && s.index < s.total),
        fc.array(actionArb, { maxLength: 40 }),
        (initial, actions) => {
          let s = initial;
          for (const a of actions) {
            s = applyProgressAction(s, a);
            if (activeTestCase(s) !== s.testCaseIds[s.index]) return false;
          }
          return activeTestCase(s) !== null;
        },
      ),
      { numRuns: 200 },
    );
  });
});
