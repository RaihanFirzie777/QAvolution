import fc from 'fast-check';
import { analysisSummary, requirementsWithoutTestCases } from '../selectors';
import type { AppState, Requirement, TestCase } from '../../types/workspace';

// Feature: phase3-workspace-navigation, Property 10: Uncovered-requirement list is exactly the untested requirements
// For any sets of Requirements and Test_Cases, a Requirement appears in the "without test cases"
// list exactly when no Test_Case references its identifier.
// **Validates: Requirements 6.6**

const PRODUCTS = ['brimo', 'qita'] as const;
// A small id pool so that test cases often reference existing requirements, and sometimes
// reference ids that no requirement has.
const REQ_IDS = Array.from({ length: 12 }, (_, i) => `REQ-${i}`);

const isoArb = fc
  .integer({ min: Date.UTC(2024, 0, 1), max: Date.UTC(2027, 0, 1) })
  .map((t) => new Date(t).toISOString());

const requirementArb: fc.Arbitrary<Requirement> = fc.record({
  id: fc.constantFrom(...REQ_IDS),
  productId: fc.constantFrom(...PRODUCTS),
  title: fc.string(),
  description: fc.string(),
  status: fc.constantFrom('Draft' as const, 'Aktif' as const, 'Selesai' as const),
  priority: fc.constantFrom('Tinggi' as const, 'Sedang' as const, 'Rendah' as const),
  createdAt: isoArb,
});

const testCaseArb: fc.Arbitrary<Omit<TestCase, 'id'>> = fc.record({
  productId: fc.constantFrom(...PRODUCTS),
  requirementId: fc.constantFrom(...REQ_IDS, 'REQ-missing'),
  title: fc.string(),
  steps: fc.array(fc.string(), { minLength: 1, maxLength: 3 }),
  expectedResult: fc.string(),
  createdAt: isoArb,
});

const stateArb: fc.Arbitrary<AppState> = fc
  .record({
    requirements: fc.uniqueArray(requirementArb, { selector: (r) => r.id, maxLength: REQ_IDS.length }),
    testCases: fc.array(testCaseArb, { maxLength: 15 }),
    activeProductId: fc.constantFrom<string | null>(null, ...PRODUCTS),
  })
  .map(({ requirements, testCases, activeProductId }) => ({
    version: 2,
    activeProductId,
    requirements,
    testCases: testCases.map((tc, i) => ({ ...tc, id: `TC-${i}` })),
    evidence: [],
    activities: [],
    projects: [],
    scenarioTestCases: [],
    projectRuns: [],
    lastFolderUrlByProduct: {},
  }));

describe('Property 10: Uncovered-requirement list is exactly the untested requirements', () => {
  it('lists a requirement of the product exactly when no test case references its id', () => {
    fc.assert(
      fc.property(stateArb, fc.constantFrom(...PRODUCTS), (state, productId) => {
        const before = JSON.stringify(state);
        const listed = requirementsWithoutTestCases(state, productId);
        const listedIds = listed.map((r) => r.id);

        // Model: direct filter over the product's requirements.
        const referenced = new Set(state.testCases.map((tc) => tc.requirementId));
        const expected = state.requirements
          .filter((r) => r.productId === productId && !referenced.has(r.id))
          .map((r) => r.id);

        expect(new Set(listedIds).size).toBe(listedIds.length);
        expect([...listedIds].sort()).toEqual([...expected].sort());

        // Every listed entry is the original requirement record of the product.
        for (const r of listed) {
          expect(state.requirements).toContainEqual(r);
          expect(r.productId).toBe(productId);
        }

        // The Analysis_Summary exposes the same list.
        expect(analysisSummary(state, productId).withoutTestCases.map((r) => r.id)).toEqual(listedIds);

        // Selectors do not mutate the state.
        expect(JSON.stringify(state)).toBe(before);
      }),
      { numRuns: 200 },
    );
  });
});
