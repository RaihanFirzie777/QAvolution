// Feature: phase3-workspace-navigation, Property 17: For any Activity, archiving an already-archived Activity produces the same state as archiving it once.
// **Validates: Requirements 9.8**

import fc from 'fast-check';
import { archiveActivity } from '../mutations';
import type { Activity, ActivityType, AppState } from '../../types/workspace';

const PRODUCT_IDS = ['brimo', 'qita', 'other'];
const ACTIVITY_TYPES: ActivityType[] = [
  'Requirement ditambahkan',
  'Test case dibuat',
  'Evidence dicatat',
];

const MIN_TIME = Date.UTC(2020, 0, 1);
const MAX_TIME = Date.UTC(2030, 11, 31);

const activityArb = (id: string): fc.Arbitrary<Activity> =>
  fc.record({
    id: fc.constant(id),
    productId: fc.constantFrom(...PRODUCT_IDS),
    type: fc.constantFrom(...ACTIVITY_TYPES),
    description: fc.string({ maxLength: 20 }),
    createdAt: fc
      .integer({ min: MIN_TIME, max: MAX_TIME })
      .map((t) => new Date(t).toISOString()),
    archived: fc.boolean(),
  });

// At least one Activity, with unique ids per state as the store guarantees (Req 7.4).
const activitiesArb: fc.Arbitrary<Activity[]> = fc
  .integer({ min: 1, max: 20 })
  .chain((n) => fc.tuple(...Array.from({ length: n }, (_, i) => activityArb(`ACT-${i + 1}`))));

const stateArb: fc.Arbitrary<AppState> = fc.record({
  version: fc.constant(2),
  activeProductId: fc.option(fc.constantFrom(...PRODUCT_IDS), { nil: null }),
  requirements: fc.constant([]),
  testCases: fc.constant([]),
  evidence: fc.constant([]),
  activities: activitiesArb,
  projects: fc.constant([]),
  scenarioTestCases: fc.constant([]),
  projectRuns: fc.constant([]),
  lastFolderUrlByProduct: fc.constant({}),
});

// A state plus the id of one of its Activities.
const stateAndIdArb = stateArb.chain((state) =>
  fc.tuple(fc.constant(state), fc.constantFrom(...state.activities.map((a) => a.id))),
);

describe('Property 17: Archiving is idempotent', () => {
  it('archiving an already-archived Activity yields the same state as archiving it once', () => {
    fc.assert(
      fc.property(stateAndIdArb, ([state, id]) => {
        const before = JSON.parse(JSON.stringify(state)) as AppState;

        const once = archiveActivity(state, id);
        const twice = archiveActivity(once, id);

        expect(twice).toEqual(once);
        expect(once.activities.find((a) => a.id === id)?.archived).toBe(true);

        // Inputs are not mutated.
        expect(state).toEqual(before);
      }),
      { numRuns: 200 },
    );
  });
});
