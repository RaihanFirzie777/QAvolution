import fc from 'fast-check';
import { summaryReport } from '../selectors';
import type { AppState, Evidence, EvidenceStatus } from '../../types/workspace';

// Sebagian kecil id produk, termasuk produk dari PRODUCT_APPS dan satu produk lain,
// supaya Evidence produk aktif bercampur dengan Evidence produk lain.
const PRODUCT_IDS = ['brimo', 'qita', 'lainnya'];
const STATUSES: EvidenceStatus[] = ['Pass', 'Fail', 'Blocked'];

const evidenceArb: fc.Arbitrary<Omit<Evidence, 'id'>> = fc.record({
  productId: fc.constantFrom(...PRODUCT_IDS),
  testCaseId: fc.constantFrom('tc-1', 'tc-2', 'tc-3'),
  status: fc.constantFrom(...STATUSES),
  note: fc.string({ maxLength: 20 }),
  createdAt: fc
    .integer({ min: Date.UTC(2020, 0, 1), max: Date.UTC(2030, 0, 1) })
    .map((t) => new Date(t).toISOString()),
});

const stateArb: fc.Arbitrary<AppState> = fc
  .array(evidenceArb, { maxLength: 40 })
  .map((items) => ({
    version: 2,
    activeProductId: null,
    requirements: [],
    testCases: [],
    evidence: items.map((e, i) => ({ ...e, id: `ev-${i + 1}` })),
    activities: [],
    projects: [],
    scenarioTestCases: [],
    projectRuns: [],
    lastFolderUrlByProduct: {},
  }));

describe('summaryReport', () => {
  // Feature: phase3-workspace-navigation, Property 14: For any set of Evidence, the sum of the Pass, Fail and Blocked counts equals the total number of Evidence of the Active_Product
  // **Validates: Requirements 8.6**
  it('Property 14: summary report counts sum to the evidence total', () => {
    fc.assert(
      fc.property(stateArb, fc.constantFrom(...PRODUCT_IDS), (state, productId) => {
        const counts = summaryReport(state, productId);
        const total = state.evidence.filter((e) => e.productId === productId).length;

        expect(Object.keys(counts).sort()).toEqual(['Blocked', 'Fail', 'Pass']);
        expect(counts.Pass + counts.Fail + counts.Blocked).toBe(total);
      }),
      { numRuns: 200 },
    );
  });
});
