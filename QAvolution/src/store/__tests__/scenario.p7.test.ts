import fc from 'fast-check';
import { deserialize, serialize } from '../../services/workspaceStorage';
import { createSeedData } from '../seed';
import { addScenarioTestCase, createProject } from '../scenario';
import type { Project, ProjectMode, ScenarioTestCase } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

// Feature: phase4-scenario-testing, Property 7: For every valid list of ScenarioTestCase (including functionName, and jiraKey both present and absent) in a valid state, deserialize(serialize(state)) equals the state.
// **Validates: Requirements 2.12, 11.1, 11.7**

const NUM_RUNS = 100;

const isoArb = fc
  .integer({ min: Date.UTC(2024, 0, 1), max: Date.UTC(2027, 11, 31) })
  .map((t) => new Date(t).toISOString());

const nonBlankArb = fc
  .string({ minLength: 1, maxLength: 30 })
  .filter((s) => s.trim().length > 0);

// Jira key matching /^[A-Z][A-Z0-9_]+-\d+$/.
const jiraKeyArb = fc
  .tuple(
    fc.constantFrom(...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')),
    fc.array(fc.constantFrom(...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_'.split('')), { minLength: 1, maxLength: 10 }),
    fc.nat({ max: 99999 }),
  )
  .map(([first, rest, n]) => `${first}${rest.join('')}-${n}`);

const modeArb = fc.constantFrom<ProjectMode>('manual', 'ai');

const projectArb = (id: string): fc.Arbitrary<Project> =>
  fc
    .record({
      title: nonBlankArb,
      productId: fc.constantFrom('brimo', 'qita'),
      mode: modeArb,
      frd: nonBlankArb,
      trd: fc.option(nonBlankArb, { nil: null }),
      folder: fc.option(fc.constantFrom('https://confluence.bri.co.id/pages/viewpage.action?pageId=123'), { nil: null }),
      status: fc.constantFrom<Project['status']>('Draft', 'Approved', 'Completed'),
      createdAt: isoArb,
    })
    .map((r) => ({
      id,
      title: r.title,
      productId: r.productId,
      mode: r.mode,
      frdText: r.mode === 'ai' ? r.frd : null,
      trdText: r.mode === 'ai' ? r.trd : null,
      confluenceFolderUrl: r.folder,
      status: r.status,
      createdAt: r.createdAt,
    }));

const testCaseArb = (id: string, projectId: string, order: number, withJira: boolean): fc.Arbitrary<ScenarioTestCase> =>
  fc
    .record({
      jiraKey: jiraKeyArb,
      functionName: nonBlankArb,
      name: nonBlankArb,
      testData: fc.string({ maxLength: 30 }),
      steps: fc.array(nonBlankArb, { minLength: 1, maxLength: 4 }),
      expectedResult: nonBlankArb,
    })
    .map(({ jiraKey, ...rest }) => {
      const tc: ScenarioTestCase = { id, projectId, order, ...rest };
      if (withJira) tc.jiraKey = jiraKey; // omitted, never undefined
      return tc;
    });

// A valid state with 1..3 projects and 0..4 test cases each, jiraKey present on some and absent on others.
const stateArb: fc.Arbitrary<AppState> = fc
  .array(fc.array(fc.boolean(), { maxLength: 4 }), { minLength: 1, maxLength: 3 })
  .chain((layout) => {
    const projectArbs = layout.map((_, i) => projectArb(`PRJ-${i}`));
    const tcArbs: fc.Arbitrary<ScenarioTestCase>[] = [];
    layout.forEach((flags, i) => {
      flags.forEach((withJira, j) => tcArbs.push(testCaseArb(`STC-${i}-${j}`, `PRJ-${i}`, j + 1, withJira)));
    });
    return fc.tuple(fc.tuple(...projectArbs), tcArbs.length === 0 ? fc.constant([] as ScenarioTestCase[]) : fc.tuple(...tcArbs));
  })
  .map(([projects, testCases]) => ({
    ...createSeedData(new Date(Date.UTC(2025, 0, 1))),
    projects: [...projects],
    scenarioTestCases: [...testCases],
  }));

describe('Property 7: Test-case round-trip', () => {
  it('deserialize(serialize(state)) equals the state', () => {
    fc.assert(
      fc.property(stateArb, (state) => {
        const restored = deserialize(serialize(state));
        expect(restored).not.toBeNull();
        expect(restored).toStrictEqual(state);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('round-trips test cases created through addScenarioTestCase, with and without jiraKey', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            // Requirement 88.1: input baru berupa link Jira (addScenarioTestCase menolak kunci saja).
            jiraKey: fc.oneof(fc.constant(''), jiraKeyArb.map((k) => `https://jira.bri.co.id/browse/${k}`)),
            functionName: nonBlankArb,
            name: nonBlankArb,
            testData: fc.string({ maxLength: 20 }),
            steps: fc.array(nonBlankArb, { minLength: 1, maxLength: 3 }),
            expectedResult: nonBlankArb,
          }),
          { maxLength: 5 },
        ),
        (inputs) => {
          const now = new Date(Date.UTC(2025, 0, 1));
          let state: AppState = createSeedData(now);
          const created = createProject(
            state,
            { title: 'P', productId: 'brimo', mode: 'manual', frdText: '', trdText: '', confluenceFolderUrl: '' },
            now,
            { counter: 1, now: now.getTime() },
          );
          if (!created.result.ok) throw new Error('project creation failed');
          state = created.state;
          const projectId = created.result.value.id;
          inputs.forEach((input, i) => {
            const r = addScenarioTestCase(state, projectId, input, { counter: 100 + i, now: now.getTime() });
            if (!r.result.ok) throw new Error('add failed');
            state = r.state;
          });
          expect(state.scenarioTestCases).toHaveLength(inputs.length);
          const restored = deserialize(serialize(state));
          expect(restored).not.toBeNull();
          expect(restored).toStrictEqual(state);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});
