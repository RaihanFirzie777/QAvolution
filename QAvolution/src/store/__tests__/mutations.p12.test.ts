import fc from 'fast-check';
import { createTestCase } from '../mutations';
import { testCasesForProduct } from '../selectors';
import type { AppState, Priority, Requirement, RequirementStatus, TestCase } from '../../types/workspace';

// Feature: phase3-workspace-navigation, Property 12: Creating a test case increases only the active product's count by one
// For any set of Test_Cases, a valid creation increases the Active_Product's Test_Case count
// by exactly 1 and leaves other products' Test_Cases unchanged.
// **Validates: Requirements 7.8**

const PRODUCTS = ['brimo', 'qita', 'other'] as const;
const REQ_STATUSES: RequirementStatus[] = ['Draft', 'Aktif', 'Selesai'];
const PRIORITIES: Priority[] = ['Tinggi', 'Sedang', 'Rendah'];

const productArb = fc.constantFrom(...PRODUCTS);
const isoArb = fc
  .integer({ min: Date.UTC(2024, 0, 1), max: Date.UTC(2027, 11, 31) })
  .map((t) => new Date(t).toISOString());

// Non-blank text: at least one non-whitespace character, optionally padded with spaces.
const nonBlankArb = fc
  .tuple(fc.string({ maxLength: 3 }), fc.string({ minLength: 1, maxLength: 20 }), fc.string({ maxLength: 3 }))
  .filter(([, core]) => core.trim().length > 0)
  .map(([a, core, b]) => `${a.replace(/\S/g, ' ')}${core}${b.replace(/\S/g, ' ')}`);

// Steps: any mix of blank and non-blank entries with at least one non-blank entry.
const stepsArb = fc
  .tuple(
    fc.array(fc.oneof(nonBlankArb, fc.constantFrom('', ' ', '\t')), { maxLength: 4 }),
    nonBlankArb,
    fc.nat(),
  )
  .map(([rest, required, pos]) => {
    const steps = [...rest];
    steps.splice(pos % (rest.length + 1), 0, required);
    return steps;
  });

// Referentially consistent state with at least one Requirement for the active product,
// so a valid creation is always possible.
const scenarioArb = fc
  .record({
    active: productArb,
    reqs: fc.array(
      fc.record({
        productId: productArb,
        status: fc.constantFrom(...REQ_STATUSES),
        priority: fc.constantFrom(...PRIORITIES),
        createdAt: isoArb,
      }),
      { maxLength: 10 },
    ),
    tcs: fc.array(fc.record({ reqIndex: fc.nat(), createdAt: isoArb }), { maxLength: 15 }),
    reqPick: fc.nat(),
    title: nonBlankArb,
    steps: stepsArb,
    expectedResult: nonBlankArb,
    nowMs: fc.integer({ min: Date.UTC(2024, 0, 1), max: Date.UTC(2027, 11, 31) }),
    counter: fc.nat({ max: 50 }),
  })
  .map((s) => {
    const requirements: Requirement[] = [
      {
        id: 'REQ-ACTIVE',
        productId: s.active,
        title: 'Req aktif',
        description: '',
        status: 'Aktif',
        priority: 'Tinggi',
        createdAt: new Date(s.nowMs).toISOString(),
      },
      ...s.reqs.map((r, i) => ({
        id: `REQ-${i}`,
        productId: r.productId,
        title: `Req ${i}`,
        description: '',
        status: r.status,
        priority: r.priority,
        createdAt: r.createdAt,
      })),
    ];
    const testCases: TestCase[] = s.tcs.map((t, i) => {
      const req = requirements[t.reqIndex % requirements.length];
      return {
        id: `TC-${i}`,
        productId: req.productId,
        requirementId: req.id,
        title: `TC ${i}`,
        steps: ['langkah'],
        expectedResult: 'ok',
        createdAt: t.createdAt,
      };
    });
    const state: AppState = {
      version: 2,
      activeProductId: s.active,
      requirements,
      testCases,
      evidence: [],
      activities: [],
      projects: [],
      scenarioTestCases: [],
      projectRuns: [],
      lastFolderUrlByProduct: {},
    };
    const activeReqs = requirements.filter((r) => r.productId === s.active);
    const requirementId = activeReqs[s.reqPick % activeReqs.length].id;
    return {
      state,
      active: s.active,
      input: { requirementId, title: s.title, steps: s.steps, expectedResult: s.expectedResult },
      now: new Date(s.nowMs),
      idSeed: { counter: s.counter, now: s.nowMs },
    };
  });

describe('Property 12: Creating a test case increases only the active product\'s count by one', () => {
  it('a valid creation adds exactly one Test_Case to the Active_Product and leaves other products unchanged', () => {
    fc.assert(
      fc.property(scenarioArb, ({ state, active, input, now, idSeed }) => {
        const before = state.testCases.map((tc) => ({ ...tc, steps: [...tc.steps] }));
        const { state: next, result } = createTestCase(state, active, input, now, idSeed);

        expect(result.ok).toBe(true);

        // Active product count grows by exactly 1.
        expect(testCasesForProduct(next, active)).toHaveLength(
          testCasesForProduct(state, active).length + 1,
        );
        expect(next.testCases).toHaveLength(state.testCases.length + 1);

        // Every other product's Test_Cases are unchanged (same records, same order).
        for (const other of PRODUCTS.filter((p) => p !== active)) {
          expect(next.testCases.filter((tc) => tc.productId === other)).toEqual(
            before.filter((tc) => tc.productId === other),
          );
        }

        // All pre-existing Test_Cases are kept as they were; the only addition is
        // the new Test_Case of the Active_Product.
        const added = next.testCases.filter((tc) => !before.some((b) => b.id === tc.id));
        expect(added).toHaveLength(1);
        expect(added[0].productId).toBe(active);
        for (const b of before) {
          expect(next.testCases.find((tc) => tc.id === b.id)).toEqual(b);
        }

        // The input state is not mutated.
        expect(state.testCases).toEqual(before);
      }),
      { numRuns: 200 },
    );
  });
});
