import type { EvidenceItem, RunTestCaseResult } from '../../../types/scenario';
import { removeEvidenceFromDraft } from '../draftEvidence';
import type { OutboxDraft } from '../outbox';
import { chooseInitialProgress, isRestorable } from '../progressRestore';
import type { ProgressState } from '../progress';

function ev(id: string, source?: 'manual' | 'overlay'): EvidenceItem {
  return {
    id,
    type: 'image',
    uri: `file:///docs/evidence/${id}.jpg`,
    testCaseId: 'tc1',
    device: 'Huawei',
    capturedAt: '2026-01-01T00:00:00.000Z',
    ...(source ? { source } : {}),
  } as EvidenceItem;
}

function draft(): OutboxDraft {
  const tc1: RunTestCaseResult = {
    scenarioTestCaseId: 'tc1',
    result: 'Pass',
    evidence: [ev('a', 'overlay'), ev('b', 'overlay'), ev('m')],
  };
  const tc2: RunTestCaseResult = { scenarioTestCaseId: 'tc2', result: null, evidence: [ev('c', 'overlay')] };
  return { tc1, tc2 };
}

describe('removeEvidenceFromDraft', () => {
  it('removes only the chosen evidence and keeps the result', () => {
    const before = draft();
    const next = removeEvidenceFromDraft(before, 'tc1', 'a');
    expect(next.tc1.evidence.map((e) => e.id)).toEqual(['b', 'm']);
    expect(next.tc1.result).toBe('Pass');
    expect(next.tc2).toBe(before.tc2);
  });

  it('does not mutate the input draft', () => {
    const before = draft();
    removeEvidenceFromDraft(before, 'tc1', 'a');
    expect(before.tc1.evidence.map((e) => e.id)).toEqual(['a', 'b', 'm']);
  });

  it('returns the same draft for an unknown test case or evidence id', () => {
    const before = draft();
    expect(removeEvidenceFromDraft(before, 'nope', 'a')).toBe(before);
    expect(removeEvidenceFromDraft(before, 'tc1', 'nope')).toBe(before);
    expect(removeEvidenceFromDraft(before, 'tc2', 'a')).toBe(before);
  });

  it('keeps a test case entry with an empty evidence list', () => {
    const next = removeEvidenceFromDraft(draft(), 'tc2', 'c');
    expect(next.tc2).toEqual({ scenarioTestCaseId: 'tc2', result: null, evidence: [] });
  });
});

function progress(overrides: Partial<ProgressState> = {}): ProgressState {
  return {
    projectId: 'p1',
    revision: 3,
    index: 2,
    total: 3,
    testCaseIds: ['tc1', 'tc2', 'tc3'],
    done: ['tc1', 'tc2'],
    runDevice: 'Huawei',
    sensitiveWarningShown: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('chooseInitialProgress', () => {
  const ids = ['tc1', 'tc2', 'tc3'];

  it('uses the in-memory progress carried from the previous overlay of the same run', () => {
    const carried = progress();
    expect(chooseInitialProgress(null, carried, 'p1', ids)).toBe(carried);
  });

  it('prefers the saved snapshot over the carried one', () => {
    const saved = progress({ revision: 5 });
    expect(chooseInitialProgress(saved, progress(), 'p1', ids)).toBe(saved);
  });

  it('ignores progress of another project or another test case list', () => {
    expect(chooseInitialProgress(null, progress({ projectId: 'p2' }), 'p1', ids)).toBeNull();
    expect(chooseInitialProgress(null, progress(), 'p1', ['tc1', 'tc2'])).toBeNull();
    expect(chooseInitialProgress(null, progress(), 'p1', ['tc1', 'tc3', 'tc2'])).toBeNull();
  });

  it('falls back to the carried progress when the saved one is for another project', () => {
    const carried = progress();
    expect(chooseInitialProgress(progress({ projectId: 'p9' }), carried, 'p1', ids)).toBe(carried);
  });

  it('returns null when nothing is available', () => {
    expect(chooseInitialProgress(null, null, 'p1', ids)).toBeNull();
  });

  it('isRestorable requires the same ids in the same order', () => {
    expect(isRestorable(progress(), 'p1', ids)).toBe(true);
    expect(isRestorable(progress(), 'p1', ['tc1', 'tc2', 'tcX'])).toBe(false);
  });
});
