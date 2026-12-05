import fc from 'fast-check';
import { deserialize, serialize } from '../../services/workspaceStorage';
import { STATE_VERSION } from '../seed';
import type { Project } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

const isoArb = fc
  .integer({ min: Date.UTC(2020, 0, 1), max: Date.UTC(2035, 0, 1) })
  .map((ms) => new Date(ms).toISOString());

const folderUrlArb = fc.option(fc.string({ maxLength: 60 }), { nil: null });
const nonBlankArb = fc
  .tuple(fc.string({ maxLength: 40 }), fc.constantFrom('a', 'Z', '1', 'é', '字'), fc.string({ maxLength: 40 }))
  .map(([a, c, b]) => `${a}${c}${b}`);

const baseArb = fc.record({
  id: fc.string({ minLength: 1, maxLength: 20 }),
  title: fc.string({ maxLength: 40 }),
  productId: fc.constantFrom('brimo', 'qita'),
  confluenceFolderUrl: folderUrlArb,
  status: fc.constantFrom('Draft' as const, 'Approved' as const, 'Completed' as const),
  createdAt: isoArb,
});

const manualProjectArb: fc.Arbitrary<Project> = baseArb.map((b) => ({
  ...b,
  mode: 'manual' as const,
  frdText: null,
  trdText: null,
}));

const aiProjectArb: fc.Arbitrary<Project> = fc
  .tuple(baseArb, nonBlankArb, fc.option(fc.string({ maxLength: 60 }), { nil: null }))
  .map(([b, frd, trd]) => ({ ...b, mode: 'ai' as const, frdText: frd, trdText: trd }));

const projectsArb = fc.array(fc.oneof(manualProjectArb, aiProjectArb), { minLength: 1, maxLength: 6 });

function stateWith(projects: Project[]): AppState {
  return {
    version: STATE_VERSION,
    activeProductId: null,
    requirements: [],
    testCases: [],
    evidence: [],
    activities: [],
    projects,
    scenarioTestCases: [],
    projectRuns: [],
    lastFolderUrlByProduct: {},
  };
}

describe('Property 1: Project round-trip per mode', () => {
  // Feature: phase4-scenario-testing, Property 1: Project round-trip per mode
  // **Validates: Requirements 1.6, 1.15, 11.1, 11.7**
  it('deserialize(serialize(state)) returns deep-equal projects for manual and ai modes', () => {
    fc.assert(
      fc.property(projectsArb, (projects) => {
        const restored = deserialize(serialize(stateWith(projects)));
        expect(restored).not.toBeNull();
        expect(restored!.projects).toEqual(projects);
      }),
      { numRuns: 100 },
    );
  });
});
