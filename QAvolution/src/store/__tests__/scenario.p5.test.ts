import fc from 'fast-check';
import { createSeedData } from '../seed';
import {
  addScenarioTestCase,
  createProject,
  deleteScenarioTestCase,
  scenarioTestCasesForProject,
} from '../scenario';
import type { ProjectMode } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

// Feature: phase4-scenario-testing, Property 5: For all sequences of add and delete operations over one or more projects of either mode, the order values of each project's test cases, read through scenarioTestCasesForProject, are exactly 1..N ascending, and other projects' test cases are unchanged by an operation on one project.
// **Validates: Requirements 2.1, 2.9**

const NUM_RUNS = 100;

const wordArb = fc
  .array(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789 '.split('')), { minLength: 1, maxLength: 12 })
  .map((a) => a.join(''))
  .map((s) => `x${s}`);

const inputArb = fc.record({
  jiraKey: fc.constant(''),
  functionName: wordArb,
  name: wordArb,
  testData: fc.constant(''),
  steps: fc.array(wordArb, { minLength: 1, maxLength: 3 }),
  expectedResult: wordArb,
});

type Op =
  | { kind: 'add'; project: number; input: { jiraKey: string; functionName: string; name: string; testData: string; steps: string[]; expectedResult: string } }
  | { kind: 'delete'; project: number; pick: number };

const opArb: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ kind: fc.constant('add' as const), project: fc.nat({ max: 99 }), input: inputArb }),
  fc.record({ kind: fc.constant('delete' as const), project: fc.nat({ max: 99 }), pick: fc.nat({ max: 99 }) }),
);

const scenarioArb = fc.record({
  modes: fc.array(fc.constantFrom<ProjectMode>('manual', 'ai'), { minLength: 1, maxLength: 4 }),
  ops: fc.array(opArb, { maxLength: 40 }),
});

describe('Property 5: Contiguous order invariant', () => {
  it('keeps order 1..N per project and leaves other projects unchanged across add/delete sequences', () => {
    fc.assert(
      fc.property(scenarioArb, ({ modes, ops }) => {
        const now = new Date(Date.UTC(2025, 0, 1));
        let state: AppState = createSeedData(now);
        let counter = 1;
        const nextSeed = () => ({ counter: counter++, now: now.getTime() });

        const projectIds: string[] = [];
        modes.forEach((mode, i) => {
          const created = createProject(
            state,
            {
              title: `Project ${i}`,
              productId: i % 2 === 0 ? 'brimo' : 'qita',
              mode,
              frdText: mode === 'ai' ? 'FRD text' : '',
              trdText: '',
              confluenceFolderUrl: '',
            },
            now,
            nextSeed(),
          );
          if (!created.result.ok) throw new Error('project creation failed');
          state = created.state;
          projectIds.push(created.result.value.id);
        });

        // Model: expected test case ids per project, in order.
        const model = new Map<string, string[]>(projectIds.map((id) => [id, []]));

        for (const op of ops) {
          const projectId = projectIds[op.project % projectIds.length];
          const before = new Map(projectIds.map((id) => [id, scenarioTestCasesForProject(state, id)]));

          if (op.kind === 'add') {
            const r = addScenarioTestCase(state, projectId, op.input, nextSeed());
            if (!r.result.ok) throw new Error(`add failed: ${JSON.stringify(r.result.errors)}`);
            state = r.state;
            model.get(projectId)!.push(r.result.value.id);
          } else {
            const ids = model.get(projectId)!;
            if (ids.length === 0) continue;
            const idx = op.pick % ids.length;
            const r = deleteScenarioTestCase(state, ids[idx]);
            if (!r.result.ok) throw new Error(`delete failed: ${JSON.stringify(r.result.errors)}`);
            state = r.state;
            ids.splice(idx, 1);
          }

          for (const id of projectIds) {
            const current = scenarioTestCasesForProject(state, id);
            const expectedIds = model.get(id)!;
            expect(current.map((t) => t.order)).toEqual(expectedIds.map((_, i) => i + 1));
            expect(current.map((t) => t.id)).toEqual(expectedIds);
            if (id !== projectId) expect(current).toStrictEqual(before.get(id));
          }
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
