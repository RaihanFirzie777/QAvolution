import { createJiraClient } from '../jiraClient';
import type { JiraFetchFn } from '../jira';

// Fetch palsu dan PAT palsu. Tidak ada request ke Jira sungguhan.
const PAT = 'jira-pat-Zq9Wx2';
type Call = { url: string; init: RequestInit | undefined };
type Reply = { status: number; body?: unknown } | 'throw';

function setup(reply: Reply) {
  const calls: Call[] = [];
  const fetchFn: JiraFetchFn = async (url, init) => {
    calls.push({ url, init });
    if (reply === 'throw') throw new TypeError('Network request failed');
    return { status: reply.status, json: async () => reply.body };
  };
  return { client: createJiraClient(async () => PAT, fetchFn), calls };
}

describe('jiraClient.searchUsers', () => {
  it('encodes the trimmed query and maps hits', async () => {
    const { client, calls } = setup({
      status: 200,
      body: [{ name: '90187245', displayName: 'Budi Santoso', emailAddress: 'x@y.z' }],
    });
    const r = await client.searchUsers({ query: '  a b&c  ' });
    expect(r).toEqual({ ok: true, value: [{ name: '90187245', displayName: 'Budi Santoso' }] });
    expect(calls[0].url).toBe(
      `https://jira.bri.co.id/rest/api/2/user/search?username=${encodeURIComponent('a b&c')}&maxResults=10`,
    );
    expect(calls[0].url).toContain('a%20b%26c');
    expect(calls[0].init?.method).toBe('GET');
    expect(JSON.stringify(r)).not.toContain(PAT);
  });

  it('returns an empty list for an empty array', async () => {
    const { client } = setup({ status: 200, body: [] });
    expect(await client.searchUsers({ query: '9018' })).toEqual({ ok: true, value: [] });
  });

  it('returns ok [] without fetch for a blank query', async () => {
    const { client, calls } = setup({ status: 200, body: [] });
    expect(await client.searchUsers({ query: '   ' })).toEqual({ ok: true, value: [] });
    expect(calls).toHaveLength(0);
  });

  it('maps 401 and network failures without leaking the PAT', async () => {
    const unauthorized = await setup({ status: 401 }).client.searchUsers({ query: '9018' });
    expect(unauthorized).toMatchObject({ ok: false, error: { kind: 'http', status: 401 } });
    const network = await setup('throw').client.searchUsers({ query: '9018' });
    expect(network).toMatchObject({ ok: false, error: { kind: 'network' } });
    expect(JSON.stringify([unauthorized, network])).not.toContain(PAT);
  });

  it('returns bad_response for a non-array payload', async () => {
    const { client } = setup({ status: 200, body: { users: [] } });
    expect(await client.searchUsers({ query: '9018' })).toMatchObject({ ok: false, error: { kind: 'bad_response' } });
  });

  it('drops entries without a string name and falls back to name for blank displayName', async () => {
    const { client } = setup({
      status: 200,
      body: [{ displayName: 'Tanpa Nama' }, { name: 5 }, null, { name: '111', displayName: '  ' }, { name: '222' }],
    });
    expect(await client.searchUsers({ query: '111' })).toEqual({
      ok: true,
      value: [
        { name: '111', displayName: '111' },
        { name: '222', displayName: '222' },
      ],
    });
  });
});

describe('jiraClient.createDefectIssue without assignee', () => {
  const BASE = {
    parentKey: 'BRIMO25-100',
    issueTypeName: 'Defect Task',
    summary: 'Tombol rusak',
    description: 'd',
    priorityName: 'Medium',
  };

  it.each([undefined, '', '   '])('omits the assignee field for %j', async (assigneePn) => {
    const { client, calls } = setup({ status: 201, body: { key: 'BRIMO25-201' } });
    const r = await client.createDefectIssue({ ...BASE, assigneePn });
    expect(r).toEqual({ ok: true, value: 'BRIMO25-201' });
    const body = JSON.parse(String(calls[0].init?.body));
    expect(body.fields).not.toHaveProperty('assignee');
    expect(body.fields.priority).toEqual({ name: 'Medium' });
  });
});
