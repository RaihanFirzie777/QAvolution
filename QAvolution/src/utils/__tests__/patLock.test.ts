import {
  CONFLUENCE_ATTEMPTS_PREFIX,
  CONFLUENCE_META_PREFIX,
  attemptsKey,
  deriveLockState,
  maskedHint,
  hasUsablePat,
  nextLockState,
  patMetaKey,
  type PatLockEvent,
} from '../patLock';

describe('hasUsablePat (Requirement 77)', () => {
  it('false bila tidak ada PAT tersimpan (credentials.load mengembalikan null)', () => {
    expect(hasUsablePat(null)).toBe(false);
    expect(hasUsablePat(undefined)).toBe(false);
  });

  it('false bila token kosong atau hanya spasi', () => {
    expect(hasUsablePat({ token: '' })).toBe(false);
    expect(hasUsablePat({ token: '   ' })).toBe(false);
  });

  it('true bila token berisi teks', () => {
    expect(hasUsablePat({ token: 'abc123' })).toBe(true);
  });
});

describe('nextLockState transition table', () => {
  const saved: PatLockEvent = { type: 'saved' };
  const replaced: PatLockEvent = { type: 'replaced' };
  const deleted: PatLockEvent = { type: 'deleted' };
  const expired: PatLockEvent = { type: 'expired' };

  it('missing: saved and replaced lock the PAT', () => {
    expect(nextLockState('missing', saved)).toBe('locked');
    expect(nextLockState('missing', replaced)).toBe('locked');
  });

  it('missing: deleted and expired stay missing', () => {
    expect(nextLockState('missing', deleted)).toBe('missing');
    expect(nextLockState('missing', expired)).toBe('missing');
  });

  it('locked: saved and replaced stay locked', () => {
    expect(nextLockState('locked', saved)).toBe('locked');
    expect(nextLockState('locked', replaced)).toBe('locked');
  });

  it('locked: deleted removes the PAT and expired marks it expired', () => {
    expect(nextLockState('locked', deleted)).toBe('missing');
    expect(nextLockState('locked', expired)).toBe('expired');
  });

  it('expired: saved and replaced lock the new PAT', () => {
    expect(nextLockState('expired', saved)).toBe('locked');
    expect(nextLockState('expired', replaced)).toBe('locked');
  });

  it('expired: deleted removes the PAT and expired stays expired', () => {
    expect(nextLockState('expired', deleted)).toBe('missing');
    expect(nextLockState('expired', expired)).toBe('expired');
  });
});

describe('deriveLockState', () => {
  it('returns missing when there is no PAT, whatever the metadata', () => {
    expect(deriveLockState(false, null)).toBe('missing');
    expect(deriveLockState(false, { expired: false })).toBe('missing');
    expect(deriveLockState(false, { expired: true })).toBe('missing');
  });

  it('returns locked for a PAT without metadata (Phase 4 PAT)', () => {
    expect(deriveLockState(true, null)).toBe('locked');
  });

  it('returns locked for a PAT whose metadata is not expired', () => {
    expect(deriveLockState(true, { expired: false })).toBe('locked');
  });

  it('returns expired for a PAT whose metadata is expired', () => {
    expect(deriveLockState(true, { expired: true })).toBe('expired');
  });
});

describe('maskedHint', () => {
  it('shows only the last 4 characters of a long token', () => {
    expect(maskedHint('abcdefghijkl')).toBe('••••••••ijkl');
  });

  it('never reveals a 4-character token in full', () => {
    expect(maskedHint('abcd')).toBe('••••••••');
  });

  it('returns an empty string for an empty token', () => {
    expect(maskedHint('')).toBe('');
  });
});

describe('key functions', () => {
  it('builds metadata and attempts keys for a valid Personal Number', () => {
    expect(patMetaKey('12345.ab-C_9')).toBe(`${CONFLUENCE_META_PREFIX}12345.ab-C_9`);
    expect(attemptsKey('12345.ab-C_9')).toBe(`${CONFLUENCE_ATTEMPTS_PREFIX}12345.ab-C_9`);
    expect(CONFLUENCE_META_PREFIX).toBe('qavolution.confluence.meta.');
    expect(CONFLUENCE_ATTEMPTS_PREFIX).toBe('qavolution.confluence.attempts.');
  });

  it.each(['', 'a b', 'a/b', '../x', 'ä1', 'a\u0000b', 'a:b'])(
    'returns null for invalid Personal Number %j',
    (pn) => {
      expect(patMetaKey(pn)).toBeNull();
      expect(attemptsKey(pn)).toBeNull();
    },
  );
});
