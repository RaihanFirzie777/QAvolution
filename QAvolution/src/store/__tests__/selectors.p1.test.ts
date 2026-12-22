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
    .slice(0, 10);
}

describe('quickHistory', () => {
  // Feature: phase3-workspace-navigation, Property 1: For any set of Activities and any Active_Product, the Quick_History list equals the first 10 entries of the "Aktif" global history restricted to that product
  // **Validates: Requirements 3.3, 112.1, 112.4**
  it('Property 1: quick history matches global history for the active product', () => {
    fc.assert(
      fc.property(activitiesArb, fc.constantFrom(...PRODUCT_IDS), (activities, productId) => {
        const state = stateWith(activities);
        const snapshot = JSON.stringify(state);

        const quick = quickHistory(state, productId);
        const fromGlobal = globalHistory(state, 'aktif')
          .filter((a) => a.productId === productId)
          .slice(0, 10);

        // Req 3.3: equals the first 10 "Aktif" global history entries of the product.
        expect(quick).toEqual(fromGlobal);

        // Requirement 112.1: at most 10 non-archived Activities of the product, newest first.
        expect(quick).toEqual(expectedQuickHistory(activities, productId));
        expect(quick.length).toBeLessThanOrEqual(10);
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

  // Requirement 112.1, 112.4
  const makeActs = (n: number, extra: Partial<Activity> = {}): Activity[] =>
    Array.from({ length: n }, (_, i) => ({
      id: `ACT-${String(i).padStart(3, '0')}`,
      productId: 'brimo',
      type: 'Test case dibuat' as ActivityType,
      description: `d${i}`,
      createdAt: new Date(BASE_MS + i * 60_000).toISOString(),
      archived: false,
      ...extra,
    }));

  it('returns exactly the 10 newest entries, in order, for 12 activities of one product', () => {
    const quick = quickHistory(stateWith(makeActs(12)), 'brimo');
    expect(quick.map((a) => a.id)).toEqual(
      ['011', '010', '009', '008', '007', '006', '005', '004', '003', '002'].map((n) => `ACT-${n}`),
    );
  });

  it('returns all 7 entries when there are 7 activities', () => {
    expect(quickHistory(stateWith(makeActs(7)), 'brimo')).toHaveLength(7);
  });

  it('still filters by product and excludes archived entries', () => {
    const acts = [
      ...makeActs(12),
      ...makeActs(3, { productId: 'qita' }).map((a) => ({ ...a, id: `Q-${a.id}` })),
      ...makeActs(2, { archived: true }).map((a) => ({ ...a, id: `A-${a.id}`, createdAt: new Date(BASE_MS + 99 * 60_000).toISOString() })),
    ];
    const quick = quickHistory(stateWith(acts), 'brimo');
    expect(quick).toHaveLength(10);
    expect(quick.every((a) => a.productId === 'brimo' && !a.archived)).toBe(true);
  });
});
