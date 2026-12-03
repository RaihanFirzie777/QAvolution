// Phase 9 task 10.2: tes sprintScenarioSummary (Req 7.15-7.19, A9, D17, Property 12-14).
import fc from 'fast-check';
import { sprintScenarioSummary } from '../sprintScenarioSummary';
import { createSeedData } from '../seed';
import { windowFromRange } from '../../utils/sprint';
import type { AppState } from '../../types/workspace';
import type {
  Project,
  ProjectRun,
  RunResult,
  RunTestCaseResult,
  ScenarioTestCase,
} from '../../types/scenario';

const NOW = new Date('2025-03-10T08:00:00.000Z');
const WINDOW = windowFromRange(new Date(2025, 2, 3), new Date(2025, 2, 7));
const START = WINDOW.startDate.getTime();
const END = WINDOW.endDate.getTime();
const MID = START + Math.floor((END - START) / 2);
const iso = (t: number) => new Date(t).toISOString();

type Res = RunResult | null;

function makeProject(
  id: string,
  productId: string,
  createdAt: string,
  status: Project['status'] = 'Draft',
): Project {
  return {
    id,
    title: `Project ${id}`,
    productId,
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: null,
    status,
    createdAt,
  };
}

function makeCase(projectId: string, order: number): ScenarioTestCase {
  return {
    id: `${projectId}-tc${order}`,
    projectId,
    functionName: 'Fungsi',
    name: `Case ${order}`,
    testData: '',
    steps: ['Langkah'],
    expectedResult: 'Berhasil',
    order,
  };
}

function makeRun(id: string, productId: string, finishedAt: string, results: Res[]): ProjectRun {
  const items: RunTestCaseResult[] = results.map((r, i) => ({
    scenarioTestCaseId: `${id}-tc${i}`,
    result: r,
    evidence: [],
  }));
  return {
    id,
    projectId: `proj-${id}`,
    title: `Run ${id}`,
    productId,
    finishedAt,
    confirmedAt: finishedAt,
    testerPersonalNumber: '00012345',
    testerDisplayName: null,
    results: items,
    pass: results.filter((r) => r === 'Pass').length,
    fail: results.filter((r) => r === 'Fail').length,
    blocked: results.filter((r) => r === 'Blocked').length,
    total: results.length,
    confluence: { status: 'not_sent' },
  };
}

function stateWith(
  projects: Project[] = [],
  cases: ScenarioTestCase[] = [],
  runs: ProjectRun[] = [],
): AppState {
  return { ...createSeedData(NOW), projects, scenarioTestCases: cases, projectRuns: runs };
}

const resArb = fc.constantFrom<Res>('Pass', 'Fail', 'Blocked', null);
const productArb = fc.constantFrom('brimo', 'qris', 'brinets');
const timeArb = fc.integer({ min: START - 3 * 86_400_000, max: END + 3 * 86_400_000 });
const projSpecArb = fc.record({
  productId: productArb,
  time: timeArb,
  tc: fc.integer({ min: 0, max: 4 }),
});
const runSpecArb = fc.record({
  productId: productArb,
  time: timeArb,
  results: fc.array(resArb, { maxLength: 8 }),
});
const projSpecsArb = fc.array(projSpecArb, { maxLength: 10 });
const runSpecsArb = fc.array(runSpecArb, { maxLength: 8 });

type ProjSpec = { productId: string; time: number; tc: number };
type RunSpec = { productId: string; time: number; results: Res[] };

function build(projSpecs: ProjSpec[], runSpecs: RunSpec[]): AppState {
  const projects = projSpecs.map((s, i) => makeProject(`p${i}`, s.productId, iso(s.time)));
  const cases = projSpecs.flatMap((s, i) =>
    Array.from({ length: s.tc }, (_, k) => makeCase(`p${i}`, k + 1)),
  );
  const runs = runSpecs.map((s, i) => makeRun(`r${i}`, s.productId, iso(s.time), s.results));
  return stateWith(projects, cases, runs);
}

const inWin = (t: number) => t >= START && t <= END;

describe('sprintScenarioSummary: contoh', () => {
  it('returns all zeros for an empty state', () => {
    expect(sprintScenarioSummary(stateWith(), 'brimo', WINDOW)).toEqual({
      projects: 0,
      testCases: 0,
      pass: 0,
      fail: 0,
    });
  });

  it('counts a project inside the window with its test cases, including Draft', () => {
    const state = stateWith(
      [makeProject('a', 'brimo', iso(MID), 'Draft')],
      [makeCase('a', 1), makeCase('a', 2)],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({ projects: 1, testCases: 2 });
  });

  it('does not count a project outside the window or its test cases', () => {
    const state = stateWith(
      [makeProject('a', 'brimo', iso(START - 1)), makeProject('b', 'brimo', iso(END + 1))],
      [makeCase('a', 1), makeCase('b', 1)],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({ projects: 0, testCases: 0 });
  });

  it('counts projects exactly at start and end of the window', () => {
    const state = stateWith(
      [makeProject('a', 'brimo', iso(START)), makeProject('b', 'brimo', iso(END))],
      [makeCase('a', 1), makeCase('b', 1)],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({ projects: 2, testCases: 2 });
  });

  it('ignores projects and runs of another product', () => {
    const state = stateWith(
      [makeProject('a', 'qris', iso(MID))],
      [makeCase('a', 1)],
      [makeRun('r', 'qris', iso(MID), ['Pass', 'Fail'])],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toEqual({
      projects: 0,
      testCases: 0,
      pass: 0,
      fail: 0,
    });
  });

  it('separates Pass, Fail, Blocked and null results', () => {
    const state = stateWith([], [], [
      makeRun('r', 'brimo', iso(MID), ['Pass', 'Pass', 'Fail', 'Blocked', null, 'Blocked']),
    ]);
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({ pass: 2, fail: 1 });
  });

  it('counts runs exactly at the boundaries and not one millisecond outside', () => {
    const state = stateWith([], [], [
      makeRun('r1', 'brimo', iso(START), ['Pass']),
      makeRun('r2', 'brimo', iso(END), ['Fail']),
      makeRun('r3', 'brimo', iso(START - 1), ['Pass', 'Pass']),
      makeRun('r4', 'brimo', iso(END + 1), ['Fail', 'Fail']),
    ]);
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({ pass: 1, fail: 1 });
  });

  it('does not count a project or run with an unreadable date', () => {
    const state = stateWith(
      [makeProject('a', 'brimo', 'bukan-tanggal')],
      [makeCase('a', 1)],
      [makeRun('r', 'brimo', 'bukan-tanggal', ['Pass', 'Fail'])],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toEqual({
      projects: 0,
      testCases: 0,
      pass: 0,
      fail: 0,
    });
  });
});

describe('sprintScenarioSummary: properti', () => {
  // Feature: phase9-workspace-defect-tracker, Property 12: Penyaringan produk
  // **Validates: Requirements 7.15, 7.16, 7.17, 7.18**
  it('Property 12: other products do not change the summary of a product', () => {
    fc.assert(
      fc.property(projSpecsArb, runSpecsArb, productArb, (ps, rs, product) => {
        const full = sprintScenarioSummary(build(ps, rs), product, WINDOW);
        const onlyOwn = sprintScenarioSummary(
          build(
            ps.filter((p) => p.productId === product),
            rs.filter((r) => r.productId === product),
          ),
          product,
          WINDOW,
        );
        expect(full).toEqual(onlyOwn);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase9-workspace-defect-tracker, Property 13: Batas window
  // **Validates: Requirements 7.15, 7.16, 7.17, 7.18, 7.19**
  it('Property 13: only items inside the window count, and pass + fail never exceed non-null results', () => {
    fc.assert(
      fc.property(projSpecsArb, runSpecsArb, productArb, (ps, rs, product) => {
        const got = sprintScenarioSummary(build(ps, rs), product, WINDOW);
        const ownProj = ps.filter((p) => p.productId === product && inWin(p.time));
        const ownRuns = rs.filter((r) => r.productId === product && inWin(r.time));
        const nonNull = ownRuns.reduce((n, r) => n + r.results.filter((x) => x !== null).length, 0);
        expect(got.projects).toBe(ownProj.length);
        expect(got.testCases).toBe(ownProj.reduce((n, p) => n + p.tc, 0));
        expect(got.pass + got.fail).toBeLessThanOrEqual(nonNull);
        expect(got.pass).toBe(
          ownRuns.reduce((n, r) => n + r.results.filter((x) => x === 'Pass').length, 0),
        );
        expect(got.fail).toBe(
          ownRuns.reduce((n, r) => n + r.results.filter((x) => x === 'Fail').length, 0),
        );
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase9-workspace-defect-tracker, Property 13: Batas window (window kosong)
  // **Validates: Requirements 7.15, 7.19**
  it('Property 13: a window with no matching items yields all zeros', () => {
    const emptyWindow = windowFromRange(new Date(2000, 0, 3), new Date(2000, 0, 3));
    fc.assert(
      fc.property(projSpecsArb, runSpecsArb, productArb, (ps, rs, product) => {
        expect(sprintScenarioSummary(build(ps, rs), product, emptyWindow)).toEqual({
          projects: 0,
          testCases: 0,
          pass: 0,
          fail: 0,
        });
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase9-workspace-defect-tracker, Property 14: null dan Blocked tidak dihitung
  // **Validates: Requirements 7.17, 7.18**
  it('Property 14: adding null and Blocked results does not change pass and fail', () => {
    fc.assert(
      fc.property(
        runSpecsArb,
        fc.array(fc.constantFrom<Res>('Blocked', null), { maxLength: 6 }),
        productArb,
        (rs, extra, product) => {
          const before = sprintScenarioSummary(build([], rs), product, WINDOW);
          const padded = rs.map((r) => ({ ...r, results: [...r.results, ...extra] }));
          const after = sprintScenarioSummary(build([], padded), product, WINDOW);
          expect(after.pass).toBe(before.pass);
          expect(after.fail).toBe(before.fail);
        },
      ),
      { numRuns: 100 },
    );
  });
});
