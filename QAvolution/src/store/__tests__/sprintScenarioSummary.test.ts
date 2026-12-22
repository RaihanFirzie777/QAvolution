// Phase 9 task 10.2: tes sprintScenarioSummary (Req 7.15-7.19, A9, D17, Property 12-14).
// Phase 9 task 44.1: tambahan notYet dan jumlah project per status (Req 25.1-25.4).
// Pass, Fail, dan notYet dihitung per TC project di window (Req 25.1). Hasilnya dari draftResults
// bila ada, bila tidak dari run terbaru project. Tes yang dulu menghitung run tanpa project
// diperbarui karena aturan itu (lihat nama tes yang bertanda "diperbarui task 44.1").
import fc from 'fast-check';
import { sprintScenarioSummary, type SprintScenarioCounts } from '../sprintScenarioSummary';
import { createSeedData } from '../seed';
import { windowFromRange } from '../../utils/sprint';
import type { AppState } from '../../types/workspace';
import type {
  Project,
  ProjectRun,
  ProjectStatus,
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

const ZERO: SprintScenarioCounts = {
  projects: 0,
  testCases: 0,
  pass: 0,
  fail: 0,
  blocked: 0,
  notYet: 0,
  doneProjects: 0,
  inProgressProjects: 0,
  draftProjects: 0,
};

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

/** Run yang hasilnya dikaitkan ke TC tertentu lewat scenarioTestCaseId. */
function makeRunFor(
  id: string,
  projectId: string,
  productId: string,
  finishedAt: string,
  entries: { tcId: string; result: Res }[],
): ProjectRun {
  const items: RunTestCaseResult[] = entries.map((e) => ({
    scenarioTestCaseId: e.tcId,
    result: e.result,
    evidence: [],
  }));
  return {
    id,
    projectId,
    title: `Run ${id}`,
    productId,
    finishedAt,
    confirmedAt: finishedAt,
    testerPersonalNumber: '00012345',
    testerDisplayName: null,
    results: items,
    pass: 0,
    fail: 0,
    blocked: 0,
    total: items.length,
    confluence: { status: 'not_sent' },
  };
}

/** Project dengan draftResults (hasil yang belum dikirim) untuk TC tertentu. */
function withDraft(project: Project, entries: { tcId: string; result: Res }[]): Project {
  const draftResults: RunTestCaseResult[] = entries.map((e) => ({
    scenarioTestCaseId: e.tcId,
    result: e.result,
    evidence: [],
  }));
  return { ...project, draftResults };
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
// proj: indeks project (key) yang dimiliki run ini. Indeks yang tidak ada berarti run yatim.
const runSpecArb = fc.record({
  productId: productArb,
  time: timeArb,
  proj: fc.integer({ min: 0, max: 5 }),
  results: fc.array(resArb, { maxLength: 8 }),
});
const projSpecsArb = fc.array(projSpecArb, { maxLength: 10 });
const runSpecsArb = fc.array(runSpecArb, { maxLength: 8 });

type ProjSpec = { key: number; productId: string; time: number; tc: number };
type RunSpec = { productId: string; time: number; proj: number; results: Res[] };

/** Memberi key stabil (posisi awal) supaya id project tetap sama walau daftar difilter. */
function withKeys(ps: Omit<ProjSpec, 'key'>[]): ProjSpec[] {
  return ps.map((p, key) => ({ ...p, key }));
}

function build(ps: ProjSpec[], rs: RunSpec[]): AppState {
  const projects = ps.map((s) => makeProject(`p${s.key}`, s.productId, iso(s.time)));
  const cases = ps.flatMap((s) =>
    Array.from({ length: s.tc }, (_, k) => makeCase(`p${s.key}`, k + 1)),
  );
  const runs = rs.map((s, i) =>
    makeRunFor(
      `r${i}`,
      `p${s.proj}`,
      s.productId,
      iso(s.time),
      s.results.map((r, k) => ({ tcId: `p${s.proj}-tc${k + 1}`, result: r })),
    ),
  );
  return stateWith(projects, cases, runs);
}

/**
 * Model acuan Sprint_Summary untuk Property 13. Project terhitung: produk sama, createdAt di window.
 * Hasil TC: run terbaru project (urutan array) bila produk sama dan finishedAt di window.
 */
function expected(ps: ProjSpec[], rs: RunSpec[], product: string) {
  const out = { projects: 0, testCases: 0, pass: 0, fail: 0, notYet: 0 };
  for (const p of ps) {
    if (p.productId !== product || !inWin(p.time)) continue;
    out.projects += 1;
    out.testCases += p.tc;
    let latest: RunSpec | undefined;
    for (const r of rs) if (r.proj === p.key && r.productId === product) latest = r;
    const scope = latest !== undefined && inWin(latest.time) ? latest : undefined;
    for (let k = 0; k < p.tc; k += 1) {
      const res = scope?.results[k] ?? null;
      if (res === 'Pass') out.pass += 1;
      else if (res === 'Fail') out.fail += 1;
      else if (res !== 'Blocked') out.notYet += 1;
    }
  }
  return out;
}

const inWin = (t: number) => t >= START && t <= END;

describe('sprintScenarioSummary: contoh', () => {
  it('returns all zeros for an empty state', () => {
    expect(sprintScenarioSummary(stateWith(), 'brimo', WINDOW)).toEqual(ZERO);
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
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toEqual(ZERO);
  });

  it('separates Pass, Fail, Blocked and null results (diperbarui task 44.1: hasil dihitung per TC project di window, Req 25.1, bukan run tanpa project)', () => {
    const state = stateWith(
      [makeProject('a', 'brimo', iso(MID), 'Completed')],
      Array.from({ length: 6 }, (_, k) => makeCase('a', k + 1)),
      [
        makeRunFor('run', 'a', 'brimo', iso(MID), [
          { tcId: 'a-tc1', result: 'Pass' },
          { tcId: 'a-tc2', result: 'Pass' },
          { tcId: 'a-tc3', result: 'Fail' },
          { tcId: 'a-tc4', result: 'Blocked' },
          { tcId: 'a-tc5', result: null },
          { tcId: 'a-tc6', result: 'Blocked' },
        ]),
      ],
    );
    // TC 5 (null) masuk notYet. TC 4 dan 6 (Blocked) tidak masuk mana pun.
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({ pass: 2, fail: 1, notYet: 1 });
  });

  it('counts runs exactly at the boundaries and not one millisecond outside (diperbarui task 44.1: run dihitung lewat project-nya, Req 25.1)', () => {
    const state = stateWith(
      [
        makeProject('a', 'brimo', iso(MID)),
        makeProject('b', 'brimo', iso(MID)),
        makeProject('c', 'brimo', iso(MID)),
        makeProject('d', 'brimo', iso(MID)),
      ],
      [makeCase('a', 1), makeCase('b', 1), makeCase('c', 1), makeCase('d', 1)],
      [
        makeRunFor('r1', 'a', 'brimo', iso(START), [{ tcId: 'a-tc1', result: 'Pass' }]),
        makeRunFor('r2', 'b', 'brimo', iso(END), [{ tcId: 'b-tc1', result: 'Fail' }]),
        makeRunFor('r3', 'c', 'brimo', iso(START - 1), [{ tcId: 'c-tc1', result: 'Pass' }]),
        makeRunFor('r4', 'd', 'brimo', iso(END + 1), [{ tcId: 'd-tc1', result: 'Fail' }]),
      ],
    );
    // r3 dan r4 di luar window, jadi TC c dan d tidak punya hasil dan masuk notYet.
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({
      testCases: 4,
      pass: 1,
      fail: 1,
      notYet: 2,
    });
  });

  it('does not count a project or run with an unreadable date', () => {
    const state = stateWith(
      [makeProject('a', 'brimo', 'bukan-tanggal')],
      [makeCase('a', 1)],
      [makeRun('r', 'brimo', 'bukan-tanggal', ['Pass', 'Fail'])],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toEqual(ZERO);
  });

  it('counts each project status separately (Completed, Approved, Draft)', () => {
    const state = stateWith([
      makeProject('a', 'brimo', iso(MID), 'Draft'),
      makeProject('b', 'brimo', iso(MID), 'Approved'),
      makeProject('c', 'brimo', iso(MID), 'Approved'),
      makeProject('d', 'brimo', iso(MID), 'Completed'),
      makeProject('e', 'brimo', iso(START - 1), 'Completed'),
      makeProject('f', 'qris', iso(MID), 'Draft'),
    ]);
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({
      projects: 4,
      doneProjects: 1,
      inProgressProjects: 2,
      draftProjects: 1,
    });
  });

  it('counts a TC without any run as notYet', () => {
    const state = stateWith(
      [makeProject('a', 'brimo', iso(MID), 'Draft')],
      [makeCase('a', 1), makeCase('a', 2), makeCase('a', 3)],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({
      testCases: 3,
      pass: 0,
      fail: 0,
      notYet: 3,
    });
  });

  it('counts a null result as notYet and keeps Pass and Fail apart', () => {
    const state = stateWith(
      [makeProject('a', 'brimo', iso(MID), 'Completed')],
      [makeCase('a', 1), makeCase('a', 2), makeCase('a', 3)],
      [
        makeRunFor('run', 'a', 'brimo', iso(MID), [
          { tcId: 'a-tc1', result: 'Pass' },
          { tcId: 'a-tc2', result: null },
          { tcId: 'a-tc3', result: 'Fail' },
        ]),
      ],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({
      testCases: 3,
      pass: 1,
      fail: 1,
      notYet: 1,
    });
  });

  it('does not count a Blocked TC in notYet, pass, or fail', () => {
    const state = stateWith(
      [makeProject('a', 'brimo', iso(MID), 'Completed')],
      [makeCase('a', 1), makeCase('a', 2), makeCase('a', 3)],
      [
        makeRunFor('run', 'a', 'brimo', iso(MID), [
          { tcId: 'a-tc1', result: 'Blocked' },
          { tcId: 'a-tc2', result: 'Blocked' },
        ]),
      ],
    );
    // TC 3 belum punya hasil sama sekali, jadi hanya TC itu yang Not yet.
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({
      testCases: 3,
      pass: 0,
      fail: 0,
      notYet: 1,
    });
  });

  it('includes TCs of an in-progress (Approved) project in testCases and notYet', () => {
    const state = stateWith(
      [makeProject('a', 'brimo', iso(MID), 'Approved')],
      [makeCase('a', 1), makeCase('a', 2)],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({
      projects: 1,
      inProgressProjects: 1,
      testCases: 2,
      notYet: 2,
    });
  });

  it('does not count TCs of a project outside the window in notYet', () => {
    const state = stateWith(
      [makeProject('a', 'brimo', iso(START - 1), 'Draft')],
      [makeCase('a', 1)],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({ testCases: 0, notYet: 0 });
  });

  it('keeps a TC notYet when its only Pass is in a run outside the window', () => {
    const state = stateWith(
      [makeProject('a', 'brimo', iso(MID), 'Completed')],
      [makeCase('a', 1)],
      [makeRunFor('run', 'a', 'brimo', iso(END + 1), [{ tcId: 'a-tc1', result: 'Pass' }])],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({
      pass: 0,
      notYet: 1,
    });
  });

  it('counts Pass and Fail from the draft of an in-progress (Approved) project (Req 25.1)', () => {
    const state = stateWith(
      [withDraft(makeProject('a', 'brimo', iso(MID), 'Approved'), [
        { tcId: 'a-tc1', result: 'Pass' },
        { tcId: 'a-tc2', result: 'Fail' },
        { tcId: 'a-tc3', result: null },
      ])],
      [makeCase('a', 1), makeCase('a', 2), makeCase('a', 3)],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({
      projects: 1,
      inProgressProjects: 1,
      testCases: 3,
      pass: 1,
      fail: 1,
      notYet: 1,
    });
  });

  it('does not count a Blocked draft result in pass, fail, or notYet (Req 25.1, 25.3)', () => {
    const state = stateWith(
      [withDraft(makeProject('a', 'brimo', iso(MID), 'Approved'), [
        { tcId: 'a-tc1', result: 'Blocked' },
        { tcId: 'a-tc2', result: 'Pass' },
        { tcId: 'a-tc3', result: 'Blocked' },
      ])],
      [makeCase('a', 1), makeCase('a', 2), makeCase('a', 3)],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({
      testCases: 3,
      pass: 1,
      fail: 0,
      notYet: 0,
    });
  });

  it('counts every TC of an in-progress project without draft or run as notYet (Req 25.1)', () => {
    const state = stateWith(
      [makeProject('a', 'brimo', iso(MID), 'Approved')],
      [makeCase('a', 1), makeCase('a', 2)],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({
      pass: 0,
      fail: 0,
      notYet: 2,
    });
  });

  it('uses the draft instead of the latest run when both exist (Req 25.1)', () => {
    const state = stateWith(
      [withDraft(makeProject('a', 'brimo', iso(MID), 'Approved'), [{ tcId: 'a-tc1', result: 'Fail' }])],
      [makeCase('a', 1)],
      [makeRunFor('run', 'a', 'brimo', iso(MID), [{ tcId: 'a-tc1', result: 'Pass' }])],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({ pass: 0, fail: 1, notYet: 0 });
  });
});

describe('sprintScenarioSummary: identitas total (Req 28.2-28.4)', () => {
  it('splits every TC of the window into pass, fail, blocked, and notYet', () => {
    const state = stateWith(
      [makeProject('a', 'brimo', iso(MID), 'Approved')],
      [makeCase('a', 1), makeCase('a', 2), makeCase('a', 3), makeCase('a', 4)],
      [
        makeRunFor('run', 'a', 'brimo', iso(MID), [
          { tcId: 'a-tc1', result: 'Pass' },
          { tcId: 'a-tc2', result: 'Fail' },
          { tcId: 'a-tc3', result: 'Blocked' },
        ]),
      ],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({
      testCases: 4,
      pass: 1,
      fail: 1,
      blocked: 1,
      notYet: 1,
    });
  });

  it('counts only Blocked results in blocked and keeps notYet at zero when all TCs are blocked', () => {
    const state = stateWith(
      [withDraft(makeProject('a', 'brimo', iso(MID), 'Approved'), [
        { tcId: 'a-tc1', result: 'Blocked' },
        { tcId: 'a-tc2', result: 'Blocked' },
      ])],
      [makeCase('a', 1), makeCase('a', 2)],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({
      testCases: 2,
      pass: 0,
      fail: 0,
      blocked: 2,
      notYet: 0,
    });
  });

  it('keeps a Blocked result from a run outside the window out of blocked', () => {
    const state = stateWith(
      [makeProject('a', 'brimo', iso(MID), 'Completed')],
      [makeCase('a', 1)],
      [makeRunFor('run', 'a', 'brimo', iso(END + 1), [{ tcId: 'a-tc1', result: 'Blocked' }])],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({
      testCases: 1,
      blocked: 0,
      notYet: 1,
    });
  });
});

describe('sprintScenarioSummary: rentang tanggal sprint untuk semua status (Req 113.1-113.5)', () => {
  const BEFORE = START - 10 * 86_400_000;

  it('does not count an Approved project created before the window', () => {
    const state = stateWith(
      [makeProject('a', 'brimo', iso(BEFORE), 'Approved')],
      [makeCase('a', 1), makeCase('a', 2), makeCase('a', 3)],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toEqual(ZERO);
  });

  it('counts an Approved project created inside the window with its TCs as notYet', () => {
    const state = stateWith(
      [makeProject('a', 'brimo', iso(MID), 'Approved')],
      [makeCase('a', 1), makeCase('a', 2), makeCase('a', 3), makeCase('a', 4)],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({
      projects: 1,
      inProgressProjects: 1,
      doneProjects: 0,
      draftProjects: 0,
      testCases: 4,
      pass: 0,
      fail: 0,
      blocked: 0,
      notYet: 4,
    });
  });

  it('counts Done and Draft projects only when created inside the window', () => {
    const outside = stateWith(
      [makeProject('a', 'brimo', iso(BEFORE), 'Draft'), makeProject('b', 'brimo', iso(END + 1), 'Completed')],
      [makeCase('a', 1), makeCase('b', 1)],
    );
    expect(sprintScenarioSummary(outside, 'brimo', WINDOW)).toEqual(ZERO);
    const inside = stateWith(
      [makeProject('a', 'brimo', iso(MID), 'Draft'), makeProject('b', 'brimo', iso(MID), 'Completed')],
      [makeCase('a', 1), makeCase('b', 1)],
    );
    expect(sprintScenarioSummary(inside, 'brimo', WINDOW)).toMatchObject({
      projects: 2,
      doneProjects: 1,
      draftProjects: 1,
      testCases: 2,
    });
  });

  it('does not count a project of another product inside the window', () => {
    const state = stateWith(
      [makeProject('a', 'qris', iso(MID), 'Approved')],
      [makeCase('a', 1)],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toEqual(ZERO);
  });

  it('ignores an old run finished outside the window for a project without draft', () => {
    const state = stateWith(
      [makeProject('a', 'brimo', iso(MID), 'Approved')],
      [makeCase('a', 1), makeCase('a', 2)],
      [
        makeRunFor('run', 'a', 'brimo', iso(BEFORE), [
          { tcId: 'a-tc1', result: 'Pass' },
          { tcId: 'a-tc2', result: 'Fail' },
        ]),
      ],
    );
    expect(sprintScenarioSummary(state, 'brimo', WINDOW)).toMatchObject({
      projects: 1,
      testCases: 2,
      pass: 0,
      fail: 0,
      notYet: 2,
    });
  });

  // Feature: phase9-workspace-defect-tracker, Property 113: identitas total dan rentang tanggal
  // **Validates: Requirements 113.1, 113.2, 113.3, 113.4, 113.5**
  it('keeps both totals and counts only active-product projects created inside the window', () => {
    const statusArb = fc.constantFrom<ProjectStatus>('Draft', 'Approved', 'Completed');
    const specArb = fc.record({
      status: statusArb,
      productId: productArb,
      time: timeArb,
      draft: fc.option(fc.array(resArb, { maxLength: 5 }), { nil: undefined }),
      run: fc.option(fc.array(resArb, { maxLength: 5 }), { nil: undefined }),
      runTime: timeArb,
      tc: fc.integer({ min: 0, max: 5 }),
    });
    fc.assert(
      fc.property(fc.array(specArb, { maxLength: 10 }), productArb, (specs, product) => {
        const projects: Project[] = [];
        const cases: ScenarioTestCase[] = [];
        const runs: ProjectRun[] = [];
        specs.forEach((s, i) => {
          const pid = `p${i}`;
          const base = makeProject(pid, s.productId, iso(s.time), s.status);
          const entries = (rs: Res[]) => rs.map((r, k) => ({ tcId: `${pid}-tc${k + 1}`, result: r }));
          projects.push(s.draft === undefined ? base : withDraft(base, entries(s.draft)));
          for (let k = 0; k < s.tc; k += 1) cases.push(makeCase(pid, k + 1));
          if (s.run !== undefined) {
            runs.push(makeRunFor(`r${i}`, pid, s.productId, iso(s.runTime), entries(s.run)));
          }
        });
        const got = sprintScenarioSummary(stateWith(projects, cases, runs), product, WINDOW);
        expect(got.pass + got.fail + got.blocked + got.notYet).toBe(got.testCases);
        expect(got.doneProjects + got.inProgressProjects + got.draftProjects).toBe(got.projects);
        const counted = specs.filter((s) => s.productId === product && inWin(s.time));
        expect(got.projects).toBe(counted.length);
        expect(got.testCases).toBe(counted.reduce((sum, s) => sum + s.tc, 0));
      }),
      { numRuns: 200 },
    );
  });
});

describe('sprintScenarioSummary: properti', () => {
  // Feature: phase9-workspace-defect-tracker, Property 12: Penyaringan produk
  // **Validates: Requirements 7.15, 7.16, 7.17, 7.18**
  it('Property 12: other products do not change the summary of a product', () => {
    fc.assert(
      fc.property(projSpecsArb, runSpecsArb, productArb, (psRaw, rs, product) => {
        const ps = withKeys(psRaw);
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
  // Diperbarui task 44.1: Pass dan Fail sekarang dihitung per TC dari project di window
  // (Req 25.1), jadi model acuannya mengikuti run terbaru tiap project, bukan semua run.
  it('Property 13: the summary matches the per-TC model of projects and latest runs inside the window', () => {
    fc.assert(
      fc.property(projSpecsArb, runSpecsArb, productArb, (psRaw, rs, product) => {
        const ps = withKeys(psRaw);
        const got = sprintScenarioSummary(build(ps, rs), product, WINDOW);
        const want = expected(ps, rs, product);
        expect(got).toMatchObject(want);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase9-workspace-defect-tracker, Property 13: Batas window (window kosong)
  // **Validates: Requirements 7.15, 7.19**
  it('Property 13: a window with no matching items yields all zeros', () => {
    const emptyWindow = windowFromRange(new Date(2000, 0, 3), new Date(2000, 0, 3));
    fc.assert(
      fc.property(projSpecsArb, runSpecsArb, productArb, (psRaw, rs, product) => {
        expect(sprintScenarioSummary(build(withKeys(psRaw), rs), product, emptyWindow)).toEqual(ZERO);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase9-workspace-defect-tracker, Property 14: null dan Blocked tidak dihitung
  // **Validates: Requirements 7.17, 7.18**
  // Diperbarui task 44.1: project ikut dibangun, supaya hasil run benar-benar masuk hitungan.
  it('Property 14: adding null and Blocked results does not change pass and fail', () => {
    fc.assert(
      fc.property(
        projSpecsArb,
        runSpecsArb,
        fc.array(fc.constantFrom<Res>('Blocked', null), { maxLength: 6 }),
        productArb,
        (psRaw, rs, extra, product) => {
          const ps = withKeys(psRaw);
          const before = sprintScenarioSummary(build(ps, rs), product, WINDOW);
          const padded = rs.map((r) => ({ ...r, results: [...r.results, ...extra] }));
          const after = sprintScenarioSummary(build(ps, padded), product, WINDOW);
          expect(after.pass).toBe(before.pass);
          expect(after.fail).toBe(before.fail);
        },
      ),
      { numRuns: 100 },
    );
  });

  // Feature: phase9-workspace-defect-tracker, Property 15: Pass + Fail + Not yet = jumlah TC
  // **Validates: Requirements 25.1, 25.3**
  it('Property 15: pass + fail + notYet equals testCases when no result is Blocked', () => {
    const statusArb = fc.constantFrom<ProjectStatus>('Draft', 'Approved', 'Completed');
    // Tiap project punya paling banyak satu run di window, tanpa Blocked. Project tanpa run
    // (hasRun false) seluruh TC-nya Not yet.
    const projArb = fc.record({
      status: statusArb,
      hasRun: fc.boolean(),
      results: fc.array(fc.constantFrom<Res>('Pass', 'Fail', null), { maxLength: 5 }),
    });
    fc.assert(
      fc.property(fc.array(projArb, { maxLength: 8 }), (specs) => {
        const projects: Project[] = [];
        const cases: ScenarioTestCase[] = [];
        const runs: ProjectRun[] = [];
        specs.forEach((s, i) => {
          const pid = `p${i}`;
          projects.push(makeProject(pid, 'brimo', iso(MID), s.status));
          s.results.forEach((_, k) => cases.push(makeCase(pid, k + 1)));
          if (s.hasRun) {
            runs.push(
              makeRunFor(
                `run${i}`,
                pid,
                'brimo',
                iso(MID),
                s.results.map((r, k) => ({ tcId: `${pid}-tc${k + 1}`, result: r })),
              ),
            );
          }
        });
        const got = sprintScenarioSummary(stateWith(projects, cases, runs), 'brimo', WINDOW);
        expect(got.pass + got.fail + got.notYet).toBe(got.testCases);
        expect(got.doneProjects + got.inProgressProjects + got.draftProjects).toBe(got.projects);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase9-workspace-defect-tracker, Property 15: Pass + Fail + Blocked + Not yet = jumlah TC (dengan Blocked)
  // **Validates: Requirements 28.2, 28.3, 28.4**
  it('Property 15 (dengan Blocked): pass + fail + blocked + notYet equals testCases for any results', () => {
    fc.assert(
      fc.property(projSpecsArb, runSpecsArb, productArb, (psRaw, rs, product) => {
        const got = sprintScenarioSummary(build(withKeys(psRaw), rs), product, WINDOW);
        expect(got.pass + got.fail + got.blocked + got.notYet).toBe(got.testCases);
      }),
      { numRuns: 100 },
    );
  });
});
