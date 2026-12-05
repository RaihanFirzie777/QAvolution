// Feature: phase3-workspace-navigation, Property 18: For any set of Activities, the count in the "Aktif" list plus the count in the "Arsip" list equals the total number of Activities.
// **Validates: Requirements 9.9**

import fc from 'fast-check';
import { globalHistory } from '../selectors';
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

// Unique ids per state, as the store guarantees (Req 7.4).
const activitiesArb: fc.Arbitrary<Activity[]> = fc
  .integer({ min: 0, max: 30 })
  .chain((n) =>
    n === 0
      ? fc.constant([] as Activity[])
      : fc.tuple(...Array.from({ length: n }, (_, i) => activityArb(`ACT-${i + 1}`))),
  );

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

describe('Property 18: Aktif and Arsip partition all activities', () => {
  it('aktif count plus arsip count equals the total, and the two lists partition the activities', () => {
    fc.assert(
      fc.property(stateArb, (state) => {
        const aktif = globalHistory(state, 'aktif');
        const arsip = globalHistory(state, 'arsip');

        expect(aktif.length + arsip.length).toBe(state.activities.length);

        // Partition: disjoint, and together they cover every activity.
        const aktifIds = new Set(aktif.map((a) => a.id));
        const arsipIds = new Set(arsip.map((a) => a.id));
        for (const id of aktifIds) expect(arsipIds.has(id)).toBe(false);
        const union = new Set([...aktifIds, ...arsipIds]);
        expect(union).toEqual(new Set(state.activities.map((a) => a.id)));
      }),
      { numRuns: 200 },
    );
  });
});
