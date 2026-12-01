import { deriveLockState, patMetaKey } from '../patLock';
import {
  CONFLUENCE_KEY_PREFIX,
  CREDENTIAL_MESSAGES,
  createConfluenceCredentials,
  type MetaStoreLike,
  type SecureStoreLike,
} from '../confluenceCredentials';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

// In-memory SecureStore fake. failWrites makes set and delete reject.
function makeSecure() {
  const data = new Map<string, string>();
  const state = { failWrites: false };
  const store: SecureStoreLike = {
    async getItemAsync(key) {
      return data.has(key) ? (data.get(key) as string) : null;
    },
    async setItemAsync(key, value) {
      if (state.failWrites) throw new Error('secure write rejected');
      data.set(key, value);
    },
    async deleteItemAsync(key) {
      if (state.failWrites) throw new Error('secure delete rejected');
      data.delete(key);
    },
  };
  return { store, data, state };
}

// In-memory AsyncStorage fake for metadata. failWrites makes set and remove reject.
function makeMeta() {
  const data = new Map<string, string>();
  const state = { failWrites: false, failReads: false };
  const store: MetaStoreLike = {
    async getItem(key) {
      if (state.failReads) throw new Error('meta read rejected');
      return data.has(key) ? (data.get(key) as string) : null;
    },
    async setItem(key, value) {
      if (state.failWrites) throw new Error('meta write rejected');
      data.set(key, value);
    },
    async removeItem(key) {
      if (state.failWrites) throw new Error('meta remove rejected');
      data.delete(key);
    },
  };
  return { store, data, state };
}

const PN = '90187245';
const TOKEN = 'pat-example-token-123';
const TOKEN_KEY = CONFLUENCE_KEY_PREFIX + PN;
const META_KEY = 'qavolution.confluence.meta.90187245';

describe('confluenceCredentials metadata examples', () => {
  it('uses the expected metadata key for a Personal Number', () => {
    expect(patMetaKey(PN)).toBe(META_KEY);
  });

  it('round-trips save, markLocked and loadMeta, and keeps the token out of metadata', async () => {
    const sec = makeSecure();
    const meta = makeMeta();
    const creds = createConfluenceCredentials(sec.store, meta.store);
    expect(await creds.save(PN, { token: TOKEN })).toEqual({ ok: true });
    await creds.markLocked(PN, 1000);
    expect(await creds.loadMeta(PN)).toEqual({ lockedAt: 1000, lastVerifiedAt: 1000, expired: false });
    expect(meta.data.get(META_KEY)).toBe(
      JSON.stringify({ lockedAt: 1000, lastVerifiedAt: 1000, expired: false }),
    );
    expect(meta.data.get(META_KEY)).not.toContain(TOKEN);
    expect(await creds.load(PN)).toEqual({ token: TOKEN });
    expect(deriveLockState(true, await creds.loadMeta(PN))).toBe('locked');
  });

  it('markVerified updates lastVerifiedAt and keeps lockedAt', async () => {
    const meta = makeMeta();
    const creds = createConfluenceCredentials(makeSecure().store, meta.store);
    await creds.markLocked(PN, 1000);
    await creds.markVerified(PN, 2000);
    expect(await creds.loadMeta(PN)).toEqual({ lockedAt: 1000, lastVerifiedAt: 2000, expired: false });
  });

  it('markVerified without prior metadata starts lockedAt at the given time', async () => {
    const creds = createConfluenceCredentials(makeSecure().store, makeMeta().store);
    await creds.markVerified(PN, 2000);
    expect(await creds.loadMeta(PN)).toEqual({ lockedAt: 2000, lastVerifiedAt: 2000, expired: false });
  });

  it('markExpired sets the expired flag and keeps the stored token', async () => {
    const sec = makeSecure();
    const creds = createConfluenceCredentials(sec.store, makeMeta().store);
    await creds.save(PN, { token: TOKEN });
    await creds.markLocked(PN, 1000);
    await creds.markExpired(PN);
    const meta = await creds.loadMeta(PN);
    expect(meta).toEqual({ lockedAt: 1000, lastVerifiedAt: 1000, expired: true });
    expect(deriveLockState(true, meta)).toBe('expired');
    expect(await creds.load(PN)).toEqual({ token: TOKEN });
  });

  it('markExpired without prior metadata records lockedAt 0 and no verification time', async () => {
    const creds = createConfluenceCredentials(makeSecure().store, makeMeta().store);
    await creds.markExpired(PN);
    expect(await creds.loadMeta(PN)).toEqual({ lockedAt: 0, lastVerifiedAt: null, expired: true });
  });

  it('clear removes the token and the metadata', async () => {
    const sec = makeSecure();
    const meta = makeMeta();
    const creds = createConfluenceCredentials(sec.store, meta.store);
    await creds.save(PN, { token: TOKEN });
    await creds.markLocked(PN, 1000);
    await creds.clear(PN);
    expect(await creds.load(PN)).toBeNull();
    expect(await creds.loadMeta(PN)).toBeNull();
    expect(sec.data.has(TOKEN_KEY)).toBe(false);
    expect(meta.data.has(META_KEY)).toBe(false);
    expect(sec.data.size).toBe(0);
    expect(meta.data.size).toBe(0);
  });

  it('clear resolves even when the metadata store fails, and still removes the token', async () => {
    const sec = makeSecure();
    const meta = makeMeta();
    const creds = createConfluenceCredentials(sec.store, meta.store);
    await creds.save(PN, { token: TOKEN });
    await creds.markLocked(PN, 1000);
    meta.state.failWrites = true;
    await expect(creds.clear(PN)).resolves.toBeUndefined();
    expect(await creds.load(PN)).toBeNull();
  });

  it('a failed save returns saveFailed without the token and leaves no metadata', async () => {
    const sec = makeSecure();
    const meta = makeMeta();
    const creds = createConfluenceCredentials(sec.store, meta.store);
    sec.state.failWrites = true;
    const result = await creds.save(PN, { token: TOKEN });
    expect(result).toEqual({ ok: false, message: CREDENTIAL_MESSAGES.saveFailed });
    expect(JSON.stringify(result)).not.toContain(TOKEN);
    expect(meta.data.size).toBe(0);
    expect(await creds.loadMeta(PN)).toBeNull();
  });

  it('a blank token is rejected and writes no metadata', async () => {
    const meta = makeMeta();
    const creds = createConfluenceCredentials(makeSecure().store, meta.store);
    expect(await creds.save(PN, { token: '   ' })).toEqual({
      ok: false,
      message: CREDENTIAL_MESSAGES.tokenBlank,
    });
    expect(meta.data.size).toBe(0);
  });

  it('a Phase 4 PAT without metadata loads normally and derives locked', async () => {
    const sec = makeSecure();
    const creds = createConfluenceCredentials(sec.store, makeMeta().store);
    sec.data.set(TOKEN_KEY, JSON.stringify({ token: TOKEN }));
    expect(await creds.loadMeta(PN)).toBeNull();
    expect(deriveLockState(true, await creds.loadMeta(PN))).toBe('locked');
    expect(await creds.load(PN)).toEqual({ token: TOKEN });
  });

  it.each(['90/187', '9018 7245', 'a@b', ''])(
    'an invalid Personal Number %p writes no key to either store',
    async (pn) => {
      const sec = makeSecure();
      const meta = makeMeta();
      const creds = createConfluenceCredentials(sec.store, meta.store);
      expect((await creds.save(pn, { token: TOKEN })).ok).toBe(false);
      await creds.markLocked(pn, 1000);
      await creds.markVerified(pn, 2000);
      await creds.markExpired(pn);
      await creds.clear(pn);
      expect(await creds.loadMeta(pn)).toBeNull();
      expect(sec.data.size).toBe(0);
      expect(meta.data.size).toBe(0);
    },
  );

  it.each([
    ['not JSON', '{bad'],
    ['JSON null', 'null'],
    ['JSON array', '[]'],
    ['lockedAt is a string', JSON.stringify({ lockedAt: '1', lastVerifiedAt: null, expired: false })],
    ['lockedAt is null', JSON.stringify({ lockedAt: null, lastVerifiedAt: null, expired: false })],
    ['lastVerifiedAt missing', JSON.stringify({ lockedAt: 1, expired: false })],
    ['lastVerifiedAt is a string', JSON.stringify({ lockedAt: 1, lastVerifiedAt: 'x', expired: false })],
    ['expired is not boolean', JSON.stringify({ lockedAt: 1, lastVerifiedAt: null, expired: 'no' })],
  ])('corrupt metadata (%s) loads as null', async (_label, raw) => {
    const meta = makeMeta();
    meta.data.set(META_KEY, raw);
    const creds = createConfluenceCredentials(makeSecure().store, meta.store);
    expect(await creds.loadMeta(PN)).toBeNull();
  });

  it('a metadata read failure loads as null', async () => {
    const meta = makeMeta();
    meta.state.failReads = true;
    const creds = createConfluenceCredentials(makeSecure().store, meta.store);
    expect(await creds.loadMeta(PN)).toBeNull();
  });

  it('without a metadata store the metadata methods are no-ops and the token behavior is unchanged', async () => {
    const sec = makeSecure();
    const creds = createConfluenceCredentials(sec.store);
    expect(await creds.save(PN, { token: TOKEN })).toEqual({ ok: true });
    await creds.markLocked(PN, 1000);
    await creds.markVerified(PN, 2000);
    await creds.markExpired(PN);
    expect(await creds.loadMeta(PN)).toBeNull();
    expect(deriveLockState(true, await creds.loadMeta(PN))).toBe('locked');
    expect(await creds.load(PN)).toEqual({ token: TOKEN });
    expect([...sec.data.keys()]).toEqual([TOKEN_KEY]);
    await creds.clear(PN);
    expect(await creds.load(PN)).toBeNull();
    expect(sec.data.size).toBe(0);
  });

  it('stores only the three metadata fields under the metadata key', async () => {
    const meta = makeMeta();
    const creds = createConfluenceCredentials(makeSecure().store, meta.store);
    await creds.markLocked(PN, 1000);
    await creds.markExpired(PN);
    expect([...meta.data.keys()]).toEqual([META_KEY]);
    const parsed = JSON.parse(meta.data.get(META_KEY) as string) as Record<string, unknown>;
    expect(Object.keys(parsed).sort()).toEqual(['expired', 'lastVerifiedAt', 'lockedAt']);
  });
});
