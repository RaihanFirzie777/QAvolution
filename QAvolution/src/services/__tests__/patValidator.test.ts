import { createConfluenceClient, type ClientResult, type ConfluenceClient, type FetchLike } from '../confluence';
import {
  createConfluenceCredentials,
  credentialKey,
  type ConfluenceCredentials,
  type MetaStoreLike,
  type SecureStoreLike,
} from '../../utils/confluenceCredentials';
import { patMetaKey } from '../../utils/patLock';
import { resolveConnectionBaseUrl, validateAndStorePat, type PatValidatorDeps } from '../patValidator';
import { CONFLUENCE_ALLOWED_HOST_SUFFIXES, CONFLUENCE_CONNECTION_TEST_URL } from '../../constants/config';

// Semua request lewat fake fetch. Tidak ada panggilan ke Confluence sungguhan.
const PN = 'PN.001';
const OLD_PAT = 'old-pat-9Zk4xQ';
const NEW_PAT = 'new-pat-7Hq2wR';
const NOW = 1_700_000_000_000;

type Reply = {
  status?: number;
  contentType?: string;
  body?: string;
  location?: string;
  throws?: 'network' | 'timeout';
};

type Call = { url: string; init: RequestInit };

function makeFetch(reply: Reply) {
  const calls: Call[] = [];
  const fetchImpl: FetchLike = (url, init) => {
    calls.push({ url, init: init ?? {} });
    if (reply.throws === 'network') {
      return Promise.reject(new TypeError('Network request failed'));
    }
    if (reply.throws === 'timeout') {
      // Respons tidak pernah datang; hanya abort dari timer timeout yang menyelesaikannya.
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })),
        );
      });
    }
    const headers: Record<string, string> = {};
    if (reply.contentType) headers['content-type'] = reply.contentType;
    if (reply.location) headers['location'] = reply.location;
    return Promise.resolve({
      status: reply.status ?? 200,
      type: 'basic',
      headers: { get: (n: string) => headers[n.toLowerCase()] ?? null },
      text: async () => reply.body ?? '',
    } as unknown as Response);
  };
  return { calls, fetchImpl };
}

function memorySecureStore(failSet = false) {
  const data = new Map<string, string>();
  const store: SecureStoreLike = {
    async getItemAsync(key) {
      return data.get(key) ?? null;
    },
    async setItemAsync(key, value) {
      if (failSet) throw new Error('keystore unavailable');
      data.set(key, value);
    },
    async deleteItemAsync(key) {
      data.delete(key);
    },
  };
  return { data, store };
}

function memoryMetaStore() {
  const data = new Map<string, string>();
  const meta: MetaStoreLike = {
    async getItem(key) {
      return data.get(key) ?? null;
    },
    async setItem(key, value) {
      data.set(key, value);
    },
    async removeItem(key) {
      data.delete(key);
    },
  };
  return { data, meta };
}

const OLD_META = JSON.stringify({ lockedAt: 1, lastVerifiedAt: 1, expired: false });

function setup(reply: Reply, opts: { failSet?: boolean; seedOld?: boolean } = {}) {
  const secure = memorySecureStore(opts.failSet);
  const metaStore = memoryMetaStore();
  if (opts.seedOld) {
    secure.data.set(credentialKey(PN)!, JSON.stringify({ token: OLD_PAT }));
    metaStore.data.set(patMetaKey(PN)!, OLD_META);
  }
  const real = createConfluenceCredentials(secure.store, metaStore.meta);
  const save = jest.fn(real.save);
  const markLocked = jest.fn(real.markLocked);
  const credentials: ConfluenceCredentials = { ...real, save, markLocked };
  const f = makeFetch(reply);
  const client = createConfluenceClient(
    { allowedHostSuffixes: ['.bri.co.id'] },
    f.fetchImpl,
    { requestMs: 20, videoUploadMs: 20 },
  );
  const deps: PatValidatorDeps = { client, credentials, now: () => NOW };
  return { deps, ...f, secure, metaStore, save, markLocked };
}

// Tanpa baseUrl, validator memakai CONFLUENCE_CONNECTION_TEST_URL (Requirement 18.7).
function run(deps: PatValidatorDeps, token: string, pn = PN) {
  return validateAndStorePat(deps, pn, token);
}

describe('validateAndStorePat: accepted PAT', () => {
  it('stores and locks the PAT when Confluence returns a named user', async () => {
    const t = setup({
      contentType: 'application/json',
      body: JSON.stringify({ type: 'known', displayName: 'Budi Santoso' }),
    });
    const result = await run(t.deps, NEW_PAT);

    expect(result).toEqual({
      ok: true,
      displayName: 'Budi Santoso',
      message: 'Terhubung sebagai Budi Santoso',
    });
    expect(JSON.parse(t.secure.data.get(credentialKey(PN)!)!)).toEqual({ token: NEW_PAT });
    expect(JSON.parse(t.metaStore.data.get(patMetaKey(PN)!)!)).toEqual({
      lockedAt: NOW,
      lastVerifiedAt: NOW,
      expired: false,
    });
  });

  it('accepts a non-anonymous user without a name and uses the anonymous-free message', async () => {
    const t = setup({
      contentType: 'application/json',
      body: JSON.stringify({ type: 'known', username: 'budi' }),
    });
    const result = await run(t.deps, NEW_PAT);

    expect(result).toEqual({ ok: true, displayName: null, message: 'Terhubung ke Confluence' });
    expect(t.save).toHaveBeenCalledTimes(1);
    expect(t.markLocked).toHaveBeenCalledWith(PN, NOW);
  });

  it('sends GET /rest/api/user/current with Bearer only, no cookie, redirect manual, before writing', async () => {
    const t = setup({
      contentType: 'application/json',
      body: JSON.stringify({ type: 'known', displayName: 'Budi' }),
    });
    await run(t.deps, NEW_PAT);

    expect(t.calls).toHaveLength(1);
    const [call] = t.calls;
    expect(call.url).toBe('https://confluence.bri.co.id/rest/api/user/current');
    expect(call.init.method).toBe('GET');
    expect(call.init.redirect).toBe('manual');
    const headers = call.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe(`Bearer ${NEW_PAT}`);
    expect(headers.Cookie).toBeUndefined();
  });
});

describe('validateAndStorePat: rejected PAT writes nothing', () => {
  const cases: Array<[string, Reply, string]> = [
    ['401', { status: 401, contentType: 'application/json', body: '{"message":"denied"}' }, 'PAT tidak valid atau ditolak Confluence'],
    ['403', { status: 403, contentType: 'application/json', body: '{"message":"denied"}' }, 'PAT tidak valid atau ditolak Confluence'],
    ['anonymous user', { contentType: 'application/json', body: '{"type":"anonymous"}' }, 'PAT tidak valid atau ditolak Confluence'],
    ['redirect', { status: 302, location: 'https://sso.bri.co.id/login' }, 'PAT tidak valid atau ditolak Confluence'],
    ['HTML page', { contentType: 'text/html; charset=utf-8', body: '<html><body>Login</body></html>' }, 'PAT tidak valid atau ditolak Confluence'],
    ['malformed JSON', { contentType: 'application/json', body: 'not json' }, 'PAT tidak valid atau ditolak Confluence'],
    ['network error', { throws: 'network' }, 'Tidak dapat menghubungi Confluence. Periksa koneksi/VPN Anda.'],
    ['timeout', { throws: 'timeout' }, 'Tidak dapat menghubungi Confluence. Periksa koneksi/VPN Anda.'],
  ];

  it.each(cases)('%s does not save, lock or touch storage', async (_label, reply, message) => {
    const t = setup(reply);
    const result = await run(t.deps, NEW_PAT);

    expect(result).toEqual({ ok: false, message });
    expect(t.save).not.toHaveBeenCalled();
    expect(t.markLocked).not.toHaveBeenCalled();
    expect(t.secure.data.size).toBe(0);
    expect(t.metaStore.data.size).toBe(0);
    expect(message).not.toContain(NEW_PAT);
  });

  it('keeps the old PAT and its metadata unchanged when a replacement is rejected', async () => {
    const t = setup(
      { status: 401, contentType: 'application/json', body: '{"message":"denied"}' },
      { seedOld: true },
    );
    const result = await run(t.deps, NEW_PAT);

    expect(result).toEqual({ ok: false, message: 'PAT tidak valid atau ditolak Confluence' });
    expect(t.secure.data.get(credentialKey(PN)!)).toBe(JSON.stringify({ token: OLD_PAT }));
    expect(t.metaStore.data.get(patMetaKey(PN)!)).toBe(OLD_META);
    expect(t.save).not.toHaveBeenCalled();
    expect(t.markLocked).not.toHaveBeenCalled();
  });
});

describe('validateAndStorePat: save failure', () => {
  it('reports the save failure and does not call markLocked', async () => {
    const t = setup(
      { contentType: 'application/json', body: JSON.stringify({ type: 'known', displayName: 'Budi' }) },
      { failSet: true },
    );
    const result = await run(t.deps, NEW_PAT);

    expect(t.save).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ ok: false, message: 'Token Confluence gagal disimpan' });
    expect(t.markLocked).not.toHaveBeenCalled();
    expect(t.metaStore.data.size).toBe(0);
    expect(t.secure.data.size).toBe(0);
  });
});

describe('validateAndStorePat: input checks before any request', () => {
  it.each(['', '   ', '\t\n'])('blank token %j is rejected without a request', async (token) => {
    const t = setup({ contentType: 'application/json', body: '{}' });
    const result = await run(t.deps, token);

    expect(result).toEqual({ ok: false, message: 'Token Confluence wajib diisi' });
    expect(t.calls).toHaveLength(0);
    expect(t.save).not.toHaveBeenCalled();
  });

  it('rejects a Personal Number with characters outside A-Z a-z 0-9 . - _ without a request', async () => {
    const t = setup({ contentType: 'application/json', body: '{}' });
    const result = await run(t.deps, NEW_PAT, 'PN 001');

    expect(result).toEqual({
      ok: false,
      message: 'Personal Number tidak valid untuk penyimpanan token',
    });
    expect(t.calls).toHaveLength(0);
    expect(t.secure.data.size).toBe(0);
  });
});

// Phase 9 (Requirement 18.2, 18.3, 18.4, 18.7, Property 29): tes koneksi memakai URL tetap.
describe('validateAndStorePat: connection test uses the fixed URL (Phase 9)', () => {
  function fakeClient(result: ClientResult<{ displayName: string | null }>) {
    const calls: Array<{ baseUrl: string; auth: unknown }> = [];
    const client = {
      async testConnection(baseUrl: string, auth: unknown) {
        calls.push({ baseUrl, auth });
        return result;
      },
    } as unknown as ConfluenceClient;
    return { client, calls };
  }

  function depsWith(client: ConfluenceClient) {
    const secure = memorySecureStore();
    const metaStore = memoryMetaStore();
    const credentials = createConfluenceCredentials(secure.store, metaStore.meta);
    const deps: PatValidatorDeps = { client, credentials, now: () => NOW };
    return { deps, secure, metaStore };
  }

  it('the fixed URL is the Confluence host and is a bri.co.id address', () => {
    expect(CONFLUENCE_CONNECTION_TEST_URL).toBe('https://confluence.bri.co.id/');
  });

  it('always calls testConnection with the constant URL and the trimmed PAT', async () => {
    const f = fakeClient({ ok: true, value: { displayName: 'Budi' } });
    const { deps } = depsWith(f.client);
    await validateAndStorePat(deps, PN, `  ${NEW_PAT}  `);

    expect(f.calls).toEqual([{ baseUrl: CONFLUENCE_CONNECTION_TEST_URL, auth: { kind: 'pat', token: NEW_PAT } }]);
  });

  it('a valid PAT returns ok with the connected name and is stored and locked', async () => {
    const f = fakeClient({ ok: true, value: { displayName: 'Budi Santoso' } });
    const { deps, secure, metaStore } = depsWith(f.client);
    const result = await validateAndStorePat(deps, PN, NEW_PAT);

    expect(result).toEqual({ ok: true, displayName: 'Budi Santoso', message: 'Terhubung sebagai Budi Santoso' });
    expect(JSON.parse(secure.data.get(credentialKey(PN)!)!)).toEqual({ token: NEW_PAT });
    expect(JSON.parse(metaStore.data.get(patMetaKey(PN)!)!)).toEqual({ lockedAt: NOW, lastVerifiedAt: NOW, expired: false });
  });

  it('an invalid PAT (401) returns the invalid-token message and writes nothing', async () => {
    const f = fakeClient({
      ok: false,
      error: { kind: 'http', status: 401, duplicateTitle: false },
      message: 'HTTP 401',
    });
    const { deps, secure, metaStore } = depsWith(f.client);
    const result = await validateAndStorePat(deps, PN, NEW_PAT);

    expect(result).toEqual({ ok: false, message: 'PAT tidak valid atau ditolak Confluence' });
    expect(secure.data.size).toBe(0);
    expect(metaStore.data.size).toBe(0);
  });

  it('the constant URL passes the existing host allowlist and reaches fetch', async () => {
    const t = setup({
      contentType: 'application/json',
      body: JSON.stringify({ type: 'known', displayName: 'Budi' }),
    });
    const allowlisted = createConfluenceClient(
      { allowedHostSuffixes: CONFLUENCE_ALLOWED_HOST_SUFFIXES },
      t.fetchImpl,
      { requestMs: 20, videoUploadMs: 20 },
    );
    const result = await validateAndStorePat({ ...t.deps, client: allowlisted }, PN, NEW_PAT);

    expect(result.ok).toBe(true);
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0].url).toBe('https://confluence.bri.co.id/rest/api/user/current');
  });
});

// Phase 9 Requirement 18 (task 29.1): base URL tes koneksi dari link, atau URL tetap bila tidak ada link.
describe('resolveConnectionBaseUrl: base URL for the connection test', () => {
  const FIXED = CONFLUENCE_CONNECTION_TEST_URL;

  it.each(['', '   '])('a blank link %j uses the fixed URL', (link) => {
    expect(resolveConnectionBaseUrl(link)).toEqual({ ok: true, baseUrl: FIXED });
  });

  it('a valid folder link uses its host', () => {
    expect(
      resolveConnectionBaseUrl('https://wiki.bri.co.id/spaces/MOA/pages/2230651492/Judul+Folder'),
    ).toEqual({ ok: true, baseUrl: 'https://wiki.bri.co.id' });
  });

  it('a valid viewpage link uses its host', () => {
    expect(resolveConnectionBaseUrl('https://confluence.bri.co.id/pages/viewpage.action?pageId=123')).toEqual({
      ok: true,
      baseUrl: 'https://confluence.bri.co.id',
    });
  });

  it.each(['https://confluence.bri.co.id/', 'https://confluence.bri.co.id'])(
    'the root URL %s is accepted without the folder parser',
    (link) => {
      expect(resolveConnectionBaseUrl(link)).toEqual({ ok: true, baseUrl: 'https://confluence.bri.co.id' });
    },
  );

  it.each([
    'https://phishing.example.com/',
    'https://phishing.example.com/spaces/MOA/pages/1/x',
    'https://confluence.bri.co.id.evil.com/',
  ])('a host outside the allowlist is rejected: %s', (link) => {
    expect(resolveConnectionBaseUrl(link)).toEqual({
      ok: false,
      message: 'Link Confluence harus di domain BRI (*.bri.co.id)',
    });
  });

  it('a link with credentials is rejected', () => {
    expect(resolveConnectionBaseUrl('https://user:pw@confluence.bri.co.id/')).toEqual({
      ok: false,
      message: 'Link Confluence tidak boleh berisi username atau password',
    });
  });

  it.each(['https://confluence.bri.co.id/foo/bar', 'http://confluence.bri.co.id/', 'bukan link'])(
    'an unrecognized link on an allowed host or non-URL text falls back to the fixed URL: %s',
    (link) => {
      expect(resolveConnectionBaseUrl(link)).toEqual({ ok: true, baseUrl: FIXED });
    },
  );
});

describe('validateAndStorePat: base URL from the link', () => {
  function fakeClient() {
    const calls: string[] = [];
    const client = {
      async testConnection(baseUrl: string) {
        calls.push(baseUrl);
        return { ok: true as const, value: { displayName: 'Budi' } };
      },
    } as unknown as ConfluenceClient;
    return { client, calls };
  }

  function depsWith(client: ConfluenceClient) {
    const secure = memorySecureStore();
    const metaStore = memoryMetaStore();
    const credentials = createConfluenceCredentials(secure.store, metaStore.meta);
    const deps: PatValidatorDeps = { client, credentials, now: () => NOW };
    return { deps, secure, metaStore };
  }

  it('a valid PAT with a folder link is stored and tested against the link host', async () => {
    const f = fakeClient();
    const { deps, secure, metaStore } = depsWith(f.client);
    const base = resolveConnectionBaseUrl('https://wiki.bri.co.id/spaces/MOA/pages/1/x');
    if (!base.ok) throw new Error('link should resolve');
    const result = await validateAndStorePat(deps, PN, NEW_PAT, base.baseUrl);

    expect(f.calls).toEqual(['https://wiki.bri.co.id']);
    expect(result.ok).toBe(true);
    expect(JSON.parse(secure.data.get(credentialKey(PN)!)!)).toEqual({ token: NEW_PAT });
    expect(JSON.parse(metaStore.data.get(patMetaKey(PN)!)!)).toEqual({ lockedAt: NOW, lastVerifiedAt: NOW, expired: false });
  });

  it('a valid PAT with no link is stored without any link and tested against the fixed URL', async () => {
    const f = fakeClient();
    const { deps, secure } = depsWith(f.client);
    const base = resolveConnectionBaseUrl('');
    if (!base.ok) throw new Error('blank link should resolve');
    const result = await validateAndStorePat(deps, PN, NEW_PAT, base.baseUrl);

    expect(f.calls).toEqual([CONFLUENCE_CONNECTION_TEST_URL]);
    expect(result.ok).toBe(true);
    expect(JSON.parse(secure.data.get(credentialKey(PN)!)!)).toEqual({ token: NEW_PAT });
  });

  it('a root URL is used as the test host and a valid PAT is saved', async () => {
    const t = setup({
      contentType: 'application/json',
      body: JSON.stringify({ type: 'known', displayName: 'Budi' }),
    });
    const base = resolveConnectionBaseUrl('https://confluence.bri.co.id/');
    if (!base.ok) throw new Error('root should resolve');
    const result = await validateAndStorePat(t.deps, PN, NEW_PAT, base.baseUrl);

    expect(result.ok).toBe(true);
    expect(t.calls[0].url).toBe('https://confluence.bri.co.id/rest/api/user/current');
    expect(t.save).toHaveBeenCalledTimes(1);
  });

  it('a host outside the allowlist is rejected before any request or write', () => {
    const base = resolveConnectionBaseUrl('https://phishing.example.com/spaces/MOA/pages/1/x');
    expect(base.ok).toBe(false);
    expect(base).toEqual({ ok: false, message: 'Link Confluence harus di domain BRI (*.bri.co.id)' });
  });
});
