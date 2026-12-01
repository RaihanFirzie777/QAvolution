import fc from 'fast-check';
import { nextId } from '../../utils/ids';
import { recordEvidence } from '../mutations';
import { evidenceForTestCase } from '../selectors';
import type { AppState, Evidence, EvidenceStatus, TestCase } from '../../types/workspace';

const PRODUCT_IDS = ['brimo', 'qita', 'lainnya'];
const STATUSES: EvidenceStatus[] = ['Pass', 'Fail', 'Blocked'];
const MIN_T = Date.UTC(2020, 0, 1);
const MAX_T = Date.UTC(2030, 0, 1);

const isoArb = fc.integer({ min: MIN_T, max: MAX_T }).map((t) => new Date(t).toISOString());

const testCaseArb: fc.Arbitrary<Omit<TestCase, 'id'>> = fc.record({
  productId: fc.constantFrom(...PRODUCT_IDS),
  requirementId: fc.constantFrom('REQ-1', 'REQ-2', 'REQ-3'),
  title: fc.string({ minLength: 1, maxLength: 20 }),
  steps: fc.array(fc.string({ minLength: 1, maxLength: 10 }), { minLength: 1, maxLength: 3 }),
  expectedResult: fc.string({ minLength: 1, maxLength: 20 }),
  createdAt: isoArb,
});

// The seed used for the call. Existing Evidence ids are sometimes built from the
// same seed so the mutation must skip colliding ids.
const idSeedArb = fc.record({
  counter: fc.integer({ min: 0, max: 50 }),
  now: fc.integer({ min: MIN_T, max: MAX_T }),
});

const scenarioArb = idSeedArb.chain((idSeed) =>
  fc
    .record({
      testCases: fc.array(testCaseArb, { minLength: 1, maxLength: 8 }),
      evidence: fc.array(
        fc.record({
          tcIndex: fc.nat(),
          status: fc.constantFrom(...STATUSES),
          note: fc.string({ maxLength: 20 }),
          createdAt: isoArb,
          collide: fc.boolean(),
        }),
        { maxLength: 10 },
      ),
      pickIndex: fc.nat(),
      input: fc.record({
        status: fc.constantFrom(...STATUSES),
        note: fc.string({ maxLength: 40 }),
      }),
      nowT: fc.integer({ min: MIN_T, max: MAX_T }),
    })
    .map(({ testCases, evidence, pickIndex, input, nowT }) => {
      const tcs: TestCase[] = testCases.map((tc, i) => ({ ...tc, id: `TC-${i + 1}` }));
      const ev: Evidence[] = evidence.map((e, i) => {
        const tc = tcs[e.tcIndex % tcs.length];
        return {
          id: e.collide ? nextId('EV', { counter: idSeed.counter + i, now: idSeed.now }) : `ev-${i + 1}`,
          productId: tc.productId,
          testCaseId: tc.id,
          status: e.status,
          note: e.note,
          createdAt: e.createdAt,
        };
      });
      const state: AppState = {
        version: 2,
        activeProductId: null,
        requirements: [],
        testCases: tcs,
        evidence: ev,
        activities: [],
        projects: [],
        scenarioTestCases: [],
        projectRuns: [],
        lastFolderUrlByProduct: {},
      };
      return { state, testCase: tcs[pickIndex % tcs.length], input, now: new Date(nowT), idSeed };
    }),
);

describe('recordEvidence', () => {
  // Feature: phase3-workspace-navigation, Property 15: For any valid Evidence input, recording Evidence and then reading the Evidence of its Test_Case returns an Evidence with the submitted status and note
  // **Validates: Requirements 8.7**
  it('Property 15: recording evidence round-trips', () => {
    fc.assert(
      fc.property(scenarioArb, ({ state, testCase, input, now, idSeed }) => {
        const { state: next, result } = recordEvidence(state, testCase.id, input, now, idSeed);

        expect(result.ok).toBe(true);
        if (!result.ok) return;

        const read = evidenceForTestCase(next, testCase.id);
        const matches = read.filter((e) => e.id === result.value.id);

        expect(matches).toHaveLength(1);
        expect(matches[0].status).toBe(input.status);
        expect(matches[0].note).toBe(input.note);
        expect(matches[0].testCaseId).toBe(testCase.id);
        expect(matches[0].productId).toBe(testCase.productId);
        // The new id does not collide with any id already in the state.
        expect(state.evidence.some((e) => e.id === result.value.id)).toBe(false);
      }),
      { numRuns: 200 },
    );
  });
});
