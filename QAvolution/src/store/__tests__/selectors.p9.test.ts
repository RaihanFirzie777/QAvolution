import fc from 'fast-check';
import { analysisSummary } from '../selectors';
import type { AppState, Priority, Requirement, RequirementStatus, TestCase } from '../../types/workspace';

// Feature: phase3-workspace-navigation, Property 9: Analysis counts sum to the requirement total
// For any set of Requirements, the sum of the per-status counts equals the total number of
// Requirements of the Active_Product, and the sum of the per-priority counts equals the same total.
// **Validates: Requirements 6.5**

const PRODUCTS = ['brimo', 'qita', 'other'] as const;
const STATUSES: RequirementStatus[] = ['Draft', 'Aktif', 'Selesai'];
const PRIORITIES: Priority[] = ['Tinggi', 'Sedang', 'Rendah'];

const MIN_TIME = Date.UTC(2020, 0, 1);
const MAX_TIME = Date.UTC(2030, 11, 31);

const requirementArb = fc.record({
  productId: fc.constantFrom(...PRODUCTS),
  title: fc.string({ maxLength: 20 }),
  description: fc.string({ maxLength: 20 }),
  status: fc.constantFrom(...STATUSES),
  priority: fc.constantFrom(...PRIORITIES),
  time: fc.integer({ min: MIN_TIME, max: MAX_TIME }),
});
type GeneratedRequirement = {
  productId: string;
  title: string;
  description: string;
  status: RequirementStatus;
  priority: Priority;
  time: number;
};

// Some Test_Cases referencing arbitrary requirement indexes, so the uncovered list varies
// while the counts must not depend on test-case coverage.
const testCaseRefsArb = fc.array(
  fc.record({ reqIndex: fc.nat({ max: 39 }), productId: fc.constantFrom(...PRODUCTS) }),
  { maxLength: 20 },
);

function buildState(
  reqs: GeneratedRequirement[],
  tcRefs: { reqIndex: number; productId: string }[],
  activeProductId: string,
): AppState {
  const requirements: Requirement[] = reqs.map((r, i) => ({
    id: `REQ-${i}`,
    productId: r.productId,
    title: r.title,
    description: r.description,
    status: r.status,
    priority: r.priority,
    createdAt: new Date(r.time).toISOString(),
  }));
  const testCases: TestCase[] = tcRefs.map((t, i) => ({
    id: `TC-${i}`,
    productId: t.productId,
    requirementId: `REQ-${t.reqIndex}`,
    title: `TC ${i}`,
    steps: ['langkah'],
    expectedResult: 'hasil',
    createdAt: new Date(MIN_TIME).toISOString(),
  }));
  return {
    version: 2,
    activeProductId,
    requirements,
    testCases,
    evidence: [],
    activities: [],
    projects: [],
    scenarioTestCases: [],
    projectRuns: [],
    lastFolderUrlByProduct: {},
  };
}

const sum = (rec: Record<string, number>) => Object.values(rec).reduce((a, b) => a + b, 0);

describe('Property 9: Analysis counts sum to the requirement total', () => {
  it('per-status and per-priority counts each sum to the active product requirement total', () => {
    fc.assert(
      fc.property(
        fc.array(requirementArb, { maxLength: 40 }),
        testCaseRefsArb,
        fc.constantFrom(...PRODUCTS),
        (reqs, tcRefs, activeProductId) => {
          const state = buildState(reqs, tcRefs, activeProductId);
          const total = state.requirements.filter((r) => r.productId === activeProductId).length;

          const summary = analysisSummary(state, activeProductId);

          expect(Object.keys(summary.byStatus).sort()).toEqual([...STATUSES].sort());
          expect(Object.keys(summary.byPriority).sort()).toEqual([...PRIORITIES].sort());
          expect(sum(summary.byStatus)).toBe(total);
          expect(sum(summary.byPriority)).toBe(total);
        },
      ),
      { numRuns: 200 },
    );
  });
});
