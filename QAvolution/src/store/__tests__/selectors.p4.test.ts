// Feature: phase3-workspace-navigation, Property 4: For any set of records and any additional record belonging to a different product, every Sprint_Summary count of the Active_Product is unchanged.
// **Validates: Requirements 4.3, 4.4**
import fc from 'fast-check';
import { sprintSummary } from '../selectors';
import { computeSprintWindow, isInSprintWindow, type SprintWindow } from '../../utils/sprint';
import type {
  AppState,
  Evidence,
  EvidenceStatus,
  Requirement,
  SprintCounts,
  TestCase,
} from '../../types/workspace';

const PRODUCTS = ['brimo', 'qita', 'lainnya'] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

// "now" between 2020-01-01 and ~2030 with a random local time of day.
const BASE = new Date(2020, 0, 1);
const nowArb = fc
  .record({
    dayOffset: fc.integer({ min: 0, max: 3650 }),
    hour: fc.integer({ min: 0, max: 23 }),
    minute: fc.integer({ min: 0, max: 59 }),
  })
  .map(
    ({ dayOffset, hour, minute }) =>
      new Date(BASE.getFullYear(), BASE.getMonth(), BASE.getDate() + dayOffset, hour, minute),
  );

// A timestamp relative to the sprint window, resolved once the window is known.
// Covers the exact boundaries, 1 ms outside them, the interior and far outside.
type TimeSpec =
  | { kind: 'start' | 'end' | 'beforeStart' | 'afterEnd' }
  | { kind: 'inside'; fraction: number }
  | { kind: 'outside'; before: boolean; days: number };

const timeSpecArb: fc.Arbitrary<TimeSpec> = fc.oneof(
  fc.constantFrom<TimeSpec>(
    { kind: 'start' },
    { kind: 'end' },
    { kind: 'beforeStart' },
    { kind: 'afterEnd' },
  ),
  fc.double({ min: 0, max: 1, noNaN: true }).map((fraction): TimeSpec => ({ kind: 'inside', fraction })),
  fc
    .record({ before: fc.boolean(), days: fc.integer({ min: 1, max: 30 }) })
    .map(({ before, days }): TimeSpec => ({ kind: 'outside', before, days })),
);

function resolveTime(spec: TimeSpec, w: SprintWindow): string {
  const start = w.startDate.getTime();
  const end = w.endDate.getTime();
  let t: number;
  switch (spec.kind) {
    case 'start':
      t = start;
      break;
    case 'end':
      t = end;
      break;
    case 'beforeStart':
      t = start - 1;
      break;
    case 'afterEnd':
      t = end + 1;
      break;
    case 'inside':
      t = start + Math.floor((end - start) * spec.fraction);
      break;
    case 'outside':
      t = spec.before ? start - spec.days * DAY_MS : end + spec.days * DAY_MS;
      break;
  }
  return new Date(t).toISOString();
}

type RecordSpec = {
  productId: string;
  time: TimeSpec;
  status: EvidenceStatus;
};

const recordSpecArb = (products: readonly string[]): fc.Arbitrary<RecordSpec> =>
  fc.record({
    productId: fc.constantFrom(...products),
    time: timeSpecArb,
    status: fc.constantFrom<EvidenceStatus>('Pass', 'Fail', 'Blocked'),
  });

type Kind = 'requirement' | 'testCase' | 'evidence';

function buildState(
  activeProductId: string,
  specs: { requirements: RecordSpec[]; testCases: RecordSpec[]; evidence: RecordSpec[] },
  w: SprintWindow,
): AppState {
  const requirements: Requirement[] = specs.requirements.map((s, i) => ({
    id: `REQ-${i + 1}`,
    productId: s.productId,
    title: `Requirement ${i + 1}`,
    description: '',
    status: 'Draft',
    priority: 'Sedang',
    createdAt: resolveTime(s.time, w),
  }));
  const testCases: TestCase[] = specs.testCases.map((s, i) => ({
    id: `TC-${i + 1}`,
    productId: s.productId,
    requirementId: `REQ-${i + 1}`,
    title: `Test case ${i + 1}`,
    steps: ['Langkah 1'],
    expectedResult: 'Hasil',
    createdAt: resolveTime(s.time, w),
  }));
  const evidence: Evidence[] = specs.evidence.map((s, i) => ({
    id: `EV-${i + 1}`,
    productId: s.productId,
    testCaseId: `TC-${i + 1}`,
    status: s.status,
    note: '',
    createdAt: resolveTime(s.time, w),
  }));
  return {
    version: 2,
    activeProductId,
    requirements,
    testCases,
    evidence,
    activities: [],
    projects: [],
    scenarioTestCases: [],
    projectRuns: [],
    lastFolderUrlByProduct: {},
  };
}

function addRecord(state: AppState, kind: Kind, spec: RecordSpec, w: SprintWindow): AppState {
  const createdAt = resolveTime(spec.time, w);
  switch (kind) {
    case 'requirement':
      return {
        ...state,
        requirements: [
          ...state.requirements,
          {
            id: 'REQ-EXTRA',
            productId: spec.productId,
            title: 'Tambahan',
            description: '',
            status: 'Aktif',
            priority: 'Tinggi',
            createdAt,
          },
        ],
      };
    case 'testCase':
      return {
        ...state,
        testCases: [
          ...state.testCases,
          {
            id: 'TC-EXTRA',
            productId: spec.productId,
            requirementId: 'REQ-1',
            title: 'Tambahan',
            steps: ['Langkah'],
            expectedResult: 'Hasil',
            createdAt,
          },
        ],
      };
    case 'evidence':
      return {
        ...state,
        evidence: [
          ...state.evidence,
          {
            id: 'EV-EXTRA',
            productId: spec.productId,
            testCaseId: 'TC-1',
            status: spec.status,
            note: '',
            createdAt,
          },
        ],
      };
  }
}

// Direct model of Req 4.3: filter by type, product and window.
function modelCounts(state: AppState, productId: string, w: SprintWindow): SprintCounts {
  const match = (r: { productId: string; createdAt: string }) =>
    r.productId === productId && isInSprintWindow(r.createdAt, w);
  return {
    requirements: state.requirements.filter(match).length,
    testCases: state.testCases.filter(match).length,
    passEvidence: state.evidence.filter((e) => match(e) && e.status === 'Pass').length,
    failEvidence: state.evidence.filter((e) => match(e) && e.status === 'Fail').length,
  };
}

const scenarioArb = fc
  .constantFrom(...PRODUCTS)
  .chain((active) => {
    const others = PRODUCTS.filter((p) => p !== active);
    return fc.record({
      active: fc.constant(active),
      now: nowArb,
      specs: fc.record({
        requirements: fc.array(recordSpecArb(PRODUCTS), { maxLength: 15 }),
        testCases: fc.array(recordSpecArb(PRODUCTS), { maxLength: 15 }),
        evidence: fc.array(recordSpecArb(PRODUCTS), { maxLength: 15 }),
      }),
      extraKind: fc.constantFrom<Kind>('requirement', 'testCase', 'evidence'),
      extra: recordSpecArb(others),
    });
  });

describe('Property 4: Adding another product\'s record leaves active-product sprint counts unchanged', () => {
  it('each sprint count equals a direct filter by type, product and window (Req 4.3)', () => {
    fc.assert(
      fc.property(scenarioArb, ({ active, now, specs }) => {
        const w = computeSprintWindow(now, []);
        const state = buildState(active, specs, w);
        expect(sprintSummary(state, active, w)).toEqual(modelCounts(state, active, w));
      }),
      { numRuns: 200 },
    );
  });

  it('adding a record of a different product keeps every count unchanged (Req 4.4)', () => {
    fc.assert(
      fc.property(scenarioArb, ({ active, now, specs, extraKind, extra }) => {
        const w = computeSprintWindow(now, []);
        const state = buildState(active, specs, w);
        const before = sprintSummary(state, active, w);
        const after = sprintSummary(addRecord(state, extraKind, extra, w), active, w);
        expect(after).toEqual(before);
      }),
      { numRuns: 200 },
    );
  });
});
