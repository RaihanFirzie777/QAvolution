// Phase 11 task 14.1 (Requirement 10.3, 10.4): findAttachment dan deleteAttachment pada klien REST.
import { createConfluenceClient } from '../confluence';
import type { FetchLike } from '../confluence';
import type { ConfluenceAuth } from '../../types/confluence';

const BASE = 'https://confluence.bri.co.id';
const PAT: ConfluenceAuth = { kind: 'pat', token: 'pat-secret-value' };

type Call = { url: string; method: string; headers: Record<string, string> };
type Scripted = { status?: number; body?: string; contentType?: string; throws?: boolean };

function setup(script: Scripted) {
  const calls: Call[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ url, method: init?.method ?? 'GET', headers: (init?.headers ?? {}) as Record<string, string> });
    if (script.throws) throw new TypeError('Network request failed pat-secret-value');
    return {
      status: script.status ?? 200,
      type: 'basic',
      headers: { get: (n: string) => (n.toLowerCase() === 'content-type' ? (script.contentType ?? 'application/json') : null) },
      text: async () => script.body ?? '',
    } as unknown as Response;
  };
  return { calls, client: createConfluenceClient({ allowedHostSuffixes: ['.bri.co.id'] }, fetchImpl) };
}

const results = (...items: unknown[]) => ({ status: 200, body: JSON.stringify({ results: items }) });

describe('findAttachment', () => {
  it('memanggil GET child/attachment?filename=<encoded> dan mengembalikan id hasil pertama', async () => {
    const f = setup(results({ id: 'att77', title: 'TC01 A&B_1.jpg' }));
    const r = await f.client.findAttachment(BASE, PAT, '12/3', 'TC01 A&B_1.jpg');
    expect(r).toEqual({ ok: true, value: { id: 'att77' } });
    expect(f.calls[0].method).toBe('GET');
    expect(f.calls[0].url).toBe(
      `${BASE}/rest/api/content/12%2F3/child/attachment?filename=${encodeURIComponent('TC01 A&B_1.jpg')}`,
    );
    expect(f.calls[0].headers.Authorization).toBe('Bearer pat-secret-value');
  });

  it('hasil kosong menghasilkan null', async () => {
    expect(await setup(results()).client.findAttachment(BASE, PAT, '1', 'a.jpg')).toEqual({ ok: true, value: null });
  });

  it('lampiran dengan judul lain (filter longgar) tidak dipakai', async () => {
    const f = setup(results({ id: 'att1', title: 'a.jpg.bak' }, { id: 'att2', title: 'a.jpg' }));
    expect(await f.client.findAttachment(BASE, PAT, '1', 'a.jpg')).toEqual({ ok: true, value: { id: 'att2' } });
    const g = setup(results({ id: 'att1', title: 'b.jpg' }));
    expect(await g.client.findAttachment(BASE, PAT, '1', 'a.jpg')).toEqual({ ok: true, value: null });
  });

  it('respons tanpa results atau tanpa id adalah bad_response; HTTP 403 dan jaringan gagal', async () => {
    expect(await setup({ body: '{}' }).client.findAttachment(BASE, PAT, '1', 'a')).toMatchObject({
      ok: false,
      error: { kind: 'bad_response' },
    });
    expect(await setup(results({ title: 'a' })).client.findAttachment(BASE, PAT, '1', 'a')).toMatchObject({ ok: false });
    expect(await setup({ status: 403, body: '{}' }).client.findAttachment(BASE, PAT, '1', 'a')).toMatchObject({
      ok: false,
      error: { kind: 'http', status: 403 },
    });
    expect(await setup({ throws: true }).client.findAttachment(BASE, PAT, '1', 'a')).toMatchObject({
      ok: false,
      error: { kind: 'network' },
    });
  });
});

describe('deleteAttachment', () => {
  it('memanggil DELETE /rest/api/content/{id} dengan header tulis dan PAT, sukses pada 204', async () => {
    const f = setup({ status: 204 });
    expect(await f.client.deleteAttachment(BASE, PAT, 'att77')).toEqual({ ok: true, value: null });
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0].method).toBe('DELETE');
    expect(f.calls[0].url).toBe(`${BASE}/rest/api/content/att77`);
    expect(f.calls[0].headers['X-Atlassian-Token']).toBe('no-check');
    expect(f.calls[0].headers.Authorization).toBe('Bearer pat-secret-value');
  });

  it('sukses pada 200', async () => {
    expect(await setup({ status: 200, body: '{}' }).client.deleteAttachment(BASE, PAT, 'a')).toEqual({ ok: true, value: null });
  });

  it('HTTP 404 (sudah terhapus) dianggap sukses', async () => {
    expect(await setup({ status: 404, body: '{}' }).client.deleteAttachment(BASE, PAT, 'a')).toEqual({ ok: true, value: null });
  });

  it('403, 500, dan jaringan gagal tanpa membocorkan PAT di pesan', async () => {
    const forbidden = await setup({ status: 403, body: '{}' }).client.deleteAttachment(BASE, PAT, 'a');
    expect(forbidden).toMatchObject({ ok: false, error: { kind: 'http', status: 403 } });
    const server = await setup({ status: 500, body: '{}' }).client.deleteAttachment(BASE, PAT, 'a');
    expect(server).toMatchObject({ ok: false, error: { kind: 'http', status: 500 } });
    const net = await setup({ throws: true }).client.deleteAttachment(BASE, PAT, 'a');
    expect(net).toMatchObject({ ok: false, error: { kind: 'network' } });
    for (const r of [forbidden, server, net]) expect(JSON.stringify(r)).not.toContain('pat-secret-value');
  });

  it('host di luar allowlist ditolak tanpa permintaan', async () => {
    const f = setup({ status: 204 });
    expect(await f.client.deleteAttachment('https://evil.example.com', PAT, 'a')).toMatchObject({
      ok: false,
      error: { kind: 'host_not_allowed' },
    });
    expect(f.calls).toHaveLength(0);
  });
});
