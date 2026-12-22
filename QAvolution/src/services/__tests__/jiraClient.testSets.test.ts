import { createJiraClient, JIRA_CLIENT_MESSAGES, JIRA_MAX_TEST_SETS } from '../jiraClient';
import type { JiraFetchFn } from '../jira';

// Fetch palsu dan PAT palsu. Tidak ada request ke Jira sungguhan.
const PAT = 'jira-pat-Zq9Wx2';
type Call = { url: string; init: RequestInit | undefined };

function jqlOf(url: string): string {
  return new URL(url).searchParams.get('jql') ?? '';
}

/** Fetch palsu yang menjawab pencarian dari daftar key (menghormati startAt dan maxResults). */
function pagedFetch(allKeys: string[], serverCap = 1000, withSummary = false) {
  const calls: Call[] = [];
  const fetchFn: JiraFetchFn = async (url, init) => {
    calls.push({ url, init });
    const q = new URL(url).searchParams;
    const start = Number(q.get('startAt'));
    const max = Math.min(Number(q.get('maxResults')), serverCap);
    const slice = allKeys.slice(start, start + max);
    return {
      status: 200,
      json: async () => ({
        total: allKeys.length,
        startAt: start,
        issues: slice.map((key) => ({ key, fields: withSummary ? { summary: `S ${key}` } : {} })),
      }),
    };
  };
  return { client: createJiraClient(async () => PAT, fetchFn), calls };
}

function failingFetch(status: number | 'throw') {
  const calls: Call[] = [];
  const fetchFn: JiraFetchFn = async (url, init) => {
    calls.push({ url, init });
    if (status === 'throw') throw new TypeError('Network request failed');
    return { status, json: async () => ({ errorMessages: [`token ${PAT}`] }) };
  };
  return { client: createJiraClient(async () => PAT, fetchFn), calls };
}

const keysOf = (n: number, prefix = 'BRIMO26') => Array.from({ length: n }, (_, i) => `${prefix}-${i + 1}`);

describe('jiraClient.listTestsInTestSet', () => {
  it('sends an encoded testSetTests JQL, GET with Bearer header, and honours paging', async () => {
    const all = keysOf(250);
    const { client, calls } = pagedFetch(all);
    const r = await client.listTestsInTestSet('BRIMO26-9001', 100, 100);
    expect(r).toEqual({ ok: true, value: { total: 250, keys: all.slice(100, 200), startAt: 100 } });
    expect(calls).toHaveLength(1);
    expect(calls[0].init?.method).toBe('GET');
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe(`Bearer ${PAT}`);
    expect(calls[0].url).toContain('/rest/api/2/search?jql=');
    expect(calls[0].url).not.toContain(' ');
    expect(calls[0].url).not.toContain('"');
    expect(jqlOf(calls[0].url)).toBe('issue in testSetTests("BRIMO26-9001") ORDER BY key ASC');
    const q = new URL(calls[0].url).searchParams;
    expect(q.get('startAt')).toBe('100');
    expect(q.get('maxResults')).toBe('100');
  });

  it('pages through 250 tests when the server caps each page', async () => {
    const all = keysOf(250);
    const { client } = pagedFetch(all, 100);
    const collected: string[] = [];
    let startAt = 0;
    for (let i = 0; i < 10; i += 1) {
      const r = await client.listTestsInTestSet('BRIMO26-9001', startAt, 100);
      if (!r.ok) throw new Error('unexpected failure');
      collected.push(...r.value.keys);
      startAt += r.value.keys.length;
      if (r.value.keys.length === 0 || startAt >= r.value.total) break;
    }
    expect(collected).toEqual(all);
  });

  it('clamps maxResults to 100 and counts with maxResults=0', async () => {
    const { client, calls } = pagedFetch(keysOf(7));
    await client.listTestsInTestSet('BRIMO26-9001', 0, 5000);
    expect(new URL(calls[0].url).searchParams.get('maxResults')).toBe('100');
    const c = await client.countTestsInTestSet('BRIMO26-9001');
    expect(c).toEqual({ ok: true, value: 7 });
    expect(new URL(calls[1].url).searchParams.get('maxResults')).toBe('0');
  });

  it.each(['', 'abc', 'BRIMO26-1" OR 1=1', 'BRIMO26-1") OR issue in ("X-1', '..\\x', 'brimo-1'])(
    'rejects invalid key %j without a network call',
    async (bad) => {
      const { client, calls } = pagedFetch([]);
      const a = await client.listTestsInTestSet(bad, 0, 10);
      const b = await client.countTestsInTestSet(bad);
      const c = await client.searchTestSetsByEpic(bad);
      for (const r of [a, b, c]) {
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.message).toBe(JIRA_CLIENT_MESSAGES.invalidKey);
      }
      expect(calls).toHaveLength(0);
    },
  );

  it('maps 401/403/404/network failures and never leaks the PAT', async () => {
    for (const status of [401, 403, 404, 500, 'throw'] as const) {
      const { client } = failingFetch(status);
      const r = await client.listTestsInTestSet('BRIMO26-9001', 0, 10);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.message).not.toContain(PAT);
        if (status === 'throw') expect(r.error).toEqual({ kind: 'network' });
        else expect(r.error).toEqual({ kind: 'http', status, duplicateTitle: false });
      }
    }
  });

  it('does not call the network when the PAT is missing', async () => {
    const calls: Call[] = [];
    const client = createJiraClient(async () => null, async (url, init) => {
      calls.push({ url, init });
      return { status: 200, json: async () => ({}) };
    });
    const r = await client.listTestsInTestSet('BRIMO26-9001', 0, 10);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toBe(JIRA_CLIENT_MESSAGES.patMissing);
    expect(calls).toHaveLength(0);
  });

  it('reports bad_response when the body has no issues array', async () => {
    const client = createJiraClient(async () => PAT, async () => ({ status: 200, json: async () => ({ total: 1 }) }));
    const r = await client.listTestsInTestSet('BRIMO26-9001', 0, 10);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.kind).toBe('bad_response');
  });
});

describe('jiraClient.searchTestSetsByEpic', () => {
  it('sends the epic link JQL encoded and returns key and summary', async () => {
    const { client, calls } = pagedFetch(['BRIMO26-11', 'BRIMO26-12'], 1000, true);
    const r = await client.searchTestSetsByEpic('BRIMO26-9377');
    expect(r).toEqual({
      ok: true,
      value: [
        { key: 'BRIMO26-11', summary: 'S BRIMO26-11' },
        { key: 'BRIMO26-12', summary: 'S BRIMO26-12' },
      ],
    });
    expect(jqlOf(calls[0].url)).toBe('"Epic Link" = "BRIMO26-9377" AND issuetype = "Test Set" ORDER BY key ASC');
    expect(calls[0].url).not.toContain('"');
    expect(calls[0].init?.method).toBe('GET');
  });

  it('pages until the end when the server returns small pages', async () => {
    const all = keysOf(120, 'TS');
    const { client, calls } = pagedFetch(all, 50, true);
    const r = await client.searchTestSetsByEpic('BRIMO26-1');
    expect(r.ok && r.value.map((s) => s.key)).toEqual(all);
    expect(calls).toHaveLength(3);
  });

  it('stops at the limit of 200 Test Sets', async () => {
    const { client } = pagedFetch(keysOf(500, 'TS'), 100, true);
    const r = await client.searchTestSetsByEpic('BRIMO26-1');
    expect(r.ok && r.value.length).toBe(JIRA_MAX_TEST_SETS);
  });

  it('returns an empty list when the epic has no Test Set and surfaces failures without the PAT', async () => {
    const empty = pagedFetch([]);
    expect(await empty.client.searchTestSetsByEpic('BRIMO26-1')).toEqual({ ok: true, value: [] });
    const { client } = failingFetch(403);
    const r = await client.searchTestSetsByEpic('BRIMO26-1');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).not.toContain(PAT);
  });
});
