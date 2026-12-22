import {
  authHeaders,
  CONFLUENCE_MESSAGES,
  createConfluenceClient,
  isSafeTokenId,
  type ConfluenceClient,
  type FetchLike,
  type UploadLike,
  type UploadRequest,
  type UploadResponse,
} from '../confluence';
import type { ConfluenceAuth } from '../../types/confluence';

const BASE = 'https://confluence.bri.co.id';
const SSO: ConfluenceAuth = { kind: 'sso', tokenId: 'abc123' };
const PAT: ConfluenceAuth = { kind: 'pat', token: 'pat-secret' };

type Call = { url: string; init: RequestInit; upload?: UploadRequest };
type Scripted = {
  status?: number;
  body?: string;
  contentType?: string;
  type?: string;
  throws?: boolean;
};

function jsonRes(body: unknown, status = 200): Scripted {
  return { status, body: JSON.stringify(body), contentType: 'application/json' };
}

function makeFetch(script: Scripted[] | ((n: number) => Scripted)) {
  const calls: Call[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ url, init: init ?? {} });
    const s = typeof script === 'function' ? script(calls.length - 1) : (script[calls.length - 1] ?? script[script.length - 1]);
    if (s.throws) throw new TypeError('Network request failed');
    return {
      status: s.status ?? 200,
      type: s.type ?? 'basic',
      headers: { get: (n: string) => (n.toLowerCase() === 'content-type' ? (s.contentType ?? 'application/json') : null) },
      text: async () => s.body ?? '',
    } as unknown as Response;
  };
  // Port unggah: memakai skrip yang sama dan mencatat permintaan (url, header, berkas) di calls.
  const uploadImpl: UploadLike = async (req) => {
    calls.push({ url: req.url, init: { method: 'POST', headers: req.headers }, upload: req });
    const s = typeof script === 'function' ? script(calls.length - 1) : (script[calls.length - 1] ?? script[script.length - 1]);
    if (s.throws) throw new Error('Network request failed');
    return {
      status: s.status ?? 200,
      headers: { 'Content-Type': s.contentType ?? 'application/json' },
      body: s.body ?? '',
    };
  };
  return { calls, fetchImpl, uploadImpl };
}

function clientWith(script: Scripted[] | ((n: number) => Scripted)) {
  const f = makeFetch(script);
  const client: ConfluenceClient = createConfluenceClient({ allowedHostSuffixes: ['.bri.co.id'] }, f.fetchImpl, undefined, f.uploadImpl);
  return { client, ...f };
}

const headersOf = (c: Call) => (c.init.headers ?? {}) as Record<string, string>;
const PAGE = { id: '123', space: { key: 'MOA' } };

describe('auth headers', () => {
  it('uses Cookie only for sso and Authorization only for pat', () => {
    expect(authHeaders(SSO)).toEqual({ Cookie: 'iPlanetDirectoryPro=abc123' });
    expect(authHeaders(PAT)).toEqual({ Authorization: 'Bearer pat-secret' });
  });
  it('isSafeTokenId rejects whitespace, ; , and control chars', () => {
    expect(isSafeTokenId('abc')).toBe(true);
    for (const bad of ['', 'a b', 'a;b', 'a,b', 'a\nb', 'a\x00b']) expect(isSafeTokenId(bad)).toBe(false);
  });
});

describe('request shape', () => {
  it('sends credentials omit, redirect manual and exactly one auth header on every method', async () => {
    for (const auth of [SSO, PAT]) {
      const { client, calls } = clientWith([
        jsonRes({ displayName: 'Budi' }),
        jsonRes(PAGE),
        jsonRes({ results: [PAGE] }),
        jsonRes({ id: '9' }),
        jsonRes({}),
      ]);
      await client.testConnection(BASE, auth);
      await client.getPage(BASE, auth, '123');
      await client.findPageByTitle(BASE, auth, 'MOA', 'T');
      await client.createPage(BASE, auth, { spaceKey: 'MOA', parentPageId: '1', title: 'T', storageBody: '<p/>' });
      await client.uploadAttachment(BASE, auth, '9', { uri: 'file:///a.png', filename: 'a.png', contentType: 'image/png', kind: 'image' });
      expect(calls).toHaveLength(5);
      for (const c of calls) {
        if (!c.upload) {
          expect(c.init.credentials).toBe('omit');
          expect(c.init.redirect).toBe('manual');
        }
        const h = headersOf(c);
        if (auth.kind === 'sso') {
          expect(h.Cookie).toBe('iPlanetDirectoryPro=abc123');
          expect(h.Authorization).toBeUndefined();
        } else {
          expect(h.Authorization).toBe('Bearer pat-secret');
          expect(h.Cookie).toBeUndefined();
        }
      }
    }
  });

  it('builds the five endpoint URLs, with and without trailing slash, encoding title and space key', async () => {
    for (const base of [BASE, BASE + '/', BASE + '/confluence//']) {
      const root = base.replace(/\/+$/, '');
      const { client, calls } = clientWith([
        jsonRes({ displayName: 'x' }),
        jsonRes(PAGE),
        jsonRes({ results: [] }),
        jsonRes({ id: '9' }),
        jsonRes({}),
      ]);
      await client.testConnection(base, SSO);
      await client.getPage(base, SSO, '12/3');
      await client.findPageByTitle(base, SSO, 'M O&A', 'SC - Ä & b/c');
      await client.createPage(base, SSO, { spaceKey: 'MOA', parentPageId: '1', title: 'T', storageBody: '<p/>' });
      await client.uploadAttachment(base, SSO, '9', { uri: 'u', filename: 'a.png', contentType: 'image/png', kind: 'image' });
      expect(calls.map((c) => c.url)).toEqual([
        `${root}/rest/api/user/current`,
        `${root}/rest/api/content/12%2F3?expand=space,ancestors`,
        `${root}/rest/api/content?spaceKey=${encodeURIComponent('M O&A')}&title=${encodeURIComponent('SC - Ä & b/c')}&type=page&expand=space`,
        `${root}/rest/api/content`,
        `${root}/rest/api/content/9/child/attachment`,
      ]);
      expect(calls.map((c) => c.init.method)).toEqual(['GET', 'GET', 'GET', 'POST', 'POST']);
    }
  });
});

describe('createPage', () => {
  it('posts JSON with ancestors, storage body and no-check header', async () => {
    const { client, calls } = clientWith([jsonRes({ id: '77', _links: { base: 'https://confluence.bri.co.id', webui: '/display/MOA/SC' } })]);
    const r = await client.createPage(BASE, SSO, { spaceKey: 'MOA', parentPageId: '55', title: 'SC - T', storageBody: '<p>x</p>' });
    expect(r).toEqual({ ok: true, value: { id: '77', url: 'https://confluence.bri.co.id/display/MOA/SC' } });
    const h = headersOf(calls[0]);
    expect(h['X-Atlassian-Token']).toBe('no-check');
    expect(h['Content-Type']).toBe('application/json');
    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      type: 'page',
      title: 'SC - T',
      space: { key: 'MOA' },
      ancestors: [{ id: '55' }],
      body: { storage: { value: '<p>x</p>', representation: 'storage' } },
    });
  });

  it('falls back to viewpage.action url without _links', async () => {
    const { client } = clientWith([jsonRes({ id: '77' })]);
    const r = await client.createPage(BASE + '/', SSO, { spaceKey: 'MOA', parentPageId: '1', title: 'T', storageBody: '' });
    expect(r).toEqual({ ok: true, value: { id: '77', url: `${BASE}/pages/viewpage.action?pageId=77` } });
  });

  it('bad_response when id is missing', async () => {
    const { client } = clientWith([jsonRes({ foo: 1 })]);
    const r = await client.createPage(BASE, SSO, { spaceKey: 'M', parentPageId: '1', title: 'T', storageBody: '' });
    expect(r).toMatchObject({ ok: false, error: { kind: 'bad_response' }, message: CONFLUENCE_MESSAGES.badResponse });
  });

  it('maps HTTP 400 "already exists" to duplicateTitle', async () => {
    const { client } = clientWith([{ status: 400, body: 'A page with this title already exists', contentType: 'application/json' }]);
    const r = await client.createPage(BASE, PAT, { spaceKey: 'M', parentPageId: '1', title: 'T', storageBody: '' });
    expect(r).toEqual({ ok: false, error: { kind: 'http', status: 400, duplicateTitle: true }, message: CONFLUENCE_MESSAGES.duplicateTitle });
  });

  it('other HTTP 400 is not a duplicate', async () => {
    const { client } = clientWith([{ status: 400, body: 'bad', contentType: 'application/json' }]);
    const r = await client.createPage(BASE, PAT, { spaceKey: 'M', parentPageId: '1', title: 'T', storageBody: '' });
    expect(r).toMatchObject({ ok: false, error: { kind: 'http', status: 400, duplicateTitle: false } });
    if (!r.ok) expect(r.message).toContain('HTTP 400');
  });
});

describe('uploadAttachment', () => {
  it('hands the file to the upload port with no-check, auth, field "file" and the Confluence filename', async () => {
    const { client, calls } = clientWith([jsonRes({})]);
    const r = await client.uploadAttachment(BASE, SSO, '9', { uri: 'file:///x/a.png', filename: 'TC01_Android_1.png', contentType: 'image/png', kind: 'image' });
    expect(r).toEqual({ ok: true, value: null });
    expect(calls).toHaveLength(1);
    const up = calls[0].upload;
    expect(up).toMatchObject({
      url: BASE + '/rest/api/content/9/child/attachment',
      fileUri: 'file:///x/a.png',
      filename: 'TC01_Android_1.png',
      fieldName: 'file',
      mimeType: 'image/png',
    });
    const h = up?.headers ?? {};
    expect(h['X-Atlassian-Token']).toBe('no-check');
    expect(h.Cookie).toBe('iPlanetDirectoryPro=abc123');
    expect(h.Authorization).toBeUndefined();
    expect(Object.keys(h).map((k) => k.toLowerCase())).not.toContain('content-type');
  });

  it('classifies upload responses: 401/403 sso, 413/415 http, HTML bad_response, thrown network', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const file = { uri: 'file:///x/a.png', filename: 'a.png', contentType: 'image/png', kind: 'image' as const };
    try {
      expect(await clientWith([{ status: 401 }]).client.uploadAttachment(BASE, SSO, '9', file)).toMatchObject({ ok: false, error: { kind: 'sso_rejected' } });
      expect(await clientWith([{ status: 403 }]).client.uploadAttachment(BASE, PAT, '9', file)).toMatchObject({ ok: false, error: { kind: 'http', status: 403 } });
      expect(await clientWith([{ status: 413 }]).client.uploadAttachment(BASE, PAT, '9', file)).toMatchObject({ ok: false, error: { kind: 'http', status: 413 } });
      expect(await clientWith([{ status: 415 }]).client.uploadAttachment(BASE, SSO, '9', file)).toMatchObject({ ok: false, error: { kind: 'http', status: 415 } });
      expect(await clientWith([{ status: 200, contentType: 'text/html', body: '<html/>' }]).client.uploadAttachment(BASE, PAT, '9', file)).toMatchObject({ ok: false, error: { kind: 'bad_response', status: 200 } });
      expect(await clientWith([{ throws: true }]).client.uploadAttachment(BASE, PAT, '9', file)).toMatchObject({ ok: false, error: { kind: 'network' } });
      expect(warn).toHaveBeenCalledTimes(1);
      const line = String(warn.mock.calls[0][0]);
      expect(line).toContain('[confluence-attach]');
      expect(line).toContain('Network request failed');
      expect(line).not.toContain('pat-secret');
      expect(line).not.toContain('file:///');
    } finally {
      warn.mockRestore();
    }
  });
});
describe('read endpoints', () => {
  it('testConnection returns displayName or null and connected messages', async () => {
    const a = await clientWith([jsonRes({ displayName: 'Budi' })]).client.testConnection(BASE, SSO);
    expect(a).toEqual({ ok: true, value: { displayName: 'Budi' } });
    const b = await clientWith([jsonRes({ type: 'known', username: 'x', displayName: '  ' })]).client.testConnection(BASE, PAT);
    expect(b).toEqual({ ok: true, value: { displayName: null } });
    expect(CONFLUENCE_MESSAGES.connectedAs('Budi')).toBe('Terhubung sebagai Budi');
    expect(CONFLUENCE_MESSAGES.connectedAs(null)).toBe('Terhubung ke Confluence');
  });

  it('getPage parses id and space key, rejects malformed', async () => {
    expect(await clientWith([jsonRes(PAGE)]).client.getPage(BASE, SSO, '123')).toEqual({ ok: true, value: { id: '123', spaceKey: 'MOA' } });
    const bad = await clientWith([jsonRes({ id: '1' })]).client.getPage(BASE, SSO, '1');
    expect(bad).toMatchObject({ ok: false, error: { kind: 'bad_response' } });
  });

  it('getPage reads title and parent (last ancestor) via expand=space,ancestors', async () => {
    const withAncestors = clientWith([
      jsonRes({ ...PAGE, title: 'SC - Demo', ancestors: [{ id: '10' }, { id: '20' }] }),
    ]);
    expect(await withAncestors.client.getPage(BASE, SSO, '123')).toEqual({
      ok: true,
      value: { id: '123', spaceKey: 'MOA', title: 'SC - Demo', parentId: '20' },
    });
    expect(withAncestors.calls[0].url).toBe(`${BASE}/rest/api/content/123?expand=space,ancestors`);
  });

  it('getPage gives parentId null for empty ancestors and leaves it out when ancestors is absent', async () => {
    const empty = await clientWith([jsonRes({ ...PAGE, title: 'T', ancestors: [] })]).client.getPage(BASE, SSO, '123');
    expect(empty).toEqual({ ok: true, value: { id: '123', spaceKey: 'MOA', title: 'T', parentId: null } });
    const absent = await clientWith([jsonRes(PAGE)]).client.getPage(BASE, SSO, '123');
    expect(absent.ok && 'parentId' in absent.value).toBe(false);
    expect(absent.ok && 'title' in absent.value).toBe(false);
  });

  it('updatePageBody reports a stale version (HTTP 409) as an http error', async () => {
    const { client } = clientWith((n) =>
      n === 0 ? jsonRes({ title: 'SC - Demo', version: { number: 4 } }) : { status: 409, body: '{}' },
    );
    expect(await client.updatePageBody(BASE, PAT, '123', '<p/>')).toMatchObject({
      ok: false,
      error: { kind: 'http', status: 409 },
    });
  });

  it('findPageByTitle returns null for empty, first result otherwise, bad_response for malformed', async () => {
    expect(await clientWith([jsonRes({ results: [] })]).client.findPageByTitle(BASE, SSO, 'M', 'T')).toEqual({ ok: true, value: null });
    expect(await clientWith([jsonRes({ results: [PAGE] })]).client.findPageByTitle(BASE, SSO, 'M', 'T')).toEqual({ ok: true, value: { id: '123', spaceKey: 'MOA' } });
    expect(await clientWith([jsonRes({})]).client.findPageByTitle(BASE, SSO, 'M', 'T')).toMatchObject({ ok: false, error: { kind: 'bad_response' } });
  });

  it('non-JSON 200 body is bad_response', async () => {
    const r = await clientWith([{ status: 200, body: 'nope', contentType: 'application/json' }]).client.getPage(BASE, PAT, '1');
    expect(r).toMatchObject({ ok: false, error: { kind: 'bad_response' } });
  });
});

describe('error mapping', () => {
  it('maps 401/403/404/500 for a token', async () => {
    const expected: Record<number, string> = {
      401: CONFLUENCE_MESSAGES.tokenInvalid,
      403: CONFLUENCE_MESSAGES.forbidden,
      404: CONFLUENCE_MESSAGES.notFound,
      500: 'Confluence menolak permintaan (HTTP 500)',
    };
    for (const status of [401, 403, 404, 500]) {
      const r = await clientWith([{ status, body: '{}' }]).client.getPage(BASE, PAT, '1');
      expect(r).toEqual({ ok: false, error: { kind: 'http', status, duplicateTitle: false }, message: expected[status] });
    }
  });

  it('maps session 403/404/500 on non-testConnection calls to http errors', async () => {
    const r403 = await clientWith([{ status: 403, body: '{}' }]).client.getPage(BASE, SSO, '1');
    expect(r403).toMatchObject({ ok: false, error: { kind: 'http', status: 403 }, message: CONFLUENCE_MESSAGES.forbidden });
    const r404 = await clientWith([{ status: 404, body: '{}' }]).client.getPage(BASE, SSO, '1');
    expect(r404).toMatchObject({ ok: false, message: CONFLUENCE_MESSAGES.notFound });
  });

  it('network failure maps to network', async () => {
    const r = await clientWith([{ throws: true }]).client.getPage(BASE, SSO, '1');
    expect(r).toEqual({ ok: false, error: { kind: 'network' }, message: CONFLUENCE_MESSAGES.network });
  });
});

describe('sso rejected', () => {
  it('401 with session', async () => {
    const r = await clientWith([{ status: 401, body: '{}' }]).client.getPage(BASE, SSO, '1');
    expect(r).toEqual({ ok: false, error: { kind: 'sso_rejected' }, message: CONFLUENCE_MESSAGES.ssoRejected });
  });
  it('403 on testConnection with session', async () => {
    const r = await clientWith([{ status: 403, body: '{}' }]).client.testConnection(BASE, SSO);
    expect(r).toMatchObject({ ok: false, error: { kind: 'sso_rejected' } });
  });
  it('anonymous user with session', async () => {
    const r = await clientWith([jsonRes({ type: 'anonymous' })]).client.testConnection(BASE, SSO);
    expect(r).toMatchObject({ ok: false, error: { kind: 'sso_rejected' }, message: CONFLUENCE_MESSAGES.ssoRejected });
  });
  it('anonymous user with token is a 401 http error with the token message', async () => {
    const r = await clientWith([jsonRes({ type: 'anonymous' })]).client.testConnection(BASE, PAT);
    expect(r).toEqual({ ok: false, error: { kind: 'http', status: 401, duplicateTitle: false }, message: CONFLUENCE_MESSAGES.tokenInvalid });
  });
  it('302 redirect and opaque redirect with session', async () => {
    const a = await clientWith([{ status: 302, body: '' }]).client.getPage(BASE, SSO, '1');
    expect(a).toMatchObject({ ok: false, error: { kind: 'sso_rejected' } });
    const b = await clientWith([{ status: 200, type: 'opaqueredirect' }]).client.getPage(BASE, SSO, '1');
    expect(b).toMatchObject({ ok: false, error: { kind: 'sso_rejected' } });
  });
  it('200 text/html with session', async () => {
    const r = await clientWith([{ status: 200, body: '<html>login</html>', contentType: 'text/html; charset=utf-8' }]).client.getPage(BASE, SSO, '1');
    expect(r).toMatchObject({ ok: false, error: { kind: 'sso_rejected' } });
  });
  it('redirect or HTML with a token is bad_response', async () => {
    const a = await clientWith([{ status: 302 }]).client.getPage(BASE, PAT, '1');
    expect(a).toMatchObject({ ok: false, error: { kind: 'bad_response' } });
    const b = await clientWith([{ status: 200, body: '<html/>', contentType: 'text/html' }]).client.getPage(BASE, PAT, '1');
    expect(b).toMatchObject({ ok: false, error: { kind: 'bad_response' } });
  });
});

describe('unsafe credentials make no call', () => {
  it.each(['abc def', 'abc;def', 'abc,def', 'abc\tdef', ''])('sso tokenId %j', async (tokenId) => {
    const { client, calls } = clientWith([jsonRes({})]);
    const r = await client.testConnection(BASE, { kind: 'sso', tokenId });
    expect(r).toMatchObject({ ok: false, error: { kind: 'sso_rejected' } });
    expect(calls).toHaveLength(0);
  });
  it('pat with whitespace makes no call and reports token invalid', async () => {
    const { client, calls } = clientWith([jsonRes({})]);
    const r = await client.testConnection(BASE, { kind: 'pat', token: 'a b' });
    expect(r).toMatchObject({ ok: false, error: { kind: 'http', status: 401 }, message: CONFLUENCE_MESSAGES.tokenInvalid });
    expect(calls).toHaveLength(0);
  });
});

describe('host allowlist', () => {
  it.each([
    'http://confluence.bri.co.id',
    'https://evil.com',
    'https://bri.co.id.evil.com',
    'https://evilbri.co.id',
    'https://user:pw@confluence.bri.co.id',
    'https://127.0.0.1',
    'ftp://confluence.bri.co.id',
    '',
  ])('rejects %j without calling fetch', async (base) => {
    const { client, calls } = clientWith([jsonRes({})]);
    const r = await client.getPage(base, SSO, '1');
    expect(r).toEqual({ ok: false, error: { kind: 'host_not_allowed' }, message: CONFLUENCE_MESSAGES.hostNotAllowed });
    expect(calls).toHaveLength(0);
  });
  it('accepts the exact suffix host and a port', async () => {
    const a = clientWith([jsonRes(PAGE)]);
    expect((await a.client.getPage('https://bri.co.id', SSO, '1')).ok).toBe(true);
    const b = clientWith([jsonRes(PAGE)]);
    expect((await b.client.getPage('https://x.bri.co.id:8443/confluence', SSO, '1')).ok).toBe(true);
  });
});

describe('messages never contain credentials', () => {
  it('error messages omit token and cookie value', async () => {
    const rs = [
      await clientWith([{ status: 401 }]).client.getPage(BASE, PAT, '1'),
      await clientWith([{ status: 500 }]).client.getPage(BASE, SSO, '1'),
      await clientWith([{ throws: true }]).client.getPage(BASE, SSO, '1'),
    ];
    for (const r of rs) {
      if (!r.ok) {
        expect(r.message).not.toContain('pat-secret');
        expect(r.message).not.toContain('abc123');
      }
    }
  });
});

describe('timeouts', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  function hangingFetch() {
    const state = { aborted: false, calls: 0 };
    const fetchImpl: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => {
        state.calls += 1;
        init?.signal?.addEventListener('abort', () => {
          state.aborted = true;
          reject(new Error('aborted'));
        });
      });
    return { state, fetchImpl };
  }

  /** Port unggah yang tidak pernah selesai; tidak bisa di-abort, jadi batas waktu lewat Promise.race. */
  function hangingUpload() {
    const state = { settled: false, calls: 0 };
    const uploadImpl: UploadLike = () => {
      state.calls += 1;
      return new Promise<UploadResponse>(() => undefined);
    };
    return { state, uploadImpl };
  }

  it('aborts a JSON request at 20 s', async () => {
    const { state, fetchImpl } = hangingFetch();
    const client = createConfluenceClient({ allowedHostSuffixes: ['.bri.co.id'] }, fetchImpl);
    const p = client.getPage(BASE, SSO, '1');
    await jest.advanceTimersByTimeAsync(19_999);
    expect(state.aborted).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    expect(state.aborted).toBe(true);
    expect(await p).toEqual({ ok: false, error: { kind: 'timeout' }, message: CONFLUENCE_MESSAGES.network });
  });

  it('lets an image upload run past 20 s and aborts it at 90 s', async () => {
    const { state, uploadImpl } = hangingUpload();
    const client = createConfluenceClient({ allowedHostSuffixes: ['.bri.co.id'] }, undefined, undefined, uploadImpl);
    const p = client.uploadAttachment(BASE, SSO, '1', { uri: 'u', filename: 'a.png', contentType: 'image/png', kind: 'image' });
    void p.then(() => { state.settled = true; });
    await jest.advanceTimersByTimeAsync(20_000);
    expect(state.settled).toBe(false);
    await jest.advanceTimersByTimeAsync(69_999);
    expect(state.settled).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    expect(state.settled).toBe(true);
    expect(await p).toMatchObject({ ok: false, error: { kind: 'timeout' } });
  });

  it('falls back to the request timeout when no image timeout is configured', async () => {
    const { state, uploadImpl } = hangingUpload();
    const client = createConfluenceClient({ allowedHostSuffixes: ['.bri.co.id'] }, undefined, {
      requestMs: 5_000,
      videoUploadMs: 10_000,
    }, uploadImpl);
    const p = client.uploadAttachment(BASE, SSO, '1', { uri: 'u', filename: 'a.png', contentType: 'image/png', kind: 'image' });
    void p.then(() => { state.settled = true; });
    await jest.advanceTimersByTimeAsync(5_000);
    expect(state.settled).toBe(true);
    expect(await p).toMatchObject({ ok: false, error: { kind: 'timeout' } });
  });

  it('lets a video upload run past 20 s and aborts it at 120 s', async () => {
    const { state, uploadImpl } = hangingUpload();
    const client = createConfluenceClient({ allowedHostSuffixes: ['.bri.co.id'] }, undefined, undefined, uploadImpl);
    const p = client.uploadAttachment(BASE, SSO, '1', { uri: 'u', filename: 'v.mp4', contentType: 'video/mp4', kind: 'video' });
    void p.then(() => { state.settled = true; });
    await jest.advanceTimersByTimeAsync(20_000);
    expect(state.settled).toBe(false);
    await jest.advanceTimersByTimeAsync(99_999);
    expect(state.settled).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    expect(state.settled).toBe(true);
    expect(await p).toMatchObject({ ok: false, error: { kind: 'timeout' } });
  });
});
