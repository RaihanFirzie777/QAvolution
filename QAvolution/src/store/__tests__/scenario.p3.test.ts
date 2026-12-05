import fc from 'fast-check';
import { setProjectStatus } from '../scenario';
import { STATE_VERSION } from '../seed';
import type { Project, ProjectStatus } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

const STATUSES: ProjectStatus[] = ['Draft', 'Approved', 'Completed'];

const statusArb = fc.constantFrom<ProjectStatus>(...STATUSES);
const modeArb = fc.constantFrom<'manual' | 'ai'>('manual', 'ai');

function projectOf(id: string, status: ProjectStatus, mode: 'manual' | 'ai'): Project {
  return {
    id,
    title: `Project ${id}`,
    productId: 'brimo',
    mode,
    frdText: mode === 'ai' ? 'FRD' : null,
    trdText: null,
    confluenceFolderUrl: null,
    status,
    createdAt: '2025-01-01T00:00:00.000Z',
  };
}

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

const ALLOWED = new Set(['Draft>Approved', 'Approved>Completed']);

describe('Property 3: Status-transition guard', () => {
  // Feature: phase4-scenario-testing, Property 3: Status-transition guard
  // **Validates: Requirements 1.14, 4.3**
  it('succeeds exactly for Draft->Approved and Approved->Completed, otherwise returns the identical state', () => {
    fc.assert(
      fc.property(
        statusArb,
        statusArb,
        modeArb,
        fc.integer({ min: 0, max: 3 }),
        (from, to, mode, extra) => {
          const others = Array.from({ length: extra }, (_, i) => projectOf(`OTHER${i}`, 'Draft', 'manual'));
          const target = projectOf('PRJ-T', from, mode);
          const state = stateWith([...others, target]);

          const out = setProjectStatus(state, target.id, to);

          if (ALLOWED.has(`${from}>${to}`)) {
            expect(out.result.ok).toBe(true);
            expect(out.state).not.toBe(state);
            expect(out.state.projects.find((p) => p.id === target.id)!.status).toBe(to);
            for (const o of others) {
              expect(out.state.projects.find((p) => p.id === o.id)).toBe(o);
            }
          } else {
            expect(out.result.ok).toBe(false);
            expect(out.state).toBe(state);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('covers every (from, to) pair in ProjectStatus²', () => {
    for (const from of STATUSES) {
      for (const to of STATUSES) {
        const state = stateWith([projectOf('PRJ-T', from, 'manual')]);
        const out = setProjectStatus(state, 'PRJ-T', to);
        if (ALLOWED.has(`${from}>${to}`)) {
          expect(out.result.ok).toBe(true);
        } else {
          expect(out.result.ok).toBe(false);
          expect(out.state).toBe(state);
        }
      }
    }
  });
});
