// Phase 7 task 2.7: unit tests for the delete lock (Req 15.1, 15.3) and the Draft-only
// test case delete rule (Req 14.1, 14.8). Pure functions, no mocks.

import {
  canDeleteTestCase,
  DELETE_LOCK_STEPS,
  isDeleteLocked,
  type DeleteLockStep,
} from '../deletion';
import type { ProjectStatus } from '../../types/scenario';

// Phase 13 Draft Redesign (Requirement 95.1): step review dihapus.
const STEPS: DeleteLockStep[] = ['new', 'editor', 'run'];
const LOCKED_STEPS: DeleteLockStep[] = ['run'];
const OPEN_STEPS: DeleteLockStep[] = ['new', 'editor'];

const PROJECT_ID = 'proj-1';
const OTHER_PROJECT_ID = 'proj-2';

describe('DELETE_LOCK_STEPS', () => {
  it('contains exactly run', () => {
    expect([...DELETE_LOCK_STEPS].sort()).toEqual(['run']);
  });
});

describe('isDeleteLocked', () => {
  it.each(STEPS)('step %s on the same project is locked only when the step is in DELETE_LOCK_STEPS', (step) => {
    const flow = { step, projectId: PROJECT_ID };
    expect(isDeleteLocked(flow, PROJECT_ID)).toBe(LOCKED_STEPS.includes(step));
  });

  it.each(STEPS)('step %s on a different project is never locked', (step) => {
    const flow = { step, projectId: PROJECT_ID };
    expect(isDeleteLocked(flow, OTHER_PROJECT_ID)).toBe(false);
  });

  it.each(LOCKED_STEPS)('step %s locks the matching project', (step) => {
    expect(isDeleteLocked({ step, projectId: PROJECT_ID }, PROJECT_ID)).toBe(true);
  });

  it.each(OPEN_STEPS)('step %s does not lock the matching project', (step) => {
    expect(isDeleteLocked({ step, projectId: PROJECT_ID }, PROJECT_ID)).toBe(false);
  });

  it('flow without a project id never locks any project', () => {
    for (const step of STEPS) {
      expect(isDeleteLocked({ step, projectId: null }, PROJECT_ID)).toBe(false);
    }
  });
});

describe('canDeleteTestCase', () => {
  const statuses: ProjectStatus[] = ['Draft', 'Approved', 'Completed'];

  it.each(statuses)('status %s', (status) => {
    expect(canDeleteTestCase({ status })).toBe(status === 'Draft');
  });
});
