// Phase 11 Part 2 task 19.2 (Requirement 12.1, 13.1, 15.8): content property, deletePage, dan getPageVersions
// pada klien REST Confluence.
import { createConfluenceClient } from '../confluence';
import type { FetchLike } from '../confluence';
import type { ConfluenceAuth } from '../../types/confluence';

const BASE = 'https://confluence.bri.co.id';
const SECRET = 'pat-secret-value';
const PAT: ConfluenceAuth = { kind: 'pat', token: SECRET };

type Call = { url: string; method: string; headers: Record<string, string>; body?: string };
type Scripted = { status?: number; body?: string; contentType?: string; throws?: boolean };

function setup(script: Scripted | ((call: Call) => Scripted)) {
  const calls: Call[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    const call: Call = {
      url,
      method: init?.method ?? 'GET',
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: typeof init?.body === 'string' ? init.body : undefined,
    };
    calls.push(call);
    const s = typeof script === 'function' ? script(call) : script;
    if (s.throws) throw new TypeError(`Network request failed ${SECRET}`);
    return {
      status: s.status ?? 200,
      type: 'basic',
      headers: { get: (n: string) => (n.toLowerCase() === 'content-type' ? (s.contentType ?? 'application/json') : null) },
      text: async () => s.body ?? '',
    } as unknown as Response;
  };
  return { calls, client: createConfluenceClient({ allowedHostSuffixes: ['.bri.co.id'] }, fetchImpl) };
}

describe('getContentProperty', () => {
  it('GET property?expand=version dan mengembalikan value serta nomor versi', async () => {
    const f = setup({ body: JSON.stringify({ key: 'qav.share', value: { a: 1 }, version: { number: 4 } }) });
    const r = await f.client.getContentProperty(BASE, PAT, '12/3', 'qav.share');
    expect(r).toEqual({ ok: true, value: { value: { a: 1 }, version: 4 } });
    expect(f.calls[0].method).toBe('GET');
    expect(f.calls[0].url).toBe(`${BASE}/rest/api/content/12%2F3/property/qav.share?expand=version`);
    expect(f.calls[0].headers.Authorization).toBe(`Bearer ${SECRET}`);
  });

  it('404 berarti properti belum ada (null); 403 dan jaringan gagal tanpa membocorkan PAT', async () => {
    expect(await setup({ status: 404, body: '{}' }).client.getContentProperty(BASE, PAT, '1', 'k')).toEqual({
      ok: true,
      value: null,
    });
    const forbidden = await setup({ status: 403, body: '{}' }).client.getContentProperty(BASE, PAT, '1', 'k');
    expect(forbidden).toMatchObject({ ok: false, error: { kind: 'http', status: 403 } });
    const net = await setup({ throws: true }).client.getContentProperty(BASE, PAT, '1', 'k');
    expect(net).toMatchObject({ ok: false, error: { kind: 'network' } });
    for (const r of [forbidden, net]) expect(JSON.stringify(r)).not.toContain(SECRET);
  });

  it('respons tanpa version adalah bad_response', async () => {
    expect(await setup({ body: JSON.stringify({ value: 1 }) }).client.getContentProperty(BASE, PAT, '1', 'k')).toMatchObject({
      ok: false,
      error: { kind: 'bad_response' },
    });
  });
});

describe('putContentProperty', () => {
  it('expectedVersion null: POST /property dengan { key, value } dan header tulis', async () => {
    const f = setup({ body: JSON.stringify({ version: { number: 1 } }) });
    const r = await f.client.putContentProperty(BASE, PAT, '55', 'qav.collab', { members: [] }, null);
    expect(r).toEqual({ ok: true, value: { version: 1 } });
    expect(f.calls[0].method).toBe('POST');
    expect(f.calls[0].url).toBe(`${BASE}/rest/api/content/55/property`);
    expect(JSON.parse(f.calls[0].body ?? '')).toEqual({ key: 'qav.collab', value: { members: [] } });
    expect(f.calls[0].headers['X-Atlassian-Token']).toBe('no-check');
  });

  it('expectedVersion n: PUT /property/{key} dengan version.number n + 1', async () => {
    const f = setup({ body: JSON.stringify({ version: { number: 8 } }) });
    const r = await f.client.putContentProperty(BASE, PAT, '55', 'qav.meta', { x: 1 }, 7);
    expect(r).toEqual({ ok: true, value: { version: 8 } });
    expect(f.calls[0].method).toBe('PUT');
    expect(f.calls[0].url).toBe(`${BASE}/rest/api/content/55/property/qav.meta`);
    expect(JSON.parse(f.calls[0].body ?? '')).toEqual({ key: 'qav.meta', value: { x: 1 }, version: { number: 8 } });
  });

  it('respons tanpa nomor versi memakai nomor yang dikirim', async () => {
    expect(await setup({ status: 200, body: '{}' }).client.putContentProperty(BASE, PAT, '1', 'k', 1, 2)).toEqual({
      ok: true,
      value: { version: 3 },
    });
  });

  it('409 muncul sebagai galat http 409', async () => {
    expect(await setup({ status: 409, body: '{}' }).client.putContentProperty(BASE, PAT, '1', 'k', 1, 2)).toMatchObject({
      ok: false,
      error: { kind: 'http', status: 409 },
    });
  });
});

describe('deleteContentProperty', () => {
  it('DELETE property/{key}; 204 dan 404 sukses, 403 gagal', async () => {
    const f = setup({ status: 204 });
    expect(await f.client.deleteContentProperty(BASE, PAT, '9', 'qav.delete')).toEqual({ ok: true, value: null });
    expect(f.calls[0].method).toBe('DELETE');
    expect(f.calls[0].url).toBe(`${BASE}/rest/api/content/9/property/qav.delete`);
    expect(f.calls[0].headers['X-Atlassian-Token']).toBe('no-check');
    expect(await setup({ status: 404, body: '{}' }).client.deleteContentProperty(BASE, PAT, '9', 'k')).toEqual({
      ok: true,
      value: null,
    });
    expect(await setup({ status: 403, body: '{}' }).client.deleteContentProperty(BASE, PAT, '9', 'k')).toMatchObject({
      ok: false,
      error: { kind: 'http', status: 403 },
    });
  });
});

describe('deletePage', () => {
  it('DELETE /rest/api/content/{id} dengan header tulis; 204 sukses', async () => {
    const f = setup({ status: 204 });
    expect(await f.client.deletePage(BASE, PAT, '123')).toEqual({ ok: true, value: null });
    expect(f.calls[0].method).toBe('DELETE');
    expect(f.calls[0].url).toBe(`${BASE}/rest/api/content/123`);
    expect(f.calls[0].headers['X-Atlassian-Token']).toBe('no-check');
  });

  it('404 dianggap sudah terhapus (sukses)', async () => {
    expect(await setup({ status: 404, body: '{}' }).client.deletePage(BASE, PAT, '123')).toEqual({ ok: true, value: null });
  });

  it('403 gagal dengan pesan izin yang jelas tanpa PAT', async () => {
    const r = await setup({ status: 403, body: '{}' }).client.deletePage(BASE, PAT, '123');
    expect(r).toMatchObject({ ok: false, error: { kind: 'http', status: 403 } });
    if (!r.ok) {
      expect(r.message).toMatch(/izin/i);
      expect(r.message).not.toContain(SECRET);
    }
  });

  it('jaringan putus gagal tanpa membocorkan PAT', async () => {
    const r = await setup({ throws: true }).client.deletePage(BASE, PAT, '123');
    expect(r).toMatchObject({ ok: false, error: { kind: 'network' } });
    expect(JSON.stringify(r)).not.toContain(SECRET);
  });
});

describe('getPageVersions', () => {
  const entry = (number: number, displayName: string | null, username: string | null, when: string) => ({
    number,
    by: { displayName, username },
    when,
  });

  it('memakai endpoint /version dan mengurutkan terbaru dahulu', async () => {
    const f = setup({
      body: JSON.stringify({
        results: [
          entry(1, 'Ani', 'ani', '2025-01-01T00:00:00.000Z'),
          entry(3, 'Budi', 'budi', '2025-01-03T00:00:00.000Z'),
          entry(2, 'Ani', 'ani', '2025-01-02T00:00:00.000Z'),
        ],
      }),
    });
    const r = await f.client.getPageVersions(BASE, PAT, '77');
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0].url).toContain('/rest/api/content/77/version');
    expect(r.ok && r.value.map((v) => v.number)).toEqual([3, 2, 1]);
    expect(r.ok && r.value[0]).toEqual({
      number: 3,
      by: { displayName: 'Budi', username: 'budi' },
      when: '2025-01-03T00:00:00.000Z',
    });
  });

  it('endpoint /version 404: cadangan memberi satu entri pengubah terakhir (history.lastUpdated)', async () => {
    const f = setup((c) =>
      c.url.includes('/version')
        ? { status: 404, body: '{}' }
        : {
            body: JSON.stringify({
              version: { number: 9, by: { displayName: 'Lama', username: 'lama' }, when: 'w0' },
              history: { lastUpdated: { number: 9, by: { displayName: 'Citra', username: 'citra' }, when: 'w1' } },
            }),
          },
    );
    const r = await f.client.getPageVersions(BASE, PAT, '77');
    expect(f.calls).toHaveLength(2);
    expect(f.calls[1].url).toBe(`${BASE}/rest/api/content/77?expand=version,history.lastUpdated`);
    expect(r).toEqual({ ok: true, value: [{ number: 9, by: { displayName: 'Citra', username: 'citra' }, when: 'w1' }] });
  });

  it('cadangan memakai field version bila history tidak ada, dan toleran terhadap by yang hilang', async () => {
    const f = setup((c) =>
      c.url.includes('/version?') ? { status: 404 } : { body: JSON.stringify({ version: { number: '4', when: 'w' } }) },
    );
    expect(await f.client.getPageVersions(BASE, PAT, '77')).toEqual({
      ok: true,
      value: [{ number: 4, by: { displayName: null, username: null }, when: 'w' }],
    });
  });

  it('entri yang rusak dilewati; semua rusak jatuh ke cadangan', async () => {
    const f = setup((c) =>
      c.url.includes('/version?')
        ? { body: JSON.stringify({ results: [{ foo: 1 }, 'x', null] }) }
        : { body: JSON.stringify({ version: { number: 2, by: { displayName: 'Dewi' }, when: 'w' } }) },
    );
    const r = await f.client.getPageVersions(BASE, PAT, '77');
    expect(r.ok && r.value).toEqual([{ number: 2, by: { displayName: 'Dewi', username: null }, when: 'w' }]);
  });

  it('403 pada /version tidak jatuh ke cadangan; PAT tidak bocor', async () => {
    const f = setup({ status: 403, body: '{}' });
    const r = await f.client.getPageVersions(BASE, PAT, '77');
    expect(f.calls).toHaveLength(1);
    expect(r).toMatchObject({ ok: false, error: { kind: 'http', status: 403 } });
    expect(JSON.stringify(r)).not.toContain(SECRET);
  });

  it('cadangan tanpa info versi adalah bad_response', async () => {
    const f = setup((c) => (c.url.includes('/version?') ? { status: 404 } : { body: '{}' }));
    expect(await f.client.getPageVersions(BASE, PAT, '77')).toMatchObject({ ok: false, error: { kind: 'bad_response' } });
  });
});
