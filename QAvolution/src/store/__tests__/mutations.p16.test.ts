// Feature: phase3-workspace-navigation, Property 16: For any Activity, archiving and then restoring it returns the Activity to its state before archiving.
// **Validates: Requirements 9.7**

import fc from 'fast-check';
import { archiveActivity, restoreActivity } from '../mutations';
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

// At least one activity, unique ids per state (Req 7.4).
const activitiesArb: fc.Arbitrary<Activity[]> = fc
  .integer({ min: 1, max: 20 })
  .chain((n) =>
    fc.tuple(...Array.from({ length: n }, (_, i) => activityArb(`ACT-${i + 1}`))),
  );

// A state plus the index of an Activity that is not archived yet, i.e. one the
// user can archive from the "Aktif" list. That Activity is forced to active.
const scenarioArb: fc.Arbitrary<{ state: AppState; targetId: string }> = fc
  .record({
    activeProductId: fc.option(fc.constantFrom(...PRODUCT_IDS), { nil: null }),
    activities: activitiesArb,
  })
  .chain(({ activeProductId, activities }) =>
    fc.nat({ max: activities.length - 1 }).map((index) => {
      const forced = activities.map((a, i) => (i === index ? { ...a, archived: false } : a));
      const state: AppState = {
        version: 2,
        activeProductId,
        requirements: [],
        testCases: [],
        evidence: [],
        activities: forced,
        projects: [],
        scenarioTestCases: [],
        projectRuns: [],
        lastFolderUrlByProduct: {},
      };
      return { state, targetId: forced[index].id };
    }),
  );

describe('Property 16: Archive then restore is identity', () => {
  it('archiving then restoring an active Activity returns the state before archiving', () => {
    fc.assert(
      fc.property(scenarioArb, ({ state, targetId }) => {
        const before = JSON.parse(JSON.stringify(state)) as AppState;

        const archived = archiveActivity(state, targetId);
        // The archive step really changed the target.
        expect(archived.activities.find((a) => a.id === targetId)?.archived).toBe(true);

        const restored = restoreActivity(archived, targetId);

        // Round-trip: the whole state, including the target Activity, equals the original.
        expect(restored).toEqual(before);
        expect(restored.activities.find((a) => a.id === targetId)).toEqual(
          before.activities.find((a) => a.id === targetId),
        );
        // The input state was not mutated.
        expect(state).toEqual(before);
      }),
      { numRuns: 200 },
    );
  });
});
