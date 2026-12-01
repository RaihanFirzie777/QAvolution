import fc from 'fast-check';
import {
  addScenarioTestCase,
  confirmProjectRun,
  createProject,
  setProjectStatus,
} from '../scenario';
import { createSeedData } from '../seed';
import type { RunResult, RunTestCaseResult } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

// Feature: phase4-scenario-testing, Property 14: Id uniqueness
// For any state and any sequence of Phase 4 creations with arbitrary, even repeated, seeds,
// all ids across requirements, test cases, evidence, activities, projects, scenario test cases,
// runs and run evidence are pairwise distinct, and none equals a seed id of the form
// <PREFIX>-<PRODUCT>-<NNN>.
// **Validates: Requirements 1.6, 2.2, 7.6**

const FOLDER_URL = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=12345';
const SEED_ID_PATTERN = /^[A-Z]+-[A-Z]+-\d{3}$/;
const BASE_NOW = new Date('2026-03-01T08:00:00.000Z');

type Op = {
  kind: 'project' | 'tc' | 'approve' | 'confirm';
  productId: string;
  pick: number;
  results: number[]; // 0 = no result, 1..3 = Pass/Fail/Blocked
  evidenceCounts: number[];
  counter: number;
  now: number;
};

// Small seed domain on purpose, so the same (counter, now) pair repeats often.
const opArb: fc.Arbitrary<Op> = fc
  .tuple(
    fc.constantFrom<Op['kind']>('project', 'tc', 'approve', 'confirm'),
    fc.constantFrom('brimo', 'qita'),
    fc.nat({ max: 20 }),
    fc.array(fc.nat({ max: 3 }), { maxLength: 6 }),
    fc.array(fc.nat({ max: 2 }), { maxLength: 6 }),
    fc.nat({ max: 4 }),
    fc.constantFrom(0, 1, 1772352000000),
  )
  .map(([kind, productId, pick, results, evidenceCounts, counter, now]) => ({
    kind,
    productId,
    pick,
    results,
    evidenceCounts,
    counter,
    now,
  }));

const opsArb = fc.array(opArb, { minLength: 1, maxLength: 40 });

const RESULTS: RunResult[] = ['Pass', 'Fail', 'Blocked'];

function collectIds(state: AppState): string[] {
  const ids: string[] = [];
  for (const r of state.requirements) ids.push(r.id);
  for (const t of state.testCases) ids.push(t.id);
  for (const e of state.evidence) ids.push(e.id);
  for (const a of state.activities) ids.push(a.id);
  for (const p of state.projects) ids.push(p.id);
  for (const s of state.scenarioTestCases) ids.push(s.id);
  for (const run of state.projectRuns) {
    ids.push(run.id);
    for (const result of run.results) for (const item of result.evidence) ids.push(item.id);
  }
  return ids;
}

function apply(state: AppState, op: Op, index: number): AppState {
  const seed = { counter: op.counter, now: op.now };
  if (op.kind === 'project') {
    return createProject(
      state,
      {
        title: `Project ${index}`,
        productId: op.productId,
        mode: 'manual',
        frdText: '',
        trdText: '',
        confluenceFolderUrl: '',
      },
      BASE_NOW,
      seed,
    ).state;
  }
  if (state.projects.length === 0) return state;
  const project = state.projects[op.pick % state.projects.length];
  if (op.kind === 'tc') {
    return addScenarioTestCase(
      state,
      project.id,
      { jiraKey: '', functionName: 'Fungsi', name: `TC ${index}`, testData: '', steps: ['langkah'], expectedResult: 'ok' },
      seed,
    ).state;
  }
  if (op.kind === 'approve') return setProjectStatus(state, project.id, 'Approved').state;

  const testCases = state.scenarioTestCases.filter((t) => t.projectId === project.id);
  const results: RunTestCaseResult[] = testCases.map((t, i) => {
    const code = op.results[i % Math.max(op.results.length, 1)] ?? 0;
    const count = op.evidenceCounts[i % Math.max(op.evidenceCounts.length, 1)] ?? 0;
    return {
      scenarioTestCaseId: t.id,
      result: code === 0 ? null : RESULTS[code - 1],
      evidence: Array.from({ length: count }, (_, j) => ({
        id: `EVD-${index}-${i}-${j}`,
        testCaseId: t.id,
        type: 'image' as const,
        uri: `file:///evidence/${index}-${i}-${j}.jpg`,
        device: 'Huawei',
        capturedAt: BASE_NOW.toISOString(),
      })),
    };
  });
  return confirmProjectRun(
    state,
    project.id,
    results,
    BASE_NOW,
    BASE_NOW,
    { personalNumber: '90187245', displayName: null },
    FOLDER_URL,
    seed,
  ).state;
}

describe('Property 14: Id uniqueness', () => {
  it('keeps every id distinct and never produces a seed-format id, even with repeated seeds', () => {
    fc.assert(
      fc.property(opsArb, (ops) => {
        let state = createSeedData(BASE_NOW);
        const initial = new Set(collectIds(state));
        ops.forEach((op, index) => {
          state = apply(state, op, index);
        });
        const ids = collectIds(state);
        expect(new Set(ids).size).toBe(ids.length);
        for (const id of ids) {
          if (!initial.has(id)) expect(SEED_ID_PATTERN.test(id)).toBe(false);
        }
      }),
      { numRuns: 100 },
    );
  });
});
