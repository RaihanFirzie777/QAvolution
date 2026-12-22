// Phase 10 task 25.3: tes murni dan properti untuk utils/defectTicketSession.
// **Validates: Requirements 24.3, 24.4, 24.6, 24.7**
import fc from 'fast-check';
import {
  addSessionKey,
  buildSessionJql,
  emptySession,
  isNewTask,
  removeSessionKey,
} from '../defectTicketSession';

const RUNS = { numRuns: 100 };
const KEY = /^[A-Z][A-Z0-9_]*-\d+$/;

const keyArb = fc
  .tuple(fc.stringMatching(/^[A-Z][A-Z0-9_]{0,5}$/), fc.integer({ min: 1, max: 99999 }))
  .map(([p, n]) => `${p}-${n}`);
const anyTextArb = fc.oneof(keyArb, fc.string({ maxLength: 12 }));

describe('buildSessionJql', () => {
  it('builds key in (...) ORDER BY created DESC', () => {
    expect(buildSessionJql(['BRIMO25-2', 'BRIMO25-1'])).toBe('key in (BRIMO25-2, BRIMO25-1) ORDER BY created DESC');
  });

  it('drops invalid keys and duplicates, and returns null when nothing is valid', () => {
    expect(buildSessionJql(['abc-1', 'A-1', 'A-1', 'x y', ') OR 1=1'])).toBe('key in (A-1) ORDER BY created DESC');
    expect(buildSessionJql([])).toBeNull();
    expect(buildSessionJql(['nope', ''])).toBeNull();
  });

  it('property: only valid keys appear, never null when a valid key exists', () => {
    fc.assert(
      fc.property(fc.array(anyTextArb, { maxLength: 15 }), (keys) => {
        const jql = buildSessionJql(keys);
        const valid = keys.filter((k) => KEY.test(k));
        if (valid.length === 0) {
          expect(jql).toBeNull();
          return;
        }
        expect(jql).not.toBeNull();
        const m = /^key in \((.*)\) ORDER BY created DESC$/.exec(jql as string);
        expect(m).not.toBeNull();
        const listed = (m as RegExpExecArray)[1].split(', ');
        expect(listed.every((k) => KEY.test(k))).toBe(true);
        expect(new Set(listed).size).toBe(listed.length);
        expect(new Set(listed)).toEqual(new Set(valid));
      }),
      RUNS,
    );
  });
});

describe('ticket session', () => {
  it('starts empty and treats the first Jira Task as not new', () => {
    const s = emptySession();
    expect(s).toEqual({ taskKey: null, keys: [] });
    expect(isNewTask(s, 'T-1')).toBe(false);
  });

  it('appends tickets for the same Jira Task and restarts for a different one', () => {
    let s = addSessionKey(emptySession(), 'T-1', 'D-1');
    s = addSessionKey(s, 'T-1', 'D-2');
    expect(s).toEqual({ taskKey: 'T-1', keys: ['D-1', 'D-2'] });
    expect(isNewTask(s, 'T-2')).toBe(true);
    expect(addSessionKey(s, 'T-2', 'D-3')).toEqual({ taskKey: 'T-2', keys: ['D-3'] });
  });

  it('removes a deleted ticket and keeps the Jira Task', () => {
    const s = removeSessionKey({ taskKey: 'T-1', keys: ['D-1', 'D-2'] }, 'D-1');
    expect(s).toEqual({ taskKey: 'T-1', keys: ['D-2'] });
    expect(removeSessionKey(s, 'D-9')).toEqual(s);
  });

  it('property: no duplicates, and a different Jira Task resets to the new ticket only', () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(keyArb, keyArb), { minLength: 1, maxLength: 20 }),
        (steps) => {
          let s = emptySession();
          for (const [task, key] of steps) {
            const before = s;
            s = addSessionKey(s, task, key);
            expect(new Set(s.keys).size).toBe(s.keys.length);
            expect(s.taskKey).toBe(task);
            expect(s.keys).toContain(key);
            if (before.taskKey !== task) expect(s.keys).toEqual([key]);
            else expect(s.keys.slice(0, before.keys.length)).toEqual(before.keys);
          }
        },
      ),
      RUNS,
    );
  });
});
