import {
  COOLDOWN_MS,
  MAX_FAILURES,
  createAttemptStore,
  emptyAttempts,
  isBlocked,
  recordFailure,
  recordSuccess,
  remainingMs,
  type AttemptState,
  type MetaStoreLike,
} from '../verifyAttempts';

function makeFakeStorage() {
  const data = new Map<string, string>();
  const calls: string[] = [];
  const storage: MetaStoreLike = {
    async getItem(key) {
      calls.push(`get:${key}`);
      return data.has(key) ? (data.get(key) as string) : null;
    },
    async setItem(key, value) {
      calls.push(`set:${key}`);
      data.set(key, value);
    },
    async removeItem(key) {
      calls.push(`remove:${key}`);
      data.delete(key);
    },
  };
  return { storage, data, calls };
}

const KEY_1 = 'qavolution.confluence.attempts.10001';
const KEY_2 = 'qavolution.confluence.attempts.10002';

describe('verifyAttempts constants', () => {
  it('uses 3 failures and a 5-minute cool-down (D2)', () => {
    expect(MAX_FAILURES).toBe(3);
    expect(COOLDOWN_MS).toBe(5 * 60 * 1000);
  });
});

describe('recordFailure / isBlocked', () => {
  it('does not block after 2 failures', () => {
    const s1 = recordFailure(emptyAttempts(), 1000);
    const s2 = recordFailure(s1, 2000);
    expect(s2).toEqual({ failures: 2, blockedUntil: null });
    expect(isBlocked(s2, 2000)).toBe(false);
    expect(remainingMs(s2, 2000)).toBe(0);
  });

  it('blocks on the 3rd failure for exactly the cool-down and resets the count', () => {
    let s = emptyAttempts();
    s = recordFailure(s, 1000);
    s = recordFailure(s, 2000);
    s = recordFailure(s, 3000);
    expect(s).toEqual({ failures: 0, blockedUntil: 3000 + COOLDOWN_MS });
    expect(isBlocked(s, 3000)).toBe(true);
    expect(remainingMs(s, 3000)).toBe(COOLDOWN_MS);
  });

  it('stays blocked just before blockedUntil and is free exactly at blockedUntil', () => {
    const s = recordFailure(recordFailure(recordFailure(emptyAttempts(), 0), 0), 0);
    const until = s.blockedUntil as number;
    expect(isBlocked(s, until - 1)).toBe(true);
    expect(remainingMs(s, until - 1)).toBe(1);
    expect(isBlocked(s, until)).toBe(false);
    expect(remainingMs(s, until)).toBe(0);
  });

  it('returns the state unchanged while blocked', () => {
    const blocked = recordFailure(recordFailure(recordFailure(emptyAttempts(), 0), 0), 0);
    const after = recordFailure(blocked, COOLDOWN_MS - 1);
    expect(after).toBe(blocked);
  });

  it('starts a fresh window after the cool-down has passed', () => {
    const blocked = recordFailure(recordFailure(recordFailure(emptyAttempts(), 0), 0), 0);
    const next = recordFailure(blocked, COOLDOWN_MS);
    expect(next).toEqual({ failures: 1, blockedUntil: null });
  });
});

describe('recordSuccess', () => {
  it('resets the state to empty', () => {
    const s = recordFailure(recordFailure(emptyAttempts(), 0), 0);
    expect(recordSuccess(s)).toEqual(emptyAttempts());
  });

  it('clears an active block', () => {
    const blocked = recordFailure(recordFailure(recordFailure(emptyAttempts(), 0), 0), 0);
    expect(isBlocked(recordSuccess(blocked), 1)).toBe(false);
    expect(recordSuccess(blocked)).toEqual({ failures: 0, blockedUntil: null });
  });

  it('lets two more failures pass after a success', () => {
    let s = recordFailure(recordFailure(emptyAttempts(), 0), 0);
    s = recordSuccess(s);
    s = recordFailure(s, 10);
    s = recordFailure(s, 20);
    expect(isBlocked(s, 20)).toBe(false);
  });
});

describe('createAttemptStore', () => {
  it('round-trips a state and persists only failures and blockedUntil', async () => {
    const { storage, data } = makeFakeStorage();
    const store = createAttemptStore(storage);
    const s: AttemptState = { failures: 2, blockedUntil: null };
    await store.save('10001', s);
    expect(JSON.parse(data.get(KEY_1) as string)).toEqual({ failures: 2, blockedUntil: null });
    expect(await store.load('10001')).toEqual(s);
  });

  it('keeps Personal Numbers independent', async () => {
    const { storage } = makeFakeStorage();
    const store = createAttemptStore(storage);
    const blocked = recordFailure(recordFailure(recordFailure(emptyAttempts(), 0), 0), 0);
    await store.save('10001', blocked);
    expect(await store.load('10001')).toEqual(blocked);
    expect(await store.load('10002')).toEqual(emptyAttempts());
  });

  it('returns an empty state when nothing is stored', async () => {
    const { storage } = makeFakeStorage();
    expect(await createAttemptStore(storage).load('10001')).toEqual(emptyAttempts());
  });

  it('returns an empty state for corrupt JSON', async () => {
    const { storage, data } = makeFakeStorage();
    data.set(KEY_1, '{not json');
    expect(await createAttemptStore(storage).load('10001')).toEqual(emptyAttempts());
  });

  it('returns an empty state for a wrong shape', async () => {
    const { storage, data } = makeFakeStorage();
    const store = createAttemptStore(storage);
    data.set(KEY_1, JSON.stringify({ failures: 5, blockedUntil: null }));
    expect(await store.load('10001')).toEqual(emptyAttempts());
    data.set(KEY_1, JSON.stringify({ failures: 1, blockedUntil: 'soon' }));
    expect(await store.load('10001')).toEqual(emptyAttempts());
    data.set(KEY_1, JSON.stringify(null));
    expect(await store.load('10001')).toEqual(emptyAttempts());
  });

  it('drops unknown fields on load', async () => {
    const { storage, data } = makeFakeStorage();
    data.set(KEY_1, JSON.stringify({ failures: 1, blockedUntil: null, password: 'x' }));
    expect(await createAttemptStore(storage).load('10001')).toEqual({
      failures: 1,
      blockedUntil: null,
    });
  });

  it('reads and writes nothing for an invalid Personal Number', async () => {
    const { storage, data, calls } = makeFakeStorage();
    const store = createAttemptStore(storage);
    await store.save('bad pn', { failures: 1, blockedUntil: null });
    expect(await store.load('bad pn')).toEqual(emptyAttempts());
    expect(data.size).toBe(0);
    expect(calls).toEqual([]);
  });
});
