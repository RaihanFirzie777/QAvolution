import {
  CONFLUENCE_MESSAGES,
  createConfluenceClient,
  SHORT_LINK_MESSAGES,
  type FetchLike,
} from '../confluence';
import type { ConfluenceAuth } from '../../types/confluence';

const BASE = 'https://confluence.bri.co.id';
const PAT: ConfluenceAuth = { kind: 'pat', token: 'pat-secret' };
const SSO: ConfluenceAuth = { kind: 'sso', tokenId: 'abc123' };

type Call = { url: string; init: RequestInit };

function setup(res: { status?: number; url?: string | undefined } | 'throw') {
  const calls: Call[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ url, init: init ?? {} });
    if (res === 'throw') throw new TypeError('Network request failed');
    return { status: res.status ?? 200, url: res.url } as unknown as Response;
  };
  const client = createConfluenceClient({ allowedHostSuffixes: ['.bri.co.id'] }, fetchImpl);
  return { client, calls };
}

describe('resolveShortLink', () => {
  it('resolves a redirect ending at viewpage.action?pageId', async () => {
    const { client, calls } = setup({ url: `${BASE}/pages/viewpage.action?pageId=123` });
    const r = await client.resolveShortLink(BASE, 'vxX3iw', PAT);
    expect(r).toEqual({ ok: true, value: { baseUrl: BASE, pageId: '123' } });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${BASE}/x/vxX3iw`);
    const init = calls[0].init;
    expect(init.method).toBe('GET');
    expect(init.credentials).toBe('omit');
    expect(init.redirect).toBe('follow');
    const h = init.headers as Record<string, string>;
    expect(h.Authorization).toBe('Bearer pat-secret');
    expect(h.Cookie).toBeUndefined();
    expect(h['X-Atlassian-Token']).toBeUndefined();
  });

  it('accepts a token with a hyphen or underscore and requests /x/<token> (Requirement 90.1)', async () => {
    const { client, calls } = setup({ url: `${BASE}/pages/viewpage.action?pageId=321` });
    const r = await client.resolveShortLink(BASE, 'iV-1j_x', PAT);
    expect(r).toEqual({ ok: true, value: { baseUrl: BASE, pageId: '321' } });
    expect(calls[0].url).toBe(`${BASE}/x/iV-1j_x`);
  });

  it('sends only the cookie for sso', async () => {
    const { client, calls } = setup({ url: `${BASE}/spaces/MOA/pages/55/T` });
    const r = await client.resolveShortLink(BASE, 'vxX3iw', SSO);
    expect(r.ok).toBe(true);
    const h = calls[0].init.headers as Record<string, string>;
    expect(h.Cookie).toBe('iPlanetDirectoryPro=abc123');
    expect(h.Authorization).toBeUndefined();
  });

  it('rejects a final URL on a non-allowlisted host after exactly one request', async () => {
    const { client, calls } = setup({ url: 'https://evil.example.com/pages/viewpage.action?pageId=1' });
    const r = await client.resolveShortLink(BASE, 'vxX3iw', PAT);
    expect(r).toEqual({
      ok: false,
      error: { kind: 'host_not_allowed' },
      message: CONFLUENCE_MESSAGES.hostNotAllowed,
    });
    expect(calls).toHaveLength(1);
  });

  it('rejects a missing or empty response.url', async () => {
    for (const url of [undefined, '', '  ']) {
      const { client } = setup({ url });
      const r = await client.resolveShortLink(BASE, 'vxX3iw', PAT);
      expect(r).toMatchObject({ ok: false, message: SHORT_LINK_MESSAGES.noFinalUrl });
    }
  });

  it('rejects a final URL that is not a page (e.g. login page or another short link)', async () => {
    for (const url of [`${BASE}/login.action`, `${BASE}/x/abcd1234`]) {
      const { client } = setup({ url });
      const r = await client.resolveShortLink(BASE, 'vxX3iw', PAT);
      expect(r).toMatchObject({ ok: false, message: 'Link tidak mengarah ke halaman Confluence yang valid' });
    }
  });

  it('maps 401, 403, 404 and network failures', async () => {
    const m401 = await setup({ status: 401 }).client.resolveShortLink(BASE, 'vxX3iw', PAT);
    expect(m401).toMatchObject({ ok: false, message: CONFLUENCE_MESSAGES.tokenInvalid });
    const s401 = await setup({ status: 401 }).client.resolveShortLink(BASE, 'vxX3iw', SSO);
    expect(s401).toMatchObject({ ok: false, message: CONFLUENCE_MESSAGES.ssoRejected });
    const m403 = await setup({ status: 403 }).client.resolveShortLink(BASE, 'vxX3iw', PAT);
    expect(m403).toMatchObject({ ok: false, message: CONFLUENCE_MESSAGES.forbidden });
    const m404 = await setup({ status: 404 }).client.resolveShortLink(BASE, 'vxX3iw', PAT);
    expect(m404).toMatchObject({ ok: false, message: CONFLUENCE_MESSAGES.notFound });
    const net = await setup('throw').client.resolveShortLink(BASE, 'vxX3iw', PAT);
    expect(net).toMatchObject({ ok: false, error: { kind: 'network' }, message: CONFLUENCE_MESSAGES.network });
  });

  it('makes no request for a non-allowlisted base or a malformed token', async () => {
    const a = setup({ url: BASE });
    expect((await a.client.resolveShortLink('https://evil.example.com', 'vxX3iw', PAT)).ok).toBe(false);
    expect((await a.client.resolveShortLink(BASE, 'ab', PAT)).ok).toBe(false);
    expect(a.calls).toHaveLength(0);
  });
});
