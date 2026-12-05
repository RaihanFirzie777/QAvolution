import fc from 'fast-check';
import {
  archiveActivity,
  createTestCase,
  recordEvidence,
  restoreActivity,
  setActiveProduct,
} from '../mutations';
import {
  analysisSummary,
  evidenceForTestCase,
  globalHistory,
  quickHistory,
  requirementsForProduct,
  requirementsWithoutTestCases,
  sprintSummary,
  summaryReport,
  testCasesForProduct,
  testCasesForRequirement,
} from '../selectors';
import { STATE_VERSION } from '../seed';
import type {
  Activity,
  AppState,
  Evidence,
  EvidenceStatus,
  Requirement,
  TestCase,
} from '../../types/workspace';
import type { Project, ProjectRun, ScenarioTestCase } from '../../types/scenario';
import type { SprintWindow } from '../../utils/sprint';

const PRODUCTS = ['brimo', 'qris'];
const DAY = 24 * 60 * 60 * 1000;
const BASE = Date.UTC(2025, 0, 6);

const timeArb = fc.integer({ min: 0, max: 20 }).map((d) => new Date(BASE + d * DAY).toISOString());
const productArb = fc.constantFrom(...PRODUCTS);
const textArb = fc.array(fc.constantFrom('a', 'b', ' ', 'Z', '1'), { maxLength: 6 }).map((a) => a.join(''));
const nonBlankArb = textArb.map((s) => `x${s}`);

const requirementArb = (i: number): fc.Arbitrary<Requirement> =>
  fc
    .tuple(
      productArb,
      nonBlankArb,
      fc.constantFrom<Requirement['status']>('Draft', 'Aktif', 'Selesai'),
      fc.constantFrom<Requirement['priority']>('Tinggi', 'Sedang', 'Rendah'),
      timeArb,
    )
    .map(([productId, title, status, priority, createdAt]) => ({
      id: `REQ-${i}`,
      productId,
      title,
      description: '',
      status,
      priority,
      createdAt,
    }));

const activityArb = (i: number): fc.Arbitrary<Activity> =>
  fc
    .tuple(
      productArb,
      fc.constantFrom<Activity['type']>('Requirement ditambahkan', 'Test case dibuat', 'Evidence dicatat'),
      timeArb,
      fc.boolean(),
    )
    .map(([productId, type, createdAt, archived]) => ({
      id: `ACT-${i}`,
      productId,
      type,
      description: `d${i}`,
      createdAt,
      archived,
    }));

const phase3Arb: fc.Arbitrary<AppState> = fc
  .tuple(
    fc.integer({ min: 0, max: 4 }),
    fc.integer({ min: 0, max: 4 }),
    fc.integer({ min: 0, max: 5 }),
    fc.integer({ min: 0, max: 5 }),
    fc.option(productArb, { nil: null }),
  )
  .chain(([nReq, nTc, nEv, nAct, active]) =>
    fc
      .tuple(
        fc.tuple(...Array.from({ length: nReq }, (_, i) => requirementArb(i))),
        fc.tuple(...Array.from({ length: nAct }, (_, i) => activityArb(i))),
        fc.array(fc.tuple(productArb, nonBlankArb, timeArb, fc.nat(), fc.array(nonBlankArb, { maxLength: 3 })), {
          minLength: nTc,
          maxLength: nTc,
        }),
        fc.array(
          fc.tuple(
            productArb,
            fc.constantFrom<EvidenceStatus>('Pass', 'Fail', 'Blocked'),
            textArb,
            timeArb,
            fc.nat(),
          ),
          { minLength: nEv, maxLength: nEv },
        ),
      )
      .map(([reqs, acts, tcRaw, evRaw]) => {
        const requirements = reqs as Requirement[];
        const testCases: TestCase[] = tcRaw.map(([productId, title, createdAt, pick, steps], i) => ({
          id: `TC-${i}`,
          productId,
          requirementId: requirements.length > 0 ? requirements[pick % requirements.length].id : 'REQ-none',
          title,
          steps: steps.length > 0 ? steps : ['s'],
          expectedResult: 'ok',
          createdAt,
        }));
        const evidence: Evidence[] = evRaw.map(([productId, status, note, createdAt, pick], i) => ({
          id: `EV-${i}`,
          productId,
          testCaseId: testCases.length > 0 ? testCases[pick % testCases.length].id : 'TC-none',
          status,
          note,
          createdAt,
        }));
        return {
          version: STATE_VERSION,
          activeProductId: active,
          requirements,
          testCases,
          evidence,
          activities: acts as Activity[],
          projects: [],
          scenarioTestCases: [],
          projectRuns: [],
          lastFolderUrlByProduct: {},
        } as AppState;
      }),
  );

// Phase 4 content. Ids deliberately overlap the Phase 3 id style (PRJ-*, TC-*, REQ-*)
// to confirm Phase 3 id allocation does not depend on Phase 4 arrays.
const phase4Arb = fc
  .tuple(fc.integer({ min: 1, max: 3 }), fc.constantFrom('Draft', 'Approved', 'Completed') as fc.Arbitrary<Project['status']>, productArb)
  .map(([n, status, productId]) => {
    const projects: Project[] = Array.from({ length: n }, (_, i) => ({
      id: `PRJ-${i}`,
      title: `P${i}`,
      productId,
      mode: 'manual',
      frdText: null,
      trdText: null,
      confluenceFolderUrl: null,
      status,
      createdAt: new Date(BASE + i * DAY).toISOString(),
    }));
    const scenarioTestCases: ScenarioTestCase[] = projects.map((p, i) => ({
      id: `STC-${i}`,
      projectId: p.id,
      functionName: 'F',
      name: 'N',
      testData: '',
      steps: ['s'],
      expectedResult: 'e',
      order: 1,
    }));
    const projectRuns: ProjectRun[] = projects.map((p, i) => ({
      id: `RUN-${i}`,
      projectId: p.id,
      title: p.title,
      productId: p.productId,
      finishedAt: new Date(BASE + i * DAY).toISOString(),
      confirmedAt: new Date(BASE + i * DAY).toISOString(),
      testerPersonalNumber: '1',
      testerDisplayName: null,
      results: [{ scenarioTestCaseId: `STC-${i}`, result: 'Pass', evidence: [] }],
      pass: 1,
      fail: 0,
      blocked: 0,
      total: 1,
      confluence: { status: 'not_sent' },
    }));
    return { projects, scenarioTestCases, projectRuns, lastFolderUrlByProduct: { [productId]: 'https://x.bri.co.id/a' } };
  });

function fill(state: AppState, p4: Partial<AppState>): AppState {
  return { ...state, ...p4 };
}

const window_: SprintWindow = {
  startDate: new Date(BASE + 3 * DAY),
  endDate: new Date(BASE + 12 * DAY),
  workingDays: [],
};

function phase3Part(s: AppState) {
  return {
    version: s.version,
    activeProductId: s.activeProductId,
    requirements: s.requirements,
    testCases: s.testCases,
    evidence: s.evidence,
    activities: s.activities,
  };
}

function expectPhase4Untouched(filled: AppState, out: AppState) {
  expect(out.projects).toBe(filled.projects);
  expect(out.scenarioTestCases).toBe(filled.scenarioTestCases);
  expect(out.projectRuns).toBe(filled.projectRuns);
  expect(out.lastFolderUrlByProduct).toBe(filled.lastFolderUrlByProduct);
}

describe('Property 18: Preservation of Phase 3 behavior', () => {
  // Feature: phase4-scenario-testing, Property 18: Preservation of Phase 3 behavior
  // **Validates: Requirements 12.4**
  it('Phase 3 selectors return equal results with empty or filled Phase 4 arrays', () => {
    fc.assert(
      fc.property(phase3Arb, phase4Arb, productArb, (empty, p4, productId) => {
        const filled = fill(empty, p4);
        const reqId = empty.requirements.length > 0 ? empty.requirements[0].id : 'REQ-0';
        const tcId = empty.testCases.length > 0 ? empty.testCases[0].id : 'TC-0';

        for (const f of ['aktif', 'arsip'] as const) {
          expect(globalHistory(filled, f)).toEqual(globalHistory(empty, f));
        }
        expect(quickHistory(filled, productId)).toEqual(quickHistory(empty, productId));
        expect(sprintSummary(filled, productId, window_)).toEqual(sprintSummary(empty, productId, window_));
        expect(requirementsForProduct(filled, productId)).toEqual(requirementsForProduct(empty, productId));
        expect(testCasesForProduct(filled, productId)).toEqual(testCasesForProduct(empty, productId));
        expect(testCasesForRequirement(filled, reqId)).toEqual(testCasesForRequirement(empty, reqId));
        expect(evidenceForTestCase(filled, tcId)).toEqual(evidenceForTestCase(empty, tcId));
        expect(requirementsWithoutTestCases(filled, productId)).toEqual(
          requirementsWithoutTestCases(empty, productId),
        );
        expect(analysisSummary(filled, productId)).toEqual(analysisSummary(empty, productId));
        expect(summaryReport(filled, productId)).toEqual(summaryReport(empty, productId));
      }),
      { numRuns: 100 },
    );
  });

  it('Phase 3 mutations give equal results and leave Phase 4 arrays untouched', () => {
    fc.assert(
      fc.property(
        phase3Arb,
        phase4Arb,
        productArb,
        fc.integer({ min: 0, max: 5 }),
        fc.constantFrom<EvidenceStatus | null>('Pass', 'Fail', 'Blocked', null),
        fc.boolean(),
        fc.integer({ min: 0, max: 20 }),
        (empty, p4, productId, counter, status, validRef, day) => {
          const filled = fill(empty, p4);
          const now = new Date(BASE + day * DAY);
          const seed = { counter, now: now.getTime() };

          const reqId =
            validRef && empty.requirements.length > 0
              ? empty.requirements.find((r) => r.productId === productId)?.id ?? 'REQ-x'
              : 'REQ-x';
          const tcInput = { requirementId: reqId, title: 'Judul', steps: ['a', ' b '], expectedResult: 'ok' };
          const a = createTestCase(empty, productId, tcInput, now, seed);
          const b = createTestCase(filled, productId, tcInput, now, seed);
          expect(b.result).toEqual(a.result);
          expect(phase3Part(b.state)).toEqual(phase3Part(a.state));
          expectPhase4Untouched(filled, b.state);

          const tcId = validRef && empty.testCases.length > 0 ? empty.testCases[0].id : 'TC-x';
          const evInput = { status, note: 'catatan' };
          const c = recordEvidence(empty, tcId, evInput, now, seed);
          const d = recordEvidence(filled, tcId, evInput, now, seed);
          expect(d.result).toEqual(c.result);
          expect(phase3Part(d.state)).toEqual(phase3Part(c.state));
          expectPhase4Untouched(filled, d.state);

          const actId = empty.activities.length > 0 ? empty.activities[0].id : 'ACT-x';
          expect(phase3Part(archiveActivity(filled, actId))).toEqual(phase3Part(archiveActivity(empty, actId)));
          expect(phase3Part(restoreActivity(filled, actId))).toEqual(phase3Part(restoreActivity(empty, actId)));
          expectPhase4Untouched(filled, archiveActivity(filled, actId));
          expectPhase4Untouched(filled, restoreActivity(filled, actId));

          const pid = day % 3 === 0 ? null : productId;
          expect(phase3Part(setActiveProduct(filled, pid))).toEqual(phase3Part(setActiveProduct(empty, pid)));
          expectPhase4Untouched(filled, setActiveProduct(filled, pid));
        },
      ),
      { numRuns: 100 },
    );
  });
});
