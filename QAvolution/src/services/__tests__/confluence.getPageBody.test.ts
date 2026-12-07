// Phase 9 Requirement 15: getPageBody membaca storage body halaman lewat fetch palsu.
import { createConfluenceClient } from '../confluence';
import type { FetchLike } from '../confluence';
import type { ConfluenceAuth } from '../../types/confluence';

const BASE = 'https://confluence.bri.co.id';
const PAT: ConfluenceAuth = { kind: 'pat', token: 'pat-secret' };
const SSO: ConfluenceAuth = { kind: 'sso', tokenId: 'sso-token' };

type Reply = { status?: number; body: unknown };

/** Fetch palsu. Setiap panggilan dicatat URL dan metodenya. */
function clientWith(reply: (url: string) => Reply | 'throw') {
  const calls: { url: string; method: string }[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ url, method: init?.method ?? 'GET' });
    const r = reply(url);
    if (r === 'throw') throw new TypeError('Network request failed');
    return {
      status: r.status ?? 200,
      type: 'basic',
      headers: { get: (n: string) => (n.toLowerCase() === 'content-type' ? 'application/json' : null) },
      text: async () => JSON.stringify(r.body),
    } as unknown as Response;
  };
  return { client: createConfluenceClient({ allowedHostSuffixes: ['.bri.co.id'] }, fetchImpl), calls };
}

describe('getPageBody (Phase 9, Requirement 15)', () => {
  it('membaca storage body lewat GET content dengan expand body.storage', async () => {
    const storage = '<table><tbody><tr><td><strong>No. Test Case</strong></td><td>TC01 - Login</td></tr></tbody></table>';
    const { client, calls } = clientWith(() => ({
      body: { id: '999', body: { storage: { value: storage, representation: 'storage' } } },
    }));

    const r = await client.getPageBody(BASE, PAT, '999');

    expect(r).toEqual({ ok: true, value: storage });
    expect(calls).toEqual([{ url: `${BASE}/rest/api/content/999?expand=body.storage`, method: 'GET' }]);
  });

  it('respons tanpa body.storage.value menjadi bad_response, tidak melempar', async () => {
    const { client } = clientWith(() => ({ body: { id: '999' } }));
    const r = await client.getPageBody(BASE, PAT, '999');
    expect(r).toMatchObject({ ok: false, error: { kind: 'bad_response' } });
  });

  it('kegagalan jaringan dikembalikan sebagai hasil network, tidak melempar', async () => {
    const { client } = clientWith(() => 'throw');
    const r = await client.getPageBody(BASE, PAT, '999');
    expect(r).toMatchObject({ ok: false, error: { kind: 'network' } });
  });

  it('401 saat memakai PAT dilaporkan sebagai token tidak valid', async () => {
    const { client } = clientWith(() => ({ status: 401, body: {} }));
    const r = await client.getPageBody(BASE, PAT, '999');
    expect(r).toMatchObject({ ok: false, error: { kind: 'http', status: 401 } });
  });

  it('401 saat memakai sesi BRIAM dilaporkan sebagai sesi ditolak', async () => {
    const { client } = clientWith(() => ({ status: 401, body: {} }));
    const r = await client.getPageBody(BASE, SSO, '999');
    expect(r).toMatchObject({ ok: false, error: { kind: 'sso_rejected' } });
  });
});
