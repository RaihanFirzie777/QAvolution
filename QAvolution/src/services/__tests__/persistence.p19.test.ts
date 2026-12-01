// Feature: phase3-workspace-navigation, Property 19: For any valid store state, serializing to the stored string and then deserializing produces an equivalent state.
// **Validates: Requirements 11.4**

import fc from 'fast-check';
import { deserialize, serialize, STATE_VERSION, validateState } from '../workspaceStorage';
import type {
  Activity,
  ActivityType,
  AppState,
  Evidence,
  EvidenceStatus,
  Priority,
  Requirement,
  RequirementStatus,
  TestCase,
} from '../../types/workspace';

const PRODUCT_IDS = ['brimo', 'qita', 'other'];
const REQUIREMENT_STATUSES: RequirementStatus[] = ['Draft', 'Aktif', 'Selesai'];
const PRIORITIES: Priority[] = ['Tinggi', 'Sedang', 'Rendah'];
const EVIDENCE_STATUSES: EvidenceStatus[] = ['Pass', 'Fail', 'Blocked'];
const ACTIVITY_TYPES: ActivityType[] = [
  'Requirement ditambahkan',
  'Test case dibuat',
  'Evidence dicatat',
];

const MIN_TIME = Date.UTC(2020, 0, 1);
const MAX_TIME = Date.UTC(2030, 11, 31);

const isoArb = fc.integer({ min: MIN_TIME, max: MAX_TIME }).map((t) => new Date(t).toISOString());
const textArb = fc.string({ maxLength: 30 });
const productArb = fc.constantFrom(...PRODUCT_IDS);

const requirementArb: fc.Arbitrary<Requirement> = fc.record({
  id: textArb,
  productId: productArb,
  title: textArb,
  description: textArb,
  status: fc.constantFrom(...REQUIREMENT_STATUSES),
  priority: fc.constantFrom(...PRIORITIES),
  createdAt: isoArb,
});

const testCaseArb: fc.Arbitrary<TestCase> = fc.record({
  id: textArb,
  productId: productArb,
  requirementId: textArb,
  title: textArb,
  steps: fc.array(textArb, { maxLength: 5 }),
  expectedResult: textArb,
  createdAt: isoArb,
});

const evidenceArb: fc.Arbitrary<Evidence> = fc.record({
  id: textArb,
  productId: productArb,
  testCaseId: textArb,
  status: fc.constantFrom(...EVIDENCE_STATUSES),
  note: textArb,
  createdAt: isoArb,
});

const activityArb: fc.Arbitrary<Activity> = fc.record({
  id: textArb,
  productId: productArb,
  type: fc.constantFrom(...ACTIVITY_TYPES),
  description: textArb,
  createdAt: isoArb,
  archived: fc.boolean(),
});

const stateArb: fc.Arbitrary<AppState> = fc.record({
  version: fc.constant(STATE_VERSION),
  activeProductId: fc.option(fc.oneof(productArb, textArb), { nil: null }),
  requirements: fc.array(requirementArb, { maxLength: 10 }),
  testCases: fc.array(testCaseArb, { maxLength: 10 }),
  evidence: fc.array(evidenceArb, { maxLength: 10 }),
  activities: fc.array(activityArb, { maxLength: 10 }),
  projects: fc.constant([]),
  scenarioTestCases: fc.constant([]),
  projectRuns: fc.constant([]),
  lastFolderUrlByProduct: fc.constant({}),
});

describe('Property 19: State serialization round-trips', () => {
  it('deserialize(serialize(state)) equals the original valid state', () => {
    fc.assert(
      fc.property(stateArb, (state) => {
        // Generator only produces states the validator accepts.
        expect(validateState(state)).toBe(true);

        const restored = deserialize(serialize(state));

        expect(restored).not.toBeNull();
        expect(restored).toEqual(state);
      }),
      { numRuns: 200 },
    );
  });
});
