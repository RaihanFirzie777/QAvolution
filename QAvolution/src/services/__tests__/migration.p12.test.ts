// Feature: phase4-scenario-testing, Property 12: Migration keeps Phase 3 data
// **Validates: Requirements 11.3, 11.9**
import fc from 'fast-check';

import { STATE_VERSION } from '../../store/seed';
import type {
  Activity,
  Evidence,
  Requirement,
  TestCase,
} from '../../types/workspace';
import {
  deserialize,
  migrateState,
  serialize,
  validateState,
} from '../workspaceStorage';

const str = fc.string({ maxLength: 20 });

const requirementArb: fc.Arbitrary<Requirement> = fc.record({
  id: str,
  productId: str,
  title: str,
  description: str,
  status: fc.constantFrom('Draft', 'Aktif', 'Selesai') as fc.Arbitrary<Requirement['status']>,
  priority: fc.constantFrom('Tinggi', 'Sedang', 'Rendah') as fc.Arbitrary<Requirement['priority']>,
  createdAt: str,
});

const testCaseArb: fc.Arbitrary<TestCase> = fc.record({
  id: str,
  productId: str,
  requirementId: str,
  title: str,
  steps: fc.array(str, { maxLength: 4 }),
  expectedResult: str,
  createdAt: str,
});

const evidenceArb: fc.Arbitrary<Evidence> = fc.record({
  id: str,
  productId: str,
  testCaseId: str,
  status: fc.constantFrom('Pass', 'Fail', 'Blocked') as fc.Arbitrary<Evidence['status']>,
  note: str,
  createdAt: str,
});

const activityArb: fc.Arbitrary<Activity> = fc.record({
  id: str,
  productId: str,
  type: fc.constantFrom(
    'Requirement ditambahkan',
    'Test case dibuat',
    'Evidence dicatat',
  ) as fc.Arbitrary<Activity['type']>,
  description: str,
  createdAt: str,
  archived: fc.boolean(),
});

const v1StateArb = fc.record({
  version: fc.constant(1),
  activeProductId: fc.option(str, { nil: null }),
  requirements: fc.array(requirementArb, { maxLength: 5 }),
  testCases: fc.array(testCaseArb, { maxLength: 5 }),
  evidence: fc.array(evidenceArb, { maxLength: 5 }),
  activities: fc.array(activityArb, { maxLength: 5 }),
});

describe('Property 12: Migration keeps Phase 3 data', () => {
  it('migrates any valid v1 state without losing Phase 3 data', () => {
    fc.assert(
      fc.property(v1StateArb, (v1) => {
        const migrated = migrateState(v1);
        expect(migrated).not.toBeNull();
        if (migrated === null) return;

        expect(migrated.version).toBe(STATE_VERSION);
        expect(migrated.activeProductId).toEqual(v1.activeProductId);
        expect(migrated.requirements).toEqual(v1.requirements);
        expect(migrated.testCases).toEqual(v1.testCases);
        expect(migrated.evidence).toEqual(v1.evidence);
        expect(migrated.activities).toEqual(v1.activities);
        expect(migrated.projects).toEqual([]);
        expect(migrated.scenarioTestCases).toEqual([]);
        expect(migrated.projectRuns).toEqual([]);
        expect(migrated.lastFolderUrlByProduct).toEqual({});

        expect(validateState(migrated)).toBe(true);
        expect(migrateState(migrated)).toBeNull();
        expect(deserialize(serialize(migrated))).toEqual(migrated);
      }),
      { numRuns: 100 },
    );
  });

  it('deserialize migrates a serialized v1 state to a valid current state', () => {
    fc.assert(
      fc.property(v1StateArb, (v1) => {
        const result = deserialize(JSON.stringify(v1));
        expect(result).not.toBeNull();
        expect(validateState(result)).toBe(true);
        expect(result?.version).toBe(STATE_VERSION);
        expect(result?.requirements).toEqual(v1.requirements);
      }),
      { numRuns: 100 },
    );
  });
});
