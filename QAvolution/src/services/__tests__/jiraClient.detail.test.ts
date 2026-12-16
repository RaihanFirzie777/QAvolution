import { createJiraClient, JIRA_CLIENT_MESSAGES } from '../jiraClient';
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

const BODY = {
  key: 'BRIMO25-300',
  fields: {
    summary: 'Tombol bayar mati',
    description: 'Langkah: klik',
    status: { name: 'Open' },
    priority: { name: 'High' },
    assignee: { name: '90187245', displayName: 'Budi' },
    reporter: { name: 'x1', displayName: 'Ani' },
    created: '2025-01-01T10:00:00.000+0700',
    updated: '2025-01-02T10:00:00.000+0700',
    attachment: [
      {
        id: '10',
        filename: 'a.png',
        mimeType: 'image/png',
        content: 'https://jira.bri.co.id/secure/attachment/10/a.png',
        size: 2048,
        thumbnail: 'https://jira.bri.co.id/secure/thumbnail/10/a.png',
      },
      { id: 11, filename: 'b.pdf', mimeType: 'application/pdf', content: 'https://evil.example.com/b.pdf', size: 'x' },
      { filename: 'c.png', content: 'https://jira.bri.co.id.evil.com/c.png', thumbnail: 'https://jira.bri.co.id@evil.com/t' },
      { id: '12', mimeType: 'image/png' },
      null,
    ],
    parent: { key: 'BRIMO25-100' },
    customfield_1: { value: 'Squad A' },
    customfield_2: { value: 'Des', child: { value: '12-Dec' } },
    customfield_3: 'teks',
    customfield_4: null,
  },
};

describe('jiraClient.getIssueDetail', () => {
  it('maps select, cascading, plain and null custom fields', async () => {
    const { client, calls } = setup({ status: 200, body: BODY });
    const ids = ['customfield_1', 'customfield_2', 'customfield_3', 'customfield_4', 'customfield_9'];
    const r = await client.getIssueDetail({ key: 'BRIMO25-300', extraFieldIds: ids });
    expect(r).toEqual({
      ok: true,
      value: {
        key: 'BRIMO25-300',
        summary: 'Tombol bayar mati',
        description: 'Langkah: klik',
        status: 'Open',
        priority: 'High',
        assignee: { name: '90187245', displayName: 'Budi' },
        reporter: 'Ani',
        created: BODY.fields.created,
        updated: BODY.fields.updated,
        attachments: [
          {
            id: '10',
            filename: 'a.png',
            mimeType: 'image/png',
            content: 'https://jira.bri.co.id/secure/attachment/10/a.png',
            size: 2048,
            thumbnail: 'https://jira.bri.co.id/secure/thumbnail/10/a.png',
          },
          { id: '11', filename: 'b.pdf', mimeType: 'application/pdf', content: null, size: null, thumbnail: null },
          { id: '', filename: 'c.png', mimeType: null, content: null, size: null, thumbnail: null },
        ],
        parentKey: 'BRIMO25-100',
        customFields: {
          customfield_1: 'Squad A',
          customfield_2: 'Des',
          customfield_3: 'teks',
          customfield_4: null,
          customfield_9: null,
        },
      },
    });
    expect(calls[0].init?.method).toBe('GET');
    expect(calls[0].url).toBe(
      'https://jira.bri.co.id/rest/api/2/issue/BRIMO25-300?fields=summary,description,status,priority,assignee,reporter,created,updated,attachment,issuetype,parent,customfield_1,customfield_2,customfield_3,customfield_4,customfield_9',
    );
  });

  it('tolerates null or missing fields', async () => {
    const { client } = setup({ status: 200, body: { key: 'BRIMO25-300', fields: { assignee: null, description: null } } });
    const r = await client.getIssueDetail({ key: 'BRIMO25-300' });
    expect(r).toMatchObject({
      ok: true,
      value: { description: '', status: '', assignee: null, reporter: '', attachments: [], parentKey: null, customFields: {} },
    });
  });

  it('encodes extra field ids and rejects invalid keys without a request', async () => {
    const { client, calls } = setup({ status: 200, body: BODY });
    await client.getIssueDetail({ key: 'BRIMO25-300', extraFieldIds: ['a b&c'] });
    expect(calls[0].url.endsWith(',a%20b%26c')).toBe(true);
    const bad = await client.getIssueDetail({ key: '../x' });
    expect(bad).toMatchObject({ ok: false, message: JIRA_CLIENT_MESSAGES.invalidKey });
    expect(calls).toHaveLength(1);
  });

  it('returns bad_response for a body without fields and keeps the PAT out of results', async () => {
    const bad = await setup({ status: 200, body: {} }).client.getIssueDetail({ key: 'BRIMO25-300' });
    const net = await setup('throw').client.getIssueDetail({ key: 'BRIMO25-300' });
    expect(bad).toMatchObject({ ok: false, error: { kind: 'bad_response' } });
    expect(net).toMatchObject({ ok: false, error: { kind: 'network' } });
    expect(JSON.stringify([bad, net])).not.toContain(PAT);
  });
});

describe('jiraClient.updateIssue', () => {
  it('PUTs { fields } and succeeds on 204 and 200', async () => {
    for (const status of [204, 200]) {
      const { client, calls } = setup({ status });
      const r = await client.updateIssue({ key: 'BRIMO25-300', fields: { summary: 'Baru' } });
      expect(r).toEqual({ ok: true, value: null });
      expect(calls[0].init?.method).toBe('PUT');
      expect(calls[0].url).toBe('https://jira.bri.co.id/rest/api/2/issue/BRIMO25-300');
      expect(JSON.parse(String(calls[0].init?.body))).toEqual({ fields: { summary: 'Baru' } });
      expect(String(calls[0].init?.body)).not.toContain(PAT);
    }
  });

  it('sends nothing for empty fields', async () => {
    const { client, calls } = setup({ status: 204 });
    expect(await client.updateIssue({ key: 'BRIMO25-300', fields: {} })).toEqual({ ok: true, value: null });
    expect(calls).toHaveLength(0);
  });

  it('translates 400 assignee/priority, 403 and 404', async () => {
    const assignee = await setup({ status: 400, body: { errors: { assignee: 'x' } } }).client.updateIssue({
      key: 'BRIMO25-300',
      fields: { assignee: { name: 'zz' } },
    });
    expect(assignee).toMatchObject({ ok: false, error: { status: 400 } });
    expect(assignee.ok ? '' : assignee.message).toContain(JIRA_CLIENT_MESSAGES.assigneeNotFound);
    const priority = await setup({ status: 400, body: { errors: { priority: 'x' } } }).client.updateIssue({
      key: 'BRIMO25-300',
      fields: { priority: { name: 'zz' } },
    });
    expect(priority.ok ? '' : priority.message).toContain(JIRA_CLIENT_MESSAGES.priorityInvalid);
    const forbidden = await setup({ status: 403 }).client.updateIssue({ key: 'BRIMO25-300', fields: { summary: 'a' } });
    expect(forbidden.ok ? '' : forbidden.message).toContain('tidak punya izin mengubah tiket');
    const missing = await setup({ status: 404 }).client.updateIssue({ key: 'BRIMO25-300', fields: { summary: 'a' } });
    expect(missing).toMatchObject({ ok: false, error: { status: 404 } });
    expect(missing.ok ? '' : missing.message).toContain(JIRA_CLIENT_MESSAGES.issueNotFound);
    expect(JSON.stringify([assignee, priority, forbidden, missing])).not.toContain(PAT);
  });
});

describe('jiraClient.deleteIssue', () => {
  it('DELETEs and succeeds on 204 without a body', async () => {
    const { client, calls } = setup({ status: 204 });
    expect(await client.deleteIssue('BRIMO25-300')).toEqual({ ok: true, value: null });
    expect(calls[0].init?.method).toBe('DELETE');
    expect(calls[0].init?.body).toBeUndefined();
    expect(calls[0].url).toBe('https://jira.bri.co.id/rest/api/2/issue/BRIMO25-300');
  });

  it('maps 403, 404, other statuses and network failures', async () => {
    const f403 = await setup({ status: 403 }).client.deleteIssue('BRIMO25-300');
    expect(f403.ok ? '' : f403.message).toContain('Anda tidak punya izin menghapus tiket ini');
    const f404 = await setup({ status: 404 }).client.deleteIssue('BRIMO25-300');
    expect(f404.ok ? '' : f404.message).toContain(JIRA_CLIENT_MESSAGES.issueNotFound);
    const f500 = await setup({ status: 500 }).client.deleteIssue('BRIMO25-300');
    expect(f500).toMatchObject({ ok: false, message: JIRA_CLIENT_MESSAGES.httpStatus(500) });
    const net = await setup('throw').client.deleteIssue('BRIMO25-300');
    expect(net).toMatchObject({ ok: false, error: { kind: 'network' } });
    expect(JSON.stringify([f403, f404, f500, net])).not.toContain(PAT);
  });

  it('rejects an invalid key without a request', async () => {
    const { client, calls } = setup({ status: 204 });
    expect(await client.deleteIssue('bad')).toMatchObject({ ok: false });
    expect(calls).toHaveLength(0);
  });
});
