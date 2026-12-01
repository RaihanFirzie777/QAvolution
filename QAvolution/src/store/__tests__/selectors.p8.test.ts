import fc from 'fast-check';
import {
  analysisSummary,
  evidenceForTestCase,
  requirementsForProduct,
  requirementsWithoutTestCases,
  testCasesForProduct,
  testCasesForRequirement,
} from '../selectors';
import type {
  AppState,
  Evidence,
  EvidenceStatus,
  Priority,
  Requirement,
  RequirementStatus,
  TestCase,
} from '../../types/workspace';

// Feature: phase3-workspace-navigation, Property 8: Workspace data belongs to the active product
// For any set of records and any Active_Product, every Requirement, Test_Case and Evidence
// returned by the workspace selectors belongs to the Active_Product.
// **Validates: Requirements 5.7**

const PRODUCTS = ['brimo', 'qita', 'other'] as const;
const REQ_STATUSES: RequirementStatus[] = ['Draft', 'Aktif', 'Selesai'];
const PRIORITIES: Priority[] = ['Tinggi', 'Sedang', 'Rendah'];
const EV_STATUSES: EvidenceStatus[] = ['Pass', 'Fail', 'Blocked'];

const productArb = fc.constantFrom(...PRODUCTS);
const isoArb = fc
  .integer({ min: Date.UTC(2024, 0, 1), max: Date.UTC(2027, 11, 31) })
  .map((t) => new Date(t).toISOString());

// A referentially consistent state, as the mutations and seed produce it: every Test_Case
// carries the productId of its Requirement and every Evidence the productId of its Test_Case.
const stateArb: fc.Arbitrary<AppState> = fc
  .record({
    reqs: fc.array(
      fc.record({
        productId: productArb,
        status: fc.constantFrom(...REQ_STATUSES),
        priority: fc.constantFrom(...PRIORITIES),
        createdAt: isoArb,
      }),
      { maxLength: 15 },
    ),
    tcs: fc.array(fc.record({ reqIndex: fc.nat(), createdAt: isoArb }), { maxLength: 20 }),
    evs: fc.array(
      fc.record({ tcIndex: fc.nat(), status: fc.constantFrom(...EV_STATUSES), createdAt: isoArb }),
      { maxLength: 25 },
    ),
    activeProductId: fc.option(productArb, { nil: null }),
  })
  .map(({ reqs, tcs, evs, activeProductId }) => {
    const requirements: Requirement[] = reqs.map((r, i) => ({
      id: `REQ-${i}`,
      productId: r.productId,
      title: `Req ${i}`,
      description: '',
      status: r.status,
      priority: r.priority,
      createdAt: r.createdAt,
    }));
    const testCases: TestCase[] =
      requirements.length === 0
        ? []
        : tcs.map((t, i) => {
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
    const evidence: Evidence[] =
      testCases.length === 0
        ? []
        : evs.map((e, i) => {
            const tc = testCases[e.tcIndex % testCases.length];
            return {
              id: `EV-${i}`,
              productId: tc.productId,
              testCaseId: tc.id,
              status: e.status,
              note: '',
              createdAt: e.createdAt,
            };
          });
    return {
      version: 2,
      activeProductId,
      requirements,
      testCases,
      evidence,
      activities: [],
      projects: [],
      scenarioTestCases: [],
      projectRuns: [],
      lastFolderUrlByProduct: {},
    };
  });

describe('Property 8: Workspace data belongs to the active product', () => {
  it('every Requirement, Test_Case and Evidence from the workspace selectors belongs to the Active_Product', () => {
    fc.assert(
      fc.property(stateArb, productArb, (state, active) => {
        const reqs = requirementsForProduct(state, active);
        const tcs = testCasesForProduct(state, active);
        const uncovered = requirementsWithoutTestCases(state, active);
        const summaryUncovered = analysisSummary(state, active).withoutTestCases;

        for (const r of [...reqs, ...uncovered, ...summaryUncovered]) {
          expect(r.productId).toBe(active);
        }
        for (const tc of tcs) expect(tc.productId).toBe(active);

        // Drill-down as the modules do it: linked Test_Cases of each displayed Requirement
        // and Evidence of each displayed Test_Case.
        for (const r of reqs) {
          for (const tc of testCasesForRequirement(state, r.id)) {
            expect(tc.productId).toBe(active);
          }
        }
        for (const tc of tcs) {
          for (const e of evidenceForTestCase(state, tc.id)) {
            expect(e.productId).toBe(active);
          }
        }

        // Nothing of the Active_Product is dropped.
        expect(reqs).toHaveLength(state.requirements.filter((r) => r.productId === active).length);
        expect(tcs).toHaveLength(state.testCases.filter((t) => t.productId === active).length);
      }),
      { numRuns: 200 },
    );
  });
});
