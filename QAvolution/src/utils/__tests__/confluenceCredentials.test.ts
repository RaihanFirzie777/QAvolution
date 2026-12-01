import {
  CONFLUENCE_KEY_PREFIX,
  CREDENTIAL_MESSAGES,
  createConfluenceCredentials,
  credentialKey,
  type SecureStoreLike,
} from '../confluenceCredentials';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

function makeFakeStore() {
  const data = new Map<string, string>();
  const calls: string[] = [];
  const store: SecureStoreLike = {
    async getItemAsync(key) {
      calls.push(`get:${key}`);
      return data.has(key) ? (data.get(key) as string) : null;
    },
    async setItemAsync(key, value) {
      calls.push(`set:${key}`);
      data.set(key, value);
    },
    async deleteItemAsync(key) {
      calls.push(`delete:${key}`);
      data.delete(key);
    },
  };
  return { store, data, calls };
}

describe('confluenceCredentials examples', () => {
  it('builds the exact key for a PN', () => {
    expect(credentialKey('90187245')).toBe('qavolution.confluence.token.90187245');
    expect(CONFLUENCE_KEY_PREFIX).toBe('qavolution.confluence.token.');
  });

  it('stores JSON {token} trimmed under the PN key', async () => {
    const { store, data } = makeFakeStore();
    const creds = createConfluenceCredentials(store);
    expect(await creds.save('90187245', { token: '  abc  ' })).toEqual({ ok: true });
    expect(data.get('qavolution.confluence.token.90187245')).toBe(JSON.stringify({ token: 'abc' }));
    expect(await creds.load('90187245')).toEqual({ token: 'abc' });
  });

  it('rejects a blank token with the exact message and no store call', async () => {
    const { store, calls } = makeFakeStore();
    const creds = createConfluenceCredentials(store);
    expect(await creds.save('90187245', { token: '   ' })).toEqual({
      ok: false,
      message: CREDENTIAL_MESSAGES.tokenBlank,
    });
    expect(CREDENTIAL_MESSAGES.tokenBlank).toBe('Token Confluence wajib diisi');
    expect(calls).toEqual([]);
  });

  it.each(['90/187', '9018 7245', 'a@b', ''])('rejects PN %p with no store call', async (pn) => {
    const { store, calls } = makeFakeStore();
    const creds = createConfluenceCredentials(store);
    expect(await creds.save(pn, { token: 't' })).toEqual({
      ok: false,
      message: CREDENTIAL_MESSAGES.pnInvalid,
    });
    expect(await creds.load(pn)).toBeNull();
    await creds.clear(pn);
    expect(calls).toEqual([]);
  });

  it('loads null for missing key, bad JSON and wrong shape', async () => {
    const { store, data } = makeFakeStore();
    const creds = createConfluenceCredentials(store);
    expect(await creds.load('1')).toBeNull();
    data.set(credentialKey('1') as string, '{not json');
    expect(await creds.load('1')).toBeNull();
    data.set(credentialKey('1') as string, JSON.stringify({ token: 5 }));
    expect(await creds.load('1')).toBeNull();
    data.set(credentialKey('1') as string, JSON.stringify({ token: '' }));
    expect(await creds.load('1')).toBeNull();
    data.set(credentialKey('1') as string, JSON.stringify(['x']));
    expect(await creds.load('1')).toBeNull();
  });

  it('returns saveFailed when setItemAsync throws, without leaking the token', async () => {
    const { store } = makeFakeStore();
    store.setItemAsync = async () => {
      throw new Error('boom secret-token');
    };
    const creds = createConfluenceCredentials(store);
    const result = await creds.save('1', { token: 'secret-token' });
    expect(result).toEqual({ ok: false, message: CREDENTIAL_MESSAGES.saveFailed });
    expect(JSON.stringify(result)).not.toContain('secret-token');
  });

  it('load returns null and clear swallows errors from the store', async () => {
    const { store } = makeFakeStore();
    store.getItemAsync = async () => {
      throw new Error('x');
    };
    store.deleteItemAsync = async () => {
      throw new Error('x');
    };
    const creds = createConfluenceCredentials(store);
    expect(await creds.load('1')).toBeNull();
    await expect(creds.clear('1')).resolves.toBeUndefined();
  });

  it('clear of one PN keeps another', async () => {
    const { store, calls } = makeFakeStore();
    const creds = createConfluenceCredentials(store);
    await creds.save('1', { token: 'a' });
    await creds.save('2', { token: 'b' });
    await creds.clear('1');
    expect(await creds.load('1')).toBeNull();
    expect(await creds.load('2')).toEqual({ token: 'b' });
    expect(calls).toContain('delete:qavolution.confluence.token.1');
    expect(calls).not.toContain('delete:qavolution.confluence.token.2');
  });
});
