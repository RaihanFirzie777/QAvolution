import fc from 'fast-check';
import type { JiraUserHit } from '../../services/jiraClient';
import {
  assigneeSearchReducer,
  hitToAssignee,
  INITIAL_ASSIGNEE_SEARCH,
  type AssigneeSearchState,
} from '../assigneeSearch';

const ok = (value: JiraUserHit[]) => ({ ok: true as const, value });

describe('assigneeSearchReducer', () => {
  it('start: empty -> idle, short -> hint, long enough -> loading', () => {
    expect(assigneeSearchReducer(INITIAL_ASSIGNEE_SEARCH, { type: 'start', query: '  ', token: 1 }).status).toBe('idle');
    expect(assigneeSearchReducer(INITIAL_ASSIGNEE_SEARCH, { type: 'start', query: 'ab', token: 1 }).status).toBe('hint');
    expect(assigneeSearchReducer(INITIAL_ASSIGNEE_SEARCH, { type: 'start', query: 'abc', token: 1 }).status).toBe('loading');
  });

  it('result: hits -> results, [] -> empty, failure -> error with key', () => {
    const loading = assigneeSearchReducer(INITIAL_ASSIGNEE_SEARCH, { type: 'start', query: 'abc', token: 1 });
    const hits = [{ name: '12345', displayName: 'Budi' }];
    expect(assigneeSearchReducer(loading, { type: 'result', token: 1, result: ok(hits) })).toMatchObject({ status: 'results', hits });
    expect(assigneeSearchReducer(loading, { type: 'result', token: 1, result: ok([]) }).status).toBe('empty');
    const failed = assigneeSearchReducer(loading, {
      type: 'result',
      token: 1,
      result: { ok: false, error: { kind: 'http', status: 401, duplicateTitle: false }, message: 'x' },
    });
    expect(failed).toMatchObject({ status: 'error', errorKey: 'defect.error.pat' });
    const net = assigneeSearchReducer(loading, { type: 'result', token: 1, result: { ok: false, error: { kind: 'network' }, message: 'x' } });
    expect(net.errorKey).toBe('defect.error.network');
  });

  it('ignores stale results', () => {
    const loading = assigneeSearchReducer(INITIAL_ASSIGNEE_SEARCH, { type: 'start', query: 'abc', token: 2 });
    expect(assigneeSearchReducer(loading, { type: 'result', token: 1, result: ok([{ name: '1', displayName: 'A' }]) })).toBe(loading);
  });

  it('hitToAssignee uses displayName, falling back to name', () => {
    expect(hitToAssignee({ name: '123', displayName: 'Budi S' })).toEqual({ pn: '123', name: 'Budi S' });
    expect(hitToAssignee({ name: '123', displayName: ' ' })).toEqual({ pn: '123', name: '123' });
  });

  // Validates: Requirements 17.7, 17.8
  it('property: a result applies only when its token equals the last start token', () => {
    fc.assert(
      fc.property(fc.nat(50), fc.nat(50), fc.array(fc.record({ name: fc.string(), displayName: fc.string() }), { maxLength: 3 }), (t1, t2, hits) => {
        const s: AssigneeSearchState = assigneeSearchReducer(INITIAL_ASSIGNEE_SEARCH, { type: 'start', query: 'abcd', token: t1 });
        const next = assigneeSearchReducer(s, { type: 'result', token: t2, result: ok(hits) });
        if (t1 !== t2) return next === s;
        return next.status === (hits.length === 0 ? 'empty' : 'results');
      }),
      { numRuns: 100 },
    );
  });
});
