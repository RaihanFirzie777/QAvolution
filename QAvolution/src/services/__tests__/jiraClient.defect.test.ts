import { createJiraClient, JIRA_CLIENT_MESSAGES } from '../jiraClient';
import type { JiraFetchFn } from '../jira';

// Fetch palsu dan PAT palsu. Tidak ada request ke Jira sungguhan.
const PAT = 'jira-pat-Zq9Wx2';
type Call = { url: string; init: RequestInit | undefined };
type Reply = { status: number; body?: unknown };

function setup(replies: Array<Reply | 'throw'>) {
  const calls: Call[] = [];
  let i = 0;
  const fetchFn: JiraFetchFn = async (url, init) => {
    calls.push({ url, init });
    const r = replies[Math.min(i++, replies.length - 1)];
    if (r === 'throw') throw new TypeError('Network request failed');
    return { status: r.status, json: async () => r.body };
  };
  return { client: createJiraClient(async () => PAT, fetchFn), calls };
}

const BASE = {
  parentKey: 'BRIMO25-100',
  issueTypeName: 'Defect Task',
  summary: 'Tombol tidak berfungsi',
  description: 'Tombol tidak berfungsi\nlangkah 1',
  assigneePn: '90187245',
  priorityName: 'High',
};

describe('jiraClient.searchIssues', () => {
  it('encodes JQL, pages, adds ORDER BY and maps rows', async () => {
    const { client, calls } = setup([
      {
        status: 200,
        body: {
          total: 42,
          issues: [{ key: 'BRIMO25-1', fields: { summary: 'a', status: { name: 'Open' }, priority: null } }],
        },
      },
    ]);
    const r = await client.searchIssues({ jql: 'parent in (BRIMO25-100)', startAt: 20, maxResults: 10 });
    expect(r.ok && r.value.total).toBe(42);
    expect(r.ok && r.value.issues[0]).toMatchObject({ key: 'BRIMO25-1', status: 'Open', priority: '' });
    const url = calls[0].url;
    expect(url).toContain(`jql=${encodeURIComponent('parent in (BRIMO25-100) ORDER BY created DESC')}`);
    expect(url).toContain('startAt=20&maxResults=10');
    expect(url).toContain('fields=summary,created,updated,assignee,reporter,priority,status,resolutiondate');
    expect(calls[0].init?.method).toBe('GET');
  });

  it('keeps an existing ORDER BY and rejects empty JQL without calling fetch', async () => {
    const { client, calls } = setup([{ status: 200, body: { total: 0, issues: [] } }]);
    await client.searchIssues({ jql: 'x = 1 order by updated ASC', startAt: 0, maxResults: 10 });
    expect(decodeURIComponent(calls[0].url)).toContain('jql=x = 1 order by updated ASC&');
    expect(decodeURIComponent(calls[0].url)).not.toContain('created DESC');
    const empty = await client.searchIssues({ jql: '  ', startAt: 0, maxResults: 10 });
    expect(empty).toMatchObject({ ok: false, message: JIRA_CLIENT_MESSAGES.jqlMissing });
    expect(calls).toHaveLength(1);
  });

  it('reports bad response and http errors', async () => {
    expect(await setup([{ status: 200, body: {} }]).client.searchIssues({ jql: 'a', startAt: 0, maxResults: 1 })).toMatchObject({
      ok: false,
    });
    expect(await setup([{ status: 401 }]).client.searchIssues({ jql: 'a', startAt: 0, maxResults: 1 })).toMatchObject({
      ok: false,
      message: JIRA_CLIENT_MESSAGES.unauthorized,
    });
  });
});

describe('jiraClient.createDefectIssue', () => {
  it('posts the sub-task body with parent, project, assignee, priority and extraFields', async () => {
    const { client, calls } = setup([{ status: 201, body: { key: 'BRIMO25-200' } }]);
    const r = await client.createDefectIssue({ ...BASE, extraFields: { customfield_10001: { value: 'Squad A' } } });
    expect(r).toEqual({ ok: true, value: 'BRIMO25-200' });
    expect(calls[0].url).toBe('https://jira.bri.co.id/rest/api/2/issue');
    const headers = calls[0].init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe(`Bearer ${PAT}`);
    const body = JSON.parse(String(calls[0].init?.body));
    expect(body.fields).toMatchObject({
      project: { key: 'BRIMO25' },
      issuetype: { name: 'Defect Task' },
      parent: { key: 'BRIMO25-100' },
      assignee: { name: '90187245' },
      priority: { name: 'High' },
      summary: 'Tombol tidak berfungsi',
      customfield_10001: { value: 'Squad A' },
    });
    expect(JSON.stringify(body)).not.toContain(PAT);
  });

  it.each([
    [{ errors: { assignee: 'User not found' } }, JIRA_CLIENT_MESSAGES.assigneeNotFound],
    [{ errors: { parent: 'bad parent' } }, JIRA_CLIENT_MESSAGES.parentNotSubTask],
    [{ errors: { customfield_10001: 'required' } }, JIRA_CLIENT_MESSAGES.requiredFieldMissing],
    [{ errors: { priority: 'Priority name is not valid' } }, JIRA_CLIENT_MESSAGES.priorityInvalid],
  ])('translates 400 %j', async (body, text) => {
    const { client } = setup([{ status: 400, body }]);
    const r = await client.createDefectIssue(BASE);
    expect(r).toMatchObject({ ok: false, message: `HTTP 400: ${text}` });
    expect(JSON.stringify(r)).not.toContain(PAT);
  });

  it('falls back to the generic 400 message and validates input before fetch', async () => {
    const { client, calls } = setup([{ status: 400, body: { errors: { summary: 'x' } } }]);
    expect(await client.createDefectIssue(BASE)).toMatchObject({ ok: false, message: expect.stringContaining('HTTP 400') });
    expect(await client.createDefectIssue({ ...BASE, parentKey: 'bukan key' })).toMatchObject({ ok: false });
    expect(await client.createDefectIssue({ ...BASE, priorityName: '' })).toMatchObject({
      ok: false,
      message: JIRA_CLIENT_MESSAGES.defectConfigMissing,
    });
    expect(calls).toHaveLength(1);
  });
});

describe('jiraClient.addAttachment', () => {
  it('posts FormData with X-Atlassian-Token and no JSON content type', async () => {
    const { client, calls } = setup([{ status: 200, body: [] }]);
    const r = await client.addAttachment({ issueKey: 'BRIMO25-200', fileUri: 'file:///a.png', fileName: 'a.png', mimeType: 'image/png' });
    expect(r).toEqual({ ok: true, value: null });
    expect(calls[0].url).toBe('https://jira.bri.co.id/rest/api/2/issue/BRIMO25-200/attachments');
    const headers = calls[0].init?.headers as Record<string, string>;
    expect(headers['X-Atlassian-Token']).toBe('no-check');
    expect(headers['Content-Type']).toBeUndefined();
    expect(headers.Authorization).toBe(`Bearer ${PAT}`);
    expect(calls[0].init?.body).toBeInstanceOf(FormData);
  });

  it('returns failure without leaking the PAT', async () => {
    const { client } = setup([{ status: 403 }]);
    const r = await client.addAttachment({ issueKey: 'BRIMO25-200', fileUri: 'u', fileName: 'a.png', mimeType: 'image/png' });
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).not.toContain(PAT);
  });
});

describe('jiraClient.createDefectIssues', () => {
  const att = { fileUri: 'file:///a.png', fileName: 'a.png', mimeType: 'image/png' };

  it('creates in order, skips rows with key, reports onCreated and onAttached', async () => {
    const { client, calls } = setup([
      { status: 201, body: { key: 'BRIMO25-201' } },
      { status: 200, body: [] },
      { status: 201, body: { key: 'BRIMO25-202' } },
    ]);
    const created: string[] = [];
    const attached: string[] = [];
    const r = await client.createDefectIssues({
      items: [
        { ...BASE, id: 'DF-01', attachment: att },
        { ...BASE, id: 'DF-02', existingKey: 'BRIMO25-150' },
        { ...BASE, id: 'DF-03' },
      ],
      onCreated: (id, key) => created.push(`${id}:${key}`),
      onAttached: (id) => attached.push(id),
    });
    expect(r).toEqual({
      ok: true,
      created: [
        { id: 'DF-01', key: 'BRIMO25-201', attachmentFailed: false },
        { id: 'DF-03', key: 'BRIMO25-202', attachmentFailed: false },
      ],
      skipped: ['DF-02'],
    });
    expect(created).toEqual(['DF-01:BRIMO25-201', 'DF-03:BRIMO25-202']);
    expect(attached).toEqual(['DF-01']);
    expect(calls).toHaveLength(3);
  });

  it('keeps the ticket when the attachment fails', async () => {
    const { client } = setup([{ status: 201, body: { key: 'BRIMO25-201' } }, { status: 500 }]);
    const attached: string[] = [];
    const r = await client.createDefectIssues({
      items: [{ ...BASE, id: 'DF-01', attachment: att }],
      onCreated: () => undefined,
      onAttached: (id) => attached.push(id),
    });
    expect(r).toMatchObject({ ok: true, created: [{ key: 'BRIMO25-201', attachmentFailed: true }] });
    expect(attached).toEqual([]);
  });

  it('stops at the first failure and does not try later rows', async () => {
    const { client, calls } = setup([
      { status: 201, body: { key: 'BRIMO25-201' } },
      { status: 400, body: { errors: { assignee: 'x' } } },
    ]);
    const r = await client.createDefectIssues({
      items: [
        { ...BASE, id: 'DF-01' },
        { ...BASE, id: 'DF-02' },
        { ...BASE, id: 'DF-03' },
      ],
      onCreated: () => undefined,
    });
    expect(r).toMatchObject({ ok: false, created: [{ id: 'DF-01', key: 'BRIMO25-201' }], message: expect.stringContaining('Assignee') });
    expect(calls).toHaveLength(2);
    expect(JSON.stringify(r)).not.toContain(PAT);
  });
});
