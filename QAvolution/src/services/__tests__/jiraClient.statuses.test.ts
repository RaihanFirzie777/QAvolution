import { createJiraClient, JIRA_CLIENT_MESSAGES } from '../jiraClient';
import type { JiraFetchFn } from '../jira';

// Fetch palsu dan PAT palsu. Tidak ada request ke Jira sungguhan.
const PAT = 'jira-pat-Zq9Wx2';

function setup(reply: { status: number; body?: unknown } | 'throw') {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fetchFn: JiraFetchFn = async (url, init) => {
    calls.push({ url, init });
    if (reply === 'throw') throw new TypeError('Network request failed');
    return { status: reply.status, json: async () => reply.body };
  };
  return { client: createJiraClient(async () => PAT, fetchFn), calls };
}

describe('jiraClient.listStatuses', () => {
  it('GETs /rest/api/2/status, maps id/name, drops nameless and duplicate names', async () => {
    const { client, calls } = setup({
      status: 200,
      body: [
        { id: '1', name: 'Open', description: 'x' },
        { id: '2', name: ' ' },
        { id: '3' },
        'junk',
        { id: '4', name: ' Done ' },
        { id: '5', name: 'Open' },
      ],
    });
    await expect(client.listStatuses()).resolves.toEqual({
      ok: true,
      value: [
        { id: '1', name: 'Open' },
        { id: '4', name: 'Done' },
      ],
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://jira.bri.co.id/rest/api/2/status');
    expect(calls[0].init?.method).toBe('GET');
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe(`Bearer ${PAT}`);
  });

  it('returns bad_response when the body is not an array', async () => {
    const { client } = setup({ status: 200, body: { statuses: [] } });
    await expect(client.listStatuses()).resolves.toMatchObject({
      ok: false,
      error: { kind: 'bad_response' },
      message: JIRA_CLIENT_MESSAGES.badResponse,
    });
  });

  it('returns unauthorized for 401 and network for a thrown fetch', async () => {
    await expect(setup({ status: 401 }).client.listStatuses()).resolves.toMatchObject({
      ok: false,
      error: { kind: 'http', status: 401 },
      message: JIRA_CLIENT_MESSAGES.unauthorized,
    });
    await expect(setup('throw').client.listStatuses()).resolves.toMatchObject({
      ok: false,
      error: { kind: 'network' },
    });
  });

  it('never leaks the PAT into results or into the request body/URL', async () => {
    for (const reply of [{ status: 200, body: [{ id: '1', name: 'Open' }] }, { status: 401 }, { status: 500 }] as const) {
      const { client, calls } = setup(reply);
      const r = await client.listStatuses();
      expect(JSON.stringify(r)).not.toContain(PAT);
      expect(calls[0].url).not.toContain(PAT);
      expect(calls[0].init?.body).toBeUndefined();
    }
  });
});
