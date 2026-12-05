import fc from 'fast-check';
import { globalHistory, quickHistory } from '../selectors';
import type { Activity, ActivityType, AppState } from '../../types/workspace';

const PRODUCT_IDS = ['brimo', 'qita', 'other'];
const ACTIVITY_TYPES: ActivityType[] = [
  'Requirement ditambahkan',
  'Test case dibuat',
  'Evidence dicatat',
];

// Timestamps in a narrow range so equal timestamps (tie-break by id) occur often.
const BASE_MS = Date.UTC(2025, 0, 1);
const createdAtArb = fc
  .integer({ min: 0, max: 20 })
  .map((offsetMinutes) => new Date(BASE_MS + offsetMinutes * 60_000).toISOString());

const activityFieldsArb = fc.record({
  productId: fc.constantFrom(...PRODUCT_IDS),
  type: fc.constantFrom(...ACTIVITY_TYPES),
  description: fc.string({ maxLength: 20 }),
  createdAt: createdAtArb,
  archived: fc.boolean(),
});

// Activities with unique ids, in arbitrary (unsorted) order.
const activitiesArb: fc.Arbitrary<Activity[]> = fc
  .array(activityFieldsArb, { maxLength: 30 })
  .chain((fields) =>
    fc
      .shuffledSubarray(
        fields.map((_, i) => i),
        { minLength: fields.length, maxLength: fields.length },
      )
      .map((order) =>
        order.map((i) => ({ id: `ACT-${String(i).padStart(3, '0')}`, ...fields[i] })),
      ),
  );

function stateWith(activities: Activity[]): AppState {
  return {
    version: 2,
    activeProductId: null,
    requirements: [],
    testCases: [],
    evidence: [],
    activities,
    projects: [],
    scenarioTestCases: [],
    projectRuns: [],
    lastFolderUrlByProduct: {},
  };
}

// Independent model: non-archived activities of the product, newest first, id descending on ties.
function expectedQuickHistory(activities: Activity[], productId: string): Activity[] {
  return activities
    .filter((a) => !a.archived && a.productId === productId)
    .sort((a, b) => {
      const ta = Date.parse(a.createdAt);
      const tb = Date.parse(b.createdAt);
      if (ta !== tb) return tb - ta;
      return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
    })
    .slice(0, 5);
}

describe('quickHistory', () => {
  // Feature: phase3-workspace-navigation, Property 1: For any set of Activities and any Active_Product, the Quick_History list equals the first 5 entries of the "Aktif" global history restricted to that product
  // **Validates: Requirements 3.1, 3.3**
  it('Property 1: quick history matches global history for the active product', () => {
    fc.assert(
      fc.property(activitiesArb, fc.constantFrom(...PRODUCT_IDS), (activities, productId) => {
        const state = stateWith(activities);
        const snapshot = JSON.stringify(state);

        const quick = quickHistory(state, productId);
        const fromGlobal = globalHistory(state, 'aktif')
          .filter((a) => a.productId === productId)
          .slice(0, 5);

        // Req 3.3: equals the first 5 "Aktif" global history entries of the product.
        expect(quick).toEqual(fromGlobal);

        // Req 3.1: at most 5 non-archived Activities of the product, newest first.
        expect(quick).toEqual(expectedQuickHistory(activities, productId));
        expect(quick.length).toBeLessThanOrEqual(5);
        for (const a of quick) {
          expect(a.archived).toBe(false);
          expect(a.productId).toBe(productId);
        }

        // Selectors never mutate their input.
        expect(JSON.stringify(state)).toBe(snapshot);
      }),
      { numRuns: 200 },
    );
  });
});
