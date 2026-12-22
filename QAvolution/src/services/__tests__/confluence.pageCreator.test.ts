// Phase 11 Part 3 task 27.1 (Requirement 19.2): getPageCreator pada klien REST Confluence.
import { createConfluenceClient } from '../confluence';
import type { FetchLike } from '../confluence';
import type { ConfluenceAuth } from '../../types/confluence';

const BASE = 'https://confluence.bri.co.id';
const SECRET = 'pat-secret-value';
const PAT: ConfluenceAuth = { kind: 'pat', token: SECRET };

type Scripted = { status?: number; body?: string; throws?: boolean };

function setup(s: Scripted) {
  const urls: string[] = [];
  const fetchImpl: FetchLike = async (url) => {
    urls.push(url);
    if (s.throws) throw new TypeError(`Network request failed ${SECRET}`);
    return {
      status: s.status ?? 200,
      type: 'basic',
      headers: { get: (n: string) => (n.toLowerCase() === 'content-type' ? 'application/json' : null) },
      text: async () => s.body ?? '',
    } as unknown as Response;
  };
  return { urls, client: createConfluenceClient({ allowedHostSuffixes: ['.bri.co.id'] }, fetchImpl) };
}

describe('getPageCreator', () => {
  it('GET content?expand=history dan membaca history.createdBy serta createdDate', async () => {
    const f = setup({
      body: JSON.stringify({
        id: '12',
        history: {
          createdBy: { displayName: 'Budi Santoso', username: '00123', userKey: 'k-1' },
          createdDate: '2025-01-02T03:04:05.000Z',
        },
      }),
    });
    const r = await f.client.getPageCreator(BASE, PAT, '12/3');
    expect(f.urls).toEqual([`${BASE}/rest/api/content/12%2F3?expand=history`]);
    expect(r).toEqual({
      ok: true,
      value: { displayName: 'Budi Santoso', username: '00123', userKey: 'k-1', createdAt: '2025-01-02T03:04:05.000Z' },
    });
  });

  it('toleran terhadap field yang hilang', async () => {
    const f = setup({ body: JSON.stringify({ history: { createdBy: { displayName: 'Ani' } } }) });
    expect(await f.client.getPageCreator(BASE, PAT, '1')).toEqual({
      ok: true,
      value: { displayName: 'Ani', username: null, userKey: null, createdAt: null },
    });
  });

  it('respons tanpa history atau tanpa history.createdBy menghasilkan null, bukan galat', async () => {
    for (const body of [{}, { history: {} }, { history: { createdBy: null } }, { history: { createdBy: {} } }]) {
      expect(await setup({ body: JSON.stringify(body) }).client.getPageCreator(BASE, PAT, '1')).toEqual({
        ok: true,
        value: null,
      });
    }
  });

  it('404, 403, dan jaringan gagal tanpa membocorkan PAT; JSON rusak adalah bad_response', async () => {
    const nf = await setup({ status: 404, body: '{}' }).client.getPageCreator(BASE, PAT, '1');
    expect(nf).toMatchObject({ ok: false, error: { kind: 'http', status: 404 } });
    const forbidden = await setup({ status: 403, body: '{}' }).client.getPageCreator(BASE, PAT, '1');
    expect(forbidden).toMatchObject({ ok: false, error: { kind: 'http', status: 403 } });
    const net = await setup({ throws: true }).client.getPageCreator(BASE, PAT, '1');
    expect(net).toMatchObject({ ok: false, error: { kind: 'network' } });
    const bad = await setup({ body: 'bukan json' }).client.getPageCreator(BASE, PAT, '1');
    expect(bad).toMatchObject({ ok: false, error: { kind: 'bad_response' } });
    for (const r of [nf, forbidden, net, bad]) expect(JSON.stringify(r)).not.toContain(SECRET);
  });
});
