import {
  activeTestCase,
  applyProgressAction,
  progressLabel,
  type ProgressState,
} from '../progress';

function makeState(overrides: Partial<ProgressState> = {}): ProgressState {
  const testCaseIds = ['tc-1', 'tc-2', 'tc-3'];
  return {
    projectId: 'proj-1',
    revision: 0,
    index: 0,
    total: testCaseIds.length,
    testCaseIds,
    done: [],
    runDevice: null,
    sensitiveWarningShown: false,
    updatedAt: '2025-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('applyProgressAction DONE', () => {
  it('marks the active test case done and moves to the next one', () => {
    const next = applyProgressAction(makeState(), { type: 'DONE' });
    expect(next.done).toEqual(['tc-1']);
    expect(next.index).toBe(1);
  });

  it('does not move past the last test case', () => {
    const last = makeState({ index: 2 });
    const next = applyProgressAction(last, { type: 'DONE' });
    expect(next.index).toBe(2);
    expect(next.done).toEqual(['tc-3']);
  });

  it('is idempotent for an id already in done', () => {
    const once = applyProgressAction(makeState({ index: 0, done: ['tc-1'] }), { type: 'DONE' });
    const again = applyProgressAction(makeState({ index: 0, done: ['tc-1'] }), { type: 'DONE' });
    expect(again.done).toEqual(once.done);
    expect(once.done).toEqual(['tc-1']);
  });

  it('keeps done in testCaseIds order', () => {
    const next = applyProgressAction(makeState({ index: 2, done: ['tc-1'] }), { type: 'DONE' });
    expect(next.done).toEqual(['tc-1', 'tc-3']);
  });
});

describe('applyProgressAction BACK', () => {
  it('moves back one step and leaves done unchanged', () => {
    const next = applyProgressAction(makeState({ index: 2, done: ['tc-1'] }), { type: 'BACK' });
    expect(next.index).toBe(1);
    expect(next.done).toEqual(['tc-1']);
  });

  it('does not go below index 0', () => {
    const next = applyProgressAction(makeState({ index: 0 }), { type: 'BACK' });
    expect(next.index).toBe(0);
  });
});

describe('progressLabel and activeTestCase', () => {
  it('formats the label as x/N', () => {
    expect(progressLabel(makeState({ done: ['tc-1'] }))).toBe('1/3');
    expect(progressLabel(makeState())).toBe('0/3');
  });

  it('returns the active test case id, or null when index is out of range', () => {
    expect(activeTestCase(makeState({ index: 1 }))).toBe('tc-2');
    expect(activeTestCase(makeState({ index: 5 }))).toBeNull();
  });
});
