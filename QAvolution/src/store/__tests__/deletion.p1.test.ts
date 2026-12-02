import fc from 'fast-check';
import { deleteScenarioProject } from '../deletion';
import { deleteScenarioTestCase } from '../scenario';
import { validateState } from '../../services/workspaceStorage';
import type {
  Project,
  ProjectRun,
  ProjectStatus,
  RunResult,
  RunTestCaseResult,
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

// Feature: phase7-workspace-defect-navigation, Property 1: Hapus hanya mengubah entitas target
// **Validates: Requirements 13.3, 14.3, 14.4, 14.5, 16.1, 16.3, 6.5, 7.6**

const NUM_RUNS = 100;
const DOC_DIR = 'file:///data/user/0/app/files/';
const EVIDENCE_ROOT = `${DOC_DIR}evidence/`;
const PRODUCT_IDS = ['brimo', 'qita'];
const CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789 '.split('');

// Generators. Strings are built from a character list (no fc.stringOf).
const textArb = fc
  .array(fc.constantFrom(...CHARS), { minLength: 1, maxLength: 12 })
  .map((chars) => `x${chars.join('')}`);
const isoArb = fc
  .date({ min: new Date('2020-01-01T00:00:00.000Z'), max: new Date('2030-01-01T00:00:00.000Z'), noInvalidDate: true })
  .map((d) => d.toISOString());
const productArb = fc.constantFrom(...PRODUCT_IDS);
const statusArb = fc.constantFrom<ProjectStatus>('Draft', 'Approved', 'Completed');
const resultArb = fc.constantFrom<RunResult | null>('Pass', 'Fail', 'Blocked', null);
// Evidence uris: inside the evidence folder (shared pool, so duplicates occur), outside it, and a ".." escape.
const uriArb = fc.constantFrom(
  `${EVIDENCE_ROOT}ev0.jpg`,
  `${EVIDENCE_ROOT}ev1.mp4`,
  `${EVIDENCE_ROOT}ev2.jpg`,
  `${DOC_DIR}other/ev0.jpg`,
  'file:///data/cache/ev0.jpg',
  `${EVIDENCE_ROOT}../ev0.jpg`,
);
const urlArb = fc.constantFrom('https://confluence.example/a', 'https://confluence.example/b');

const evidenceBodyArb: fc.Arbitrary<EvidenceBody> = fc.record({
  type: fc.constantFrom<'image' | 'video'>('image', 'video'),
  uri: uriArb,
  device: textArb,
  capturedAt: isoArb,
});

const tcBodyArb = fc.record({
  functionName: textArb,
  name: textArb,
  testData: textArb,
  steps: fc.array(textArb, { minLength: 1, maxLength: 3 }),
  expectedResult: textArb,
});

type TcBody = {
  functionName: string;
  name: string;
  testData: string;
  steps: string[];
  expectedResult: string;
};
type EvidenceBody = { type: 'image' | 'video'; uri: string; device: string; capturedAt: string };
type RunBody = {
  title: string;
  finishedAt: string;
  confirmedAt: string;
  testerPersonalNumber: string;
  testerDisplayName: string | null;
  results: { result: RunResult | null; evidence: EvidenceBody[] }[];
};

const runBodyArb = (tcCount: number): fc.Arbitrary<RunBody> =>
  fc.record({
    title: textArb,
    finishedAt: isoArb,
    confirmedAt: isoArb,
    testerPersonalNumber: textArb,
    testerDisplayName: fc.option(textArb, { nil: null }),
    results: fc.array(
      fc.record({ result: resultArb, evidence: fc.array(evidenceBodyArb, { maxLength: 2 }) }),
      { minLength: tcCount, maxLength: tcCount },
    ),
  });

type ProjectBody = {
  title: string;
  productId: string;
  mode: 'manual' | 'ai';
  createdAt: string;
  status: ProjectStatus;
  testCases: TcBody[];
  runs: RunBody[];
};

// Test cases of a project are generated together with its runs, so each run has one result per test case.
const projectBodyArb: fc.Arbitrary<ProjectBody> = fc
  .record({
    title: textArb,
    productId: productArb,
    mode: fc.constantFrom<'manual' | 'ai'>('manual', 'ai'),
    createdAt: isoArb,
    status: statusArb,
    tcCount: fc.integer({ min: 0, max: 4 }),
    runCount: fc.integer({ min: 0, max: 3 }),
  })
  .chain((meta) =>
    fc
      .record({
        testCases: fc.array(tcBodyArb, { minLength: meta.tcCount, maxLength: meta.tcCount }),
        runs: fc.array(runBodyArb(meta.tcCount), { minLength: meta.runCount, maxLength: meta.runCount }),
      })
      .map((rest) => ({
        title: meta.title,
        productId: meta.productId,
        mode: meta.mode,
        createdAt: meta.createdAt,
        status: meta.status,
        ...rest,
      })),
  );

type Extras = {
  requirements: { productId: string; title: string; description: string; status: RequirementStatus; priority: Priority; createdAt: string }[];
  testCases: { productId: string; title: string; steps: string[]; expectedResult: string; createdAt: string }[];
  evidence: { productId: string; status: EvidenceStatus; note: string; createdAt: string }[];
  activities: { productId: string; type: ActivityType; description: string; createdAt: string; archived: boolean }[];
  folderUrls: { productId: string; url: string }[];
  activeProductId: string | null;
};

const extrasArb: fc.Arbitrary<Extras> = fc.record({
  requirements: fc.array(
    fc.record({
      productId: productArb,
      title: textArb,
      description: textArb,
      status: fc.constantFrom<RequirementStatus>('Draft', 'Aktif', 'Selesai'),
      priority: fc.constantFrom<Priority>('Tinggi', 'Sedang', 'Rendah'),
      createdAt: isoArb,
    }),
    { maxLength: 2 },
  ),
  testCases: fc.array(
    fc.record({
      productId: productArb,
      title: textArb,
      steps: fc.array(textArb, { minLength: 1, maxLength: 2 }),
      expectedResult: textArb,
      createdAt: isoArb,
    }),
    { maxLength: 2 },
  ),
  evidence: fc.array(
    fc.record({
      productId: productArb,
      status: fc.constantFrom<EvidenceStatus>('Pass', 'Fail', 'Blocked'),
      note: textArb,
      createdAt: isoArb,
    }),
    { maxLength: 2 },
  ),
  activities: fc.array(
    fc.record({
      productId: productArb,
      type: fc.constantFrom<ActivityType>('Requirement ditambahkan', 'Test case dibuat', 'Evidence dicatat'),
      description: textArb,
      createdAt: isoArb,
      archived: fc.boolean(),
    }),
    { maxLength: 3 },
  ),
  folderUrls: fc.array(fc.record({ productId: productArb, url: urlArb }), { maxLength: 3 }),
  activeProductId: fc.option(productArb, { nil: null }),
});

/** Assembles a valid AppState version 2. Every id is unique by construction. */
function buildState(projectBodies: ProjectBody[], extras: Extras): AppState {
  const projects: Project[] = [];
  const scenarioTestCases: ScenarioTestCase[] = [];
  const projectRuns: ProjectRun[] = [];

  projectBodies.forEach((body, i) => {
    const projectId = `proj-${i}`;
    projects.push({
      id: projectId,
      title: body.title,
      productId: body.productId,
      mode: body.mode,
      frdText: body.mode === 'ai' ? 'FRD' : null,
      trdText: null,
      confluenceFolderUrl: null,
      status: body.status,
      createdAt: body.createdAt,
    });

    body.testCases.forEach((tc, j) => {
      scenarioTestCases.push({
        id: `${projectId}-tc-${j}`,
        projectId,
        functionName: tc.functionName,
        name: tc.name,
        testData: tc.testData,
        steps: tc.steps,
        expectedResult: tc.expectedResult,
        order: j + 1,
      });
    });

    body.runs.forEach((run, k) => {
      const runId = `${projectId}-run-${k}`;
      const results: RunTestCaseResult[] = run.results.map((res, j) => {
        const testCaseId = `${projectId}-tc-${j}`;
        return {
          scenarioTestCaseId: testCaseId,
          result: res.result,
          evidence: res.evidence.map((ev, m) => ({
            id: `${runId}-tc${j}-ev${m}`,
            testCaseId,
            type: ev.type,
            uri: ev.uri,
            device: ev.device,
            capturedAt: ev.capturedAt,
          })),
        };
      });
      projectRuns.push({
        id: runId,
        projectId,
        title: run.title,
        productId: body.productId,
        finishedAt: run.finishedAt,
        confirmedAt: run.confirmedAt,
        testerPersonalNumber: run.testerPersonalNumber,
        testerDisplayName: run.testerDisplayName,
        results,
        pass: results.filter((r) => r.result === 'Pass').length,
        fail: results.filter((r) => r.result === 'Fail').length,
        blocked: results.filter((r) => r.result === 'Blocked').length,
        total: results.length,
        confluence: { status: 'not_sent' },
      });
    });
  });

  const requirements: Requirement[] = extras.requirements.map((r, i) => ({ id: `req-${i}`, ...r }));
  const testCases: TestCase[] = extras.testCases.map((t, i) => ({
    id: `ptc-${i}`,
    productId: t.productId,
    requirementId: requirements.length > 0 ? requirements[0].id : 'req-none',
    title: t.title,
    steps: t.steps,
    expectedResult: t.expectedResult,
    createdAt: t.createdAt,
  }));
  const evidence: Evidence[] = extras.evidence.map((e, i) => ({
    id: `pev-${i}`,
    productId: e.productId,
    testCaseId: testCases.length > 0 ? testCases[0].id : 'ptc-none',
    status: e.status,
    note: e.note,
    createdAt: e.createdAt,
  }));
  const activities: Activity[] = extras.activities.map((a, i) => ({ id: `act-${i}`, ...a }));

  return {
    version: 2,
    activeProductId: extras.activeProductId,
    requirements,
    testCases,
    evidence,
    activities,
    projects,
    scenarioTestCases,
    projectRuns,
    lastFolderUrlByProduct: Object.fromEntries(extras.folderUrls.map((f) => [f.productId, f.url])),
  };
}

const stateArb: fc.Arbitrary<AppState> = fc
  .record({
    projects: fc.array(projectBodyArb, { minLength: 1, maxLength: 4 }),
    extras: extrasArb,
  })
  .map(({ projects, extras }) => buildState(projects, extras));

describe('Property 1: Hapus hanya mengubah entitas target', () => {
  it('deleteScenarioProject removes only the target project with its test cases and runs', () => {
    fc.assert(
      fc.property(stateArb, fc.nat(), (state, pick) => {
        expect(validateState(state)).toBe(true);
        const target = state.projects[pick % state.projects.length].id;

        const { state: next, result } = deleteScenarioProject(state, target, DOC_DIR);

        expect(result.ok).toBe(true);
        expect(Object.keys(next).sort()).toEqual(Object.keys(state).sort());
        // Target entities are gone.
        expect(next.projects.some((p) => p.id === target)).toBe(false);
        expect(next.scenarioTestCases.some((t) => t.projectId === target)).toBe(false);
        expect(next.projectRuns.some((r) => r.projectId === target)).toBe(false);
        // Everything else equals the input.
        expect(next.projects).toStrictEqual(state.projects.filter((p) => p.id !== target));
        expect(next.scenarioTestCases).toStrictEqual(state.scenarioTestCases.filter((t) => t.projectId !== target));
        expect(next.projectRuns).toStrictEqual(state.projectRuns.filter((r) => r.projectId !== target));
        expect(next.requirements).toBe(state.requirements);
        expect(next.testCases).toBe(state.testCases);
        expect(next.evidence).toBe(state.evidence);
        expect(next.activities).toBe(state.activities);
        expect(next.lastFolderUrlByProduct).toBe(state.lastFolderUrlByProduct);
        expect(next.activeProductId).toBe(state.activeProductId);
        expect(next.version).toBe(state.version);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('deleteScenarioTestCase removes only the target test case of a Draft project and renumbers its siblings', () => {
    fc.assert(
      fc.property(stateArb, fc.nat(), (state, pick) => {
        const isDraft = (projectId: string) => state.projects.find((p) => p.id === projectId)?.status === 'Draft';
        const draftTestCases = state.scenarioTestCases.filter((t) => isDraft(t.projectId));
        fc.pre(draftTestCases.length > 0);
        const target = draftTestCases[pick % draftTestCases.length];

        const { state: next, result } = deleteScenarioTestCase(state, target.id);

        expect(result.ok).toBe(true);
        expect(next.projects).toBe(state.projects);
        expect(next.projectRuns).toBe(state.projectRuns);
        expect(next.requirements).toBe(state.requirements);
        expect(next.testCases).toBe(state.testCases);
        expect(next.evidence).toBe(state.evidence);
        expect(next.activities).toBe(state.activities);
        expect(next.lastFolderUrlByProduct).toBe(state.lastFolderUrlByProduct);
        expect(next.activeProductId).toBe(state.activeProductId);
        expect(next.version).toBe(state.version);

        // Remaining test cases keep their content. Only `order` changes, and only inside the target's project (1..N).
        const expected = state.scenarioTestCases
          .filter((t) => t.id !== target.id)
          .map((t) => {
            if (t.projectId !== target.projectId) return t;
            const siblings = state.scenarioTestCases
              .filter((s) => s.projectId === target.projectId && s.id !== target.id)
              .sort((a, b) => a.order - b.order);
            return { ...t, order: siblings.findIndex((s) => s.id === t.id) + 1 };
          });
        expect(next.scenarioTestCases).toStrictEqual(expected);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
