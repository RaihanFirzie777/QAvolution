// Feature: phase7-workspace-defect-navigation, Property 4: STATE_VERSION tetap 2 dan hasil hapus lolos round trip
// **Validates: Requirements 12.3, 16.2**

import fc from 'fast-check';
import { deleteScenarioProject } from '../deletion';
import { deserialize, serialize, validateState } from '../../services/workspaceStorage';
import type { ConfluenceState } from '../../types/confluence';
import type {
  EvidenceItem,
  Project,
  ProjectRun,
  RunResult,
  ScenarioTestCase,
} from '../../types/scenario';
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

const DOC_DIR = 'file:///data/user/0/qavolution';
const PRODUCT_IDS = ['brimo', 'qita', 'other'];
const PROJECT_POOL = ['PRJ-1', 'PRJ-2', 'PRJ-3', 'PRJ-4', 'PRJ-5'];
const UNKNOWN_PROJECT_ID = 'PRJ-404';

const REQUIREMENT_STATUSES: RequirementStatus[] = ['Draft', 'Aktif', 'Selesai'];
const PRIORITIES: Priority[] = ['Tinggi', 'Sedang', 'Rendah'];
const EVIDENCE_STATUSES: EvidenceStatus[] = ['Pass', 'Fail', 'Blocked'];
const ACTIVITY_TYPES: ActivityType[] = ['Requirement ditambahkan', 'Test case dibuat', 'Evidence dicatat'];

const MIN_TIME = Date.UTC(2020, 0, 1);
const MAX_TIME = Date.UTC(2030, 11, 31);

const isoArb = fc.integer({ min: MIN_TIME, max: MAX_TIME }).map((t) => new Date(t).toISOString());
const textArb = fc.string({ maxLength: 30 });
// Prefixed so the value is never blank, as the validator requires for these fields.
const nonBlankArb = fc.string({ maxLength: 30 }).map((s) => `x${s}`);
const productArb = fc.constantFrom(...PRODUCT_IDS);

// ---- Phase 3 parts (same shapes as the persistence round-trip generator) ----

const requirementArb: fc.Arbitrary<Requirement> = fc.record({
  id: textArb,
  productId: productArb,
  title: textArb,
  description: textArb,
  status: fc.constantFrom(...REQUIREMENT_STATUSES),
  priority: fc.constantFrom(...PRIORITIES),
  createdAt: isoArb,
});

const phase3TestCaseArb: fc.Arbitrary<TestCase> = fc.record({
  id: textArb,
  productId: productArb,
  requirementId: textArb,
  title: textArb,
  steps: fc.array(textArb, { maxLength: 5 }),
  expectedResult: textArb,
  createdAt: isoArb,
});

const phase3EvidenceArb: fc.Arbitrary<Evidence> = fc.record({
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

// ---- Phase 4 parts ----

const projectArb = (id: string): fc.Arbitrary<Project> => {
  const coreArb = fc.oneof(
    fc.record({
      mode: fc.constant('manual' as const),
      frdText: fc.constant(null),
      trdText: fc.constant(null),
    }),
    fc.record({
      mode: fc.constant('ai' as const),
      frdText: nonBlankArb,
      trdText: fc.option(textArb, { nil: null }),
    }),
  );
  const restArb = fc.record({
    title: textArb,
    productId: productArb,
    confluenceFolderUrl: fc.option(textArb, { nil: null }),
    status: fc.constantFrom('Draft' as const, 'Approved' as const, 'Completed' as const),
    createdAt: isoArb,
  });
  return fc.tuple(coreArb, restArb).map(([core, rest]) => ({ id, ...rest, ...core }) as Project);
};

const scenarioTestCaseArb = (projectIds: string[]): fc.Arbitrary<ScenarioTestCase> =>
  fc
    .record({
      id: textArb,
      projectId: fc.constantFrom(...projectIds),
      jiraKey: fc.option(fc.constantFrom('ABC-1', 'QA_X-22'), { nil: undefined }),
      functionName: nonBlankArb,
      name: textArb,
      testData: textArb,
      steps: fc.array(nonBlankArb, { minLength: 1, maxLength: 4 }),
      expectedResult: textArb,
      order: fc.integer({ min: 1, max: 20 }),
    })
    // jiraKey is omitted, never undefined, when blank (see ScenarioTestCase).
    .map(({ jiraKey, ...rest }) => (jiraKey === undefined ? rest : { ...rest, jiraKey }) as ScenarioTestCase);

const evidenceItemArb: fc.Arbitrary<EvidenceItem> = fc.record({
  id: textArb,
  testCaseId: textArb,
  type: fc.constantFrom('image' as const, 'video' as const),
  // Mix of uris inside and outside `<DOC_DIR>/evidence/`, so deletion sees both.
  uri: fc.oneof(
    fc.integer({ min: 0, max: 50 }).map((n) => `${DOC_DIR}/evidence/ev-${n}.jpg`),
    fc.constant('file:///elsewhere/ev.jpg'),
  ),
  device: nonBlankArb,
  capturedAt: isoArb,
});

const runResultArb = fc.record({
  scenarioTestCaseId: textArb,
  result: fc.constantFrom<RunResult | null>('Pass', 'Fail', 'Blocked', null),
  evidence: fc.array(evidenceItemArb, { maxLength: 3 }),
});

const projectRunArb = (projectIds: string[]): fc.Arbitrary<ProjectRun> =>
  fc
    .record({
      id: textArb,
      projectId: fc.constantFrom(...projectIds),
      title: textArb,
      productId: productArb,
      finishedAt: isoArb,
      confirmedAt: isoArb,
      testerPersonalNumber: textArb,
      testerDisplayName: fc.option(textArb, { nil: null }),
      results: fc.array(runResultArb, { maxLength: 4 }),
      pass: fc.integer({ min: 0, max: 10 }),
      fail: fc.integer({ min: 0, max: 10 }),
      blocked: fc.integer({ min: 0, max: 10 }),
      total: fc.integer({ min: 0, max: 30 }),
      confluence: fc.record({
        status: fc.constantFrom<ConfluenceState['status']>('not_sent', 'sent', 'partial', 'failed'),
      }),
    })
    .map((run) => run as ProjectRun);

// Valid version-2 states. Projects are drawn from a fixed pool, and every
// scenario test case and run points at one of the generated projects.
const stateArb: fc.Arbitrary<AppState> = fc.subarray(PROJECT_POOL).chain((ids) =>
  fc.record({
    version: fc.constant(2),
    activeProductId: fc.option(fc.oneof(productArb, textArb), { nil: null }),
    requirements: fc.array(requirementArb, { maxLength: 5 }),
    testCases: fc.array(phase3TestCaseArb, { maxLength: 5 }),
    evidence: fc.array(phase3EvidenceArb, { maxLength: 5 }),
    activities: fc.array(activityArb, { maxLength: 5 }),
    projects: ids.length === 0 ? fc.constant([] as Project[]) : fc.tuple(...ids.map(projectArb)).map((p) => p as Project[]),
    scenarioTestCases:
      ids.length === 0 ? fc.constant([] as ScenarioTestCase[]) : fc.array(scenarioTestCaseArb(ids), { maxLength: 8 }),
    projectRuns: ids.length === 0 ? fc.constant([] as ProjectRun[]) : fc.array(projectRunArb(ids), { maxLength: 6 }),
    lastFolderUrlByProduct: fc.dictionary(productArb, textArb, { maxKeys: 3 }),
  }),
) as fc.Arbitrary<AppState>;

// Random sequence of delete operations. Unknown ids exercise the no-op path.
const opsArb = fc.array(fc.constantFrom(...PROJECT_POOL, UNKNOWN_PROJECT_ID), { maxLength: 10 });

describe('Property 4: STATE_VERSION tetap 2 dan hasil hapus lolos round trip', () => {
  it('after any sequence of deleteScenarioProject calls, version is 2, validateState holds, and the JSON round trip returns the same state', () => {
    fc.assert(
      fc.property(stateArb, opsArb, (initial, ops) => {
        // Generator precondition: the starting state is a valid version-2 state.
        expect(validateState(initial)).toBe(true);

        let result: AppState = initial;
        for (const projectId of ops) {
          result = deleteScenarioProject(result, projectId, DOC_DIR).state;
        }

        expect(result.version).toBe(2);
        expect(validateState(result)).toBe(true);

        const restored = deserialize(serialize(result));
        expect(restored).not.toBeNull();
        expect(restored).toEqual(result);
      }),
      { numRuns: 100 },
    );
  });
});
