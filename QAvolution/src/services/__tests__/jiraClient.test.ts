import { createJiraClient, JIRA_CLIENT_MESSAGES, type JiraClient } from '../jiraClient';
import type { JiraFetchFn } from '../jira';

// Semua panggilan memakai fetch palsu dan PAT palsu. Tidak ada request ke Jira sungguhan.
const PAT = 'jira-pat-Zq9Wx2';

type Call = { url: string; init: RequestInit | undefined };

type Reply = { status: number; body?: unknown; badJson?: boolean } | 'throw';

function fakeFetch(reply: Reply) {
  const calls: Call[] = [];
  const fetchFn: JiraFetchFn = async (url, init) => {
    calls.push({ url, init });
    if (reply === 'throw') throw new TypeError('Network request failed');
    return {
      status: reply.status,
      json: async () => {
        if (reply.badJson) throw new SyntaxError('Unexpected token <');
        return reply.body;
      },
    };
  };
  return { fetchFn, calls };
}

function clientFor(reply: Reply, pat: string | null = PAT) {
  const { fetchFn, calls } = fakeFetch(reply);
  const client: JiraClient = createJiraClient(async () => pat, fetchFn);
  return { client, calls };
}

const ISSUE_BODY = {
  key: 'SQABRIMO-101',
  fields: { summary: 'Epic Fast Onboarding', issuetype: { name: 'Epic' } },
};

describe('jiraClient.getMyself', () => {
  it('returns displayName on 200 and sends GET with Bearer PAT', async () => {
    const { client, calls } = clientFor({ status: 200, body: { name: 'budi.s', displayName: 'Budi S' } });
    await expect(client.getMyself()).resolves.toEqual({ ok: true, value: { displayName: 'Budi S' } });

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://jira.bri.co.id/rest/api/2/myself');
    expect(calls[0].init?.method).toBe('GET');
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe(`Bearer ${PAT}`);
  });

  it('falls back to the account name when displayName is blank', async () => {
    const { client } = clientFor({ status: 200, body: { name: 'budi.s', displayName: '  ' } });
    await expect(client.getMyself()).resolves.toEqual({ ok: true, value: { displayName: 'budi.s' } });
  });

  it('returns unauthorized for 401 with a message', async () => {
    const { client } = clientFor({ status: 401 });
    const r = await client.getMyself();
    expect(r).toMatchObject({
      ok: false,
      error: { kind: 'http', status: 401 },
      message: JIRA_CLIENT_MESSAGES.unauthorized,
    });
  });

  it('returns forbidden for 403', async () => {
    const { client } = clientFor({ status: 403 });
    await expect(client.getMyself()).resolves.toMatchObject({
      ok: false,
      error: { kind: 'http', status: 403 },
      message: JIRA_CLIENT_MESSAGES.forbidden,
    });
  });

  it('returns not found for 404', async () => {
    const { client } = clientFor({ status: 404 });
    await expect(client.getMyself()).resolves.toMatchObject({
      ok: false,
      error: { kind: 'http', status: 404 },
      message: JIRA_CLIENT_MESSAGES.notFound,
    });
  });

  it('returns network when fetch throws, without rejecting', async () => {
    const { client } = clientFor('throw');
    await expect(client.getMyself()).resolves.toMatchObject({
      ok: false,
      error: { kind: 'network' },
      message: JIRA_CLIENT_MESSAGES.network,
    });
  });

  it('returns bad_response when the 200 body is not JSON', async () => {
    const { client } = clientFor({ status: 200, badJson: true });
    await expect(client.getMyself()).resolves.toMatchObject({ ok: false, error: { kind: 'bad_response' } });
  });

  it('does not call fetch when no PAT is stored', async () => {
    const { client, calls } = clientFor({ status: 200, body: {} }, null);
    const r = await client.getMyself();
    expect(r).toMatchObject({ ok: false, message: JIRA_CLIENT_MESSAGES.patMissing });
    expect(calls).toHaveLength(0);
  });
});

describe('jiraClient.getIssue', () => {
  it('reads issuetype and summary with GET and the fields query', async () => {
    const { client, calls } = clientFor({ status: 200, body: ISSUE_BODY });
    await expect(client.getIssue('SQABRIMO-101')).resolves.toEqual({
      ok: true,
      value: { key: 'SQABRIMO-101', summary: 'Epic Fast Onboarding', issueTypeName: 'Epic' },
    });

    expect(calls[0].url).toBe(
      'https://jira.bri.co.id/rest/api/2/issue/SQABRIMO-101?fields=issuetype,summary',
    );
    expect(calls[0].init?.method).toBe('GET');
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe(`Bearer ${PAT}`);
  });

  it.each([
    [401, JIRA_CLIENT_MESSAGES.unauthorized],
    [403, JIRA_CLIENT_MESSAGES.forbidden],
    [404, JIRA_CLIENT_MESSAGES.notFound],
  ])('maps HTTP %i to its message', async (status, message) => {
    const { client } = clientFor({ status });
    await expect(client.getIssue('SQABRIMO-101')).resolves.toMatchObject({
      ok: false,
      error: { kind: 'http', status },
      message,
    });
  });

  it('returns network when fetch throws', async () => {
    const { client } = clientFor('throw');
    await expect(client.getIssue('SQABRIMO-101')).resolves.toMatchObject({
      ok: false,
      error: { kind: 'network' },
    });
  });

  it('rejects a malformed key without calling fetch', async () => {
    const { client, calls } = clientFor({ status: 200, body: ISSUE_BODY });
    for (const bad of ['sqabrimo-101', 'SQABRIMO', '../myself', 'SQABRIMO-1/x']) {
      await expect(client.getIssue(bad)).resolves.toMatchObject({
        ok: false,
        message: JIRA_CLIENT_MESSAGES.invalidKey,
      });
    }
    expect(calls).toHaveLength(0);
  });

  it('returns bad_response when issuetype is missing', async () => {
    const { client } = clientFor({ status: 200, body: { key: 'SQABRIMO-101', fields: { summary: 'x' } } });
    await expect(client.getIssue('SQABRIMO-101')).resolves.toMatchObject({
      ok: false,
      error: { kind: 'bad_response' },
    });
  });
});

describe('jiraClient.listFields', () => {
  it('returns id and name pairs and skips malformed entries', async () => {
    const { client, calls } = clientFor({
      status: 200,
      body: [
        { id: 'customfield_10001', name: 'Working Months', schema: {} },
        { id: 'summary', name: 'Summary' },
        { name: 'no id' },
        'junk',
      ],
    });
    await expect(client.listFields()).resolves.toEqual({
      ok: true,
      value: [
        { id: 'customfield_10001', name: 'Working Months' },
        { id: 'summary', name: 'Summary' },
      ],
    });
    expect(calls[0].url).toBe('https://jira.bri.co.id/rest/api/2/field');
    expect(calls[0].init?.method).toBe('GET');
  });

  it('maps clauseNames (strings only) and ignores non-array clauseNames', async () => {
    const { client } = clientFor({
      status: 200,
      body: [
        { id: 'cf_1', name: 'A', clauseNames: ['cf[1]', 5, null, 'A'] },
        { id: 'cf_2', name: 'B', clauseNames: 'nope' },
        { id: 'cf_3', name: 'C', clauseNames: [] },
      ],
    });
    await expect(client.listFields()).resolves.toEqual({
      ok: true,
      value: [
        { id: 'cf_1', name: 'A', clauseNames: ['cf[1]', 'A'] },
        { id: 'cf_2', name: 'B' },
        { id: 'cf_3', name: 'C' },
      ],
    });
  });
  it('returns forbidden for 403 and network for a thrown fetch', async () => {
    await expect(clientFor({ status: 403 }).client.listFields()).resolves.toMatchObject({
      ok: false,
      error: { kind: 'http', status: 403 },
    });
    await expect(clientFor('throw').client.listFields()).resolves.toMatchObject({
      ok: false,
      error: { kind: 'network' },
    });
  });

  it('returns bad_response when the body is not an array', async () => {
    await expect(clientFor({ status: 200, body: { id: 'x' } }).client.listFields()).resolves.toMatchObject({
      ok: false,
      error: { kind: 'bad_response' },
    });
  });
});

describe('jiraClient.listIssueTypes', () => {
  it('returns issue types on 200 with GET', async () => {
    const { client, calls } = clientFor({
      status: 200,
      body: [
        { id: '10000', name: 'Epic' },
        { id: '10001', name: 'Test' },
      ],
    });
    await expect(client.listIssueTypes()).resolves.toEqual({
      ok: true,
      value: [
        { id: '10000', name: 'Epic' },
        { id: '10001', name: 'Test' },
      ],
    });
    expect(calls[0].url).toBe('https://jira.bri.co.id/rest/api/2/issuetype');
    expect(calls[0].init?.method).toBe('GET');
  });

  it('returns unauthorized for 401 and network for a thrown fetch', async () => {
    await expect(clientFor({ status: 401 }).client.listIssueTypes()).resolves.toMatchObject({
      ok: false,
      error: { kind: 'http', status: 401 },
    });
    await expect(clientFor('throw').client.listIssueTypes()).resolves.toMatchObject({
      ok: false,
      error: { kind: 'network' },
    });
  });
});

describe('jiraClient read-only guarantee', () => {
  it('sends only GET requests with no body across every function', async () => {
    const { fetchFn, calls } = fakeFetch({ status: 200, body: [] });
    const client = createJiraClient(async () => PAT, fetchFn);
    await client.getMyself();
    await client.getIssue('SQABRIMO-101');
    await client.listFields();
    await client.listIssueTypes();

    expect(calls).toHaveLength(4);
    for (const call of calls) {
      expect(call.init?.method).toBe('GET');
      expect(call.init?.body).toBeUndefined();
    }
  });

  it('never places the PAT in a returned result', async () => {
    const { client } = clientFor({ status: 401 });
    const result = await client.getMyself();
    expect(JSON.stringify(result)).not.toContain(PAT);
  });
});

describe('jiraClient.createTestSet (Requirement 93.1, 93.7, 98.1)', () => {
  const CREATED = { id: '20001', key: 'SQABRIMO26-9001', self: 'https://jira.bri.co.id/rest/api/2/issue/20001' };
  const INPUT = { epicKey: 'SQABRIMO26-8976', epicSummary: 'Epic Fast Onboarding' };

  function bodyOf(call: Call): Record<string, any> {
    return JSON.parse(String(call.init?.body));
  }

  it('POSTs to /rest/api/2/issue with only project, Test Set type, and TS summary', async () => {
    const { client, calls } = clientFor({ status: 201, body: CREATED });
    await expect(client.createTestSet(INPUT)).resolves.toEqual({ ok: true, value: 'SQABRIMO26-9001' });

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://jira.bri.co.id/rest/api/2/issue');
    expect(calls[0].init?.method).toBe('POST');
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe(`Bearer ${PAT}`);

    const fields = bodyOf(calls[0]).fields;
    expect(Object.keys(fields).sort()).toEqual(['issuetype', 'project', 'summary']);
    expect(String(calls[0].init?.body)).not.toContain('customfield_10100');
    expect(fields.summary).toBe('TS - Epic Fast Onboarding');
    expect(fields.project).toEqual({ key: 'SQABRIMO26' });
    expect(fields.issuetype).toEqual({ name: 'Test Set' });
  });

  it('keeps the PAT out of the request body', async () => {
    const { client, calls } = clientFor({ status: 201, body: CREATED });
    await client.createTestSet(INPUT);
    expect(String(calls[0].init?.body)).not.toContain(PAT);
  });

  it('is idempotent: an existing Test Set key is returned without calling fetch', async () => {
    const { client, calls } = clientFor({ status: 201, body: CREATED });
    await expect(
      client.createTestSet({ ...INPUT, existingTestSetKey: 'SQABRIMO26-9001' }),
    ).resolves.toEqual({ ok: true, value: 'SQABRIMO26-9001' });
    expect(calls).toHaveLength(0);
  });

  it('returns forbidden as an error for 403', async () => {
    const { client } = clientFor({ status: 403 });
    await expect(client.createTestSet(INPUT)).resolves.toMatchObject({
      ok: false,
      error: { kind: 'http', status: 403 },
      message: `HTTP 403: ${JIRA_CLIENT_MESSAGES.forbidden}`,
    });
  });

  it('names the rejected field for 400', async () => {
    const { client } = clientFor({
      status: 400,
      body: { errorMessages: [], errors: { customfield_10100: 'Field is not on the screen' } },
    });
    await expect(client.createTestSet(INPUT)).resolves.toMatchObject({
      ok: false,
      error: { kind: 'http', status: 400 },
      message: 'HTTP 400: Jira menolak field: customfield_10100',
    });
  });

  it('falls back to a generic 400 message when no field is named', async () => {
    const { client } = clientFor({ status: 400, body: { errorMessages: ['bad'], errors: {} } });
    await expect(client.createTestSet(INPUT)).resolves.toMatchObject({
      ok: false,
      error: { kind: 'http', status: 400 },
      message: `HTTP 400: ${JIRA_CLIENT_MESSAGES.badRequest}`,
    });
  });

  it('returns unauthorized for 401 and network when fetch throws', async () => {
    await expect(clientFor({ status: 401 }).client.createTestSet(INPUT)).resolves.toMatchObject({
      ok: false,
      error: { kind: 'http', status: 401 },
      message: `HTTP 401: ${JIRA_CLIENT_MESSAGES.unauthorized}`,
    });
    await expect(clientFor('throw').client.createTestSet(INPUT)).resolves.toMatchObject({
      ok: false,
      error: { kind: 'network' },
    });
  });

  it('rejects a malformed epic key or blank epic title without calling fetch', async () => {
    const { client, calls } = clientFor({ status: 201, body: CREATED });
    await expect(client.createTestSet({ ...INPUT, epicKey: 'sqabrimo-1' })).resolves.toMatchObject({
      ok: false,
      message: JIRA_CLIENT_MESSAGES.invalidKey,
    });
    await expect(client.createTestSet({ ...INPUT, epicSummary: '   ' })).resolves.toMatchObject({
      ok: false,
      message: JIRA_CLIENT_MESSAGES.epicSummaryMissing,
    });
    expect(calls).toHaveLength(0);
  });

  it('returns bad_response when the 201 body has no key', async () => {
    const { client } = clientFor({ status: 201, body: { id: '20001' } });
    await expect(client.createTestSet(INPUT)).resolves.toMatchObject({
      ok: false,
      error: { kind: 'bad_response' },
    });
  });
});

describe('jiraClient.createTestIssue (Requirement 93.2, 93.3, 93.4, 93.5, 98.2, 98.3)', () => {
  const TEST_SET_KEY = 'SQABRIMO26-9001';
  const WORKING_MONTHS = 'Desember 2026';
  const TCS = [
    {
      id: 'tc-1',
      name: 'Login dengan PIN benar',
      expectedResult: 'Dashboard tampil',
      steps: ['Buka aplikasi', 'Isi PIN', 'Tekan Masuk'],
    },
    {
      id: 'tc-2',
      name: 'Login dengan PIN salah',
      expectedResult: 'Muncul pesan PIN salah',
      steps: ['Buka aplikasi', 'Isi PIN salah'],
    },
  ];

  /** Fetch palsu dengan balasan berurutan per panggilan. Panggilan ekstra memakai balasan terakhir. */
  function sequenceFetch(replies: Array<{ status: number; body?: unknown } | 'throw'>) {
    const calls: Call[] = [];
    const fetchFn: JiraFetchFn = async (url, init) => {
      calls.push({ url, init });
      const reply = replies[Math.min(calls.length - 1, replies.length - 1)];
      if (reply === 'throw') throw new TypeError('Network request failed');
      return { status: reply.status, json: async () => reply.body };
    };
    return { fetchFn, calls };
  }

  const createdBody = (key: string) => ({ id: '1', key, self: 'https://jira.bri.co.id/rest/api/2/issue/1' });

  function bodyOf(call: Call): Record<string, any> {
    return JSON.parse(String(call.init?.body));
  }

  it('POSTs each TC with every required field and the Test Set link', async () => {
    const { fetchFn, calls } = sequenceFetch([
      { status: 201, body: createdBody('SQABRIMO26-9002') },
      { status: 201, body: createdBody('SQABRIMO26-9003') },
    ]);
    const client = createJiraClient(async () => PAT, fetchFn);
    const onCreated = jest.fn();

    const result = await client.createTestIssue({
      testSetKey: TEST_SET_KEY,
      workingMonths: WORKING_MONTHS,
      testCases: TCS,
      onCreated,
    });

    expect(result).toEqual({
      ok: true,
      created: [
        { tcId: 'tc-1', key: 'SQABRIMO26-9002' },
        { tcId: 'tc-2', key: 'SQABRIMO26-9003' },
      ],
    });
    expect(calls).toHaveLength(2);
    expect(calls[0].url).toBe('https://jira.bri.co.id/rest/api/2/issue');
    expect(calls[0].init?.method).toBe('POST');
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe(`Bearer ${PAT}`);

    const fields = bodyOf(calls[0]).fields;
    expect(fields.project).toEqual({ key: 'SQABRIMO26' });
    expect(fields.issuetype).toEqual({ name: 'Test' });
    expect(fields.summary).toBe('Login dengan PIN benar');
    expect(fields.customfield_16834).toBe('Dashboard tampil');
    expect(fields.customfield_11904).toEqual({ value: 'Desember 2026' });
    expect(fields.customfield_11400).toEqual({ value: 'Cucumber' });
    expect(fields.customfield_11402).toBe(
      'Given Buka aplikasi\nWhen Isi PIN\nAnd Tekan Masuk\nThen Dashboard tampil',
    );
    expect(fields.customfield_11407).toEqual([TEST_SET_KEY]);

    expect(onCreated.mock.calls).toEqual([
      ['tc-1', 'SQABRIMO26-9002'],
      ['tc-2', 'SQABRIMO26-9003'],
    ]);
  });

  it('uses the Working Months value passed by the caller', async () => {
    const { fetchFn, calls } = sequenceFetch([{ status: 201, body: createdBody('SQABRIMO26-9002') }]);
    const client = createJiraClient(async () => PAT, fetchFn);
    await client.createTestIssue({
      testSetKey: TEST_SET_KEY,
      workingMonths: 'Januari 2027',
      testCases: [TCS[0]],
      onCreated: () => undefined,
    });
    expect(bodyOf(calls[0]).fields.customfield_11904).toEqual({ value: 'Januari 2027' });
  });

  it('stops at the first failure and returns the keys already created', async () => {
    const { fetchFn, calls } = sequenceFetch([
      { status: 201, body: createdBody('SQABRIMO26-9002') },
      { status: 500 },
    ]);
    const client = createJiraClient(async () => PAT, fetchFn);
    const onCreated = jest.fn();
    const three = [...TCS, { ...TCS[0], id: 'tc-3' }];

    const result = await client.createTestIssue({
      testSetKey: TEST_SET_KEY,
      workingMonths: WORKING_MONTHS,
      testCases: three,
      onCreated,
    });

    expect(result).toMatchObject({
      ok: false,
      created: [{ tcId: 'tc-1', key: 'SQABRIMO26-9002' }],
      error: { kind: 'http', status: 500 },
      message: 'Jira mengembalikan HTTP 500',
    });
    expect(calls).toHaveLength(2);
    expect(onCreated.mock.calls).toEqual([['tc-1', 'SQABRIMO26-9002']]);
  });

  it('names the rejected field for 400 and keeps earlier keys', async () => {
    const { fetchFn } = sequenceFetch([
      { status: 201, body: createdBody('SQABRIMO26-9002') },
      { status: 400, body: { errors: { customfield_11402: 'Field is required' } } },
    ]);
    const client = createJiraClient(async () => PAT, fetchFn);
    await expect(
      client.createTestIssue({
        testSetKey: TEST_SET_KEY,
        workingMonths: WORKING_MONTHS,
        testCases: TCS,
        onCreated: () => undefined,
      }),
    ).resolves.toMatchObject({
      ok: false,
      created: [{ tcId: 'tc-1', key: 'SQABRIMO26-9002' }],
      error: { kind: 'http', status: 400 },
      message: 'HTTP 400: Jira menolak field: customfield_11402',
    });
  });

  it.each([
    [401, `HTTP 401: ${JIRA_CLIENT_MESSAGES.unauthorized}`],
    [403, `HTTP 403: ${JIRA_CLIENT_MESSAGES.forbidden}`],
    ['throw', JIRA_CLIENT_MESSAGES.network],
  ] as const)('reports %s as a failure with no keys created', async (reply, message) => {
    const { fetchFn } = sequenceFetch([reply === 'throw' ? 'throw' : { status: reply }]);
    const client = createJiraClient(async () => PAT, fetchFn);
    const onCreated = jest.fn();
    const result = await client.createTestIssue({
      testSetKey: TEST_SET_KEY,
      workingMonths: WORKING_MONTHS,
      testCases: TCS,
      onCreated,
    });
    expect(result).toMatchObject({ ok: false, created: [], message });
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('sends nothing when the caller passes no TC (already-keyed TCs are filtered by the caller)', async () => {
    const { fetchFn, calls } = sequenceFetch([{ status: 201, body: createdBody('SQABRIMO26-9002') }]);
    const client = createJiraClient(async () => PAT, fetchFn);
    await expect(
      client.createTestIssue({
        testSetKey: TEST_SET_KEY,
        workingMonths: WORKING_MONTHS,
        testCases: [],
        onCreated: () => undefined,
      }),
    ).resolves.toEqual({ ok: true, created: [] });
    expect(calls).toHaveLength(0);
  });

  it('rejects a malformed Test Set key or blank Working Months without calling fetch', async () => {
    const { fetchFn, calls } = sequenceFetch([{ status: 201, body: createdBody('SQABRIMO26-9002') }]);
    const client = createJiraClient(async () => PAT, fetchFn);
    const onCreated = () => undefined;
    await expect(
      client.createTestIssue({ testSetKey: 'sqabrimo-1', workingMonths: WORKING_MONTHS, testCases: TCS, onCreated }),
    ).resolves.toMatchObject({ ok: false, message: JIRA_CLIENT_MESSAGES.invalidKey });
    await expect(
      client.createTestIssue({ testSetKey: TEST_SET_KEY, workingMonths: '  ', testCases: TCS, onCreated }),
    ).resolves.toMatchObject({ ok: false, message: JIRA_CLIENT_MESSAGES.workingMonthsMissing });
    expect(calls).toHaveLength(0);
  });

  it('returns bad_response when a 201 body has no key and keeps the PAT out of body and result', async () => {
    const { fetchFn, calls } = sequenceFetch([{ status: 201, body: { id: '1' } }]);
    const client = createJiraClient(async () => PAT, fetchFn);
    const result = await client.createTestIssue({
      testSetKey: TEST_SET_KEY,
      workingMonths: WORKING_MONTHS,
      testCases: TCS,
      onCreated: () => undefined,
    });
    expect(result).toMatchObject({ ok: false, created: [], error: { kind: 'bad_response' } });
    expect(String(calls[0].init?.body)).not.toContain(PAT);
    expect(JSON.stringify(result)).not.toContain(PAT);
  });
});

describe('jiraClient.linkIssueToEpic (Requirement 98.1, 98.4)', () => {
  const INPUT = { epicKey: 'SQABRIMO26-9377', issueKey: 'SQABRIMO26-9001' };

  it('POSTs the issue to the Agile epic endpoint and accepts 204 without a body', async () => {
    const calls: Call[] = [];
    const fetchFn: JiraFetchFn = async (url, init) => {
      calls.push({ url, init });
      // 204 tanpa body: json() tidak boleh dipanggil.
      return { status: 204, json: async () => { throw new SyntaxError('Unexpected end of JSON input'); } };
    };
    const client = createJiraClient(async () => PAT, fetchFn);
    await expect(client.linkIssueToEpic(INPUT)).resolves.toEqual({ ok: true, value: null });

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://jira.bri.co.id/rest/agile/1.0/epic/SQABRIMO26-9377/issue');
    expect(calls[0].init?.method).toBe('POST');
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ issues: ['SQABRIMO26-9001'] });
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe(`Bearer ${PAT}`);
    expect(String(calls[0].init?.body)).not.toContain(PAT);
  });

  it('rejects invalid keys before calling fetch', async () => {
    const { client, calls } = clientFor({ status: 204 });
    for (const bad of [
      { epicKey: 'bad', issueKey: INPUT.issueKey },
      { epicKey: INPUT.epicKey, issueKey: '../x' },
    ]) {
      await expect(client.linkIssueToEpic(bad)).resolves.toMatchObject({
        ok: false,
        message: JIRA_CLIENT_MESSAGES.invalidKey,
      });
    }
    expect(calls).toHaveLength(0);
  });


  it('includes errorMessages for 400 and does not fall back', async () => {
    const { client, calls } = clientFor({ status: 400, body: { errorMessages: ['Issue type not allowed'] } });
    await expect(client.linkIssueToEpic(INPUT)).resolves.toMatchObject({
      ok: false,
      error: { kind: 'http', status: 400 },
      message: `HTTP 400: ${JIRA_CLIENT_MESSAGES.badRequest}: Issue type not allowed`,
    });
    expect(calls).toHaveLength(1);
  });

  it('returns network without fallback when the agile POST throws', async () => {
    const { client, calls } = clientFor('throw');
    await expect(client.linkIssueToEpic(INPUT)).resolves.toMatchObject({
      ok: false,
      error: { kind: 'network' },
      message: JIRA_CLIENT_MESSAGES.network,
    });
    expect(calls).toHaveLength(1);
  });

  it('does not call fetch when the PAT is missing', async () => {
    const { client, calls } = clientFor({ status: 204 }, null);
    await expect(client.linkIssueToEpic(INPUT)).resolves.toMatchObject({
      ok: false,
      message: JIRA_CLIENT_MESSAGES.patMissing,
    });
    expect(calls).toHaveLength(0);
  });

  describe('fallback PUT edit issue (Requirement 98.6, 98.7)', () => {
    type R = { status: number; body?: unknown } | 'throw';
    function seq(replies: R[]) {
      const calls: Call[] = [];
      const fetchFn: JiraFetchFn = async (url, init) => {
        calls.push({ url, init });
        const reply = replies[Math.min(calls.length - 1, replies.length - 1)];
        if (reply === 'throw') throw new TypeError('Network request failed');
        return {
          status: reply.status,
          json: async () => {
            if (reply.body === undefined) throw new SyntaxError('Unexpected end of JSON input');
            return reply.body;
          },
        };
      };
      return { client: createJiraClient(async () => PAT, fetchFn), calls };
    }

    it.each([401, 403, 404])('falls back to PUT when the agile POST returns %i', async (status) => {
      const { client, calls } = seq([{ status }, { status: 204 }]);
      await expect(client.linkIssueToEpic(INPUT)).resolves.toEqual({ ok: true, value: null });

      expect(calls).toHaveLength(2);
      expect(calls[1].url).toBe('https://jira.bri.co.id/rest/api/2/issue/SQABRIMO26-9001');
      expect(calls[1].init?.method).toBe('PUT');
      expect(JSON.parse(String(calls[1].init?.body))).toEqual({
        fields: { customfield_10100: 'SQABRIMO26-9377' },
      });
      expect((calls[1].init?.headers as Record<string, string>).Authorization).toBe(`Bearer ${PAT}`);
      expect(String(calls[1].init?.body)).not.toContain(PAT);
    });

    it('does not fall back when the agile POST returns 400 or 500', async () => {
      for (const status of [400, 500]) {
        const { client, calls } = seq([{ status }, { status: 204 }]);
        await expect(client.linkIssueToEpic(INPUT)).resolves.toMatchObject({
          ok: false,
          error: { kind: 'http', status },
        });
        expect(calls).toHaveLength(1);
      }
    });

    it('names both attempts and their HTTP statuses when the fallback also fails', async () => {
      const { client, calls } = seq([{ status: 404 }, { status: 403 }]);
      const r = await client.linkIssueToEpic(INPUT);
      expect(calls).toHaveLength(2);
      expect(r).toMatchObject({ ok: false, error: { kind: 'http', status: 403 } });
      if (r.ok) throw new Error('expected failure');
      expect(r.message).toBe(
        `Agile API: HTTP 404: ${JIRA_CLIENT_MESSAGES.notFound}; edit issue: HTTP 403: ${JIRA_CLIENT_MESSAGES.forbidden}`,
      );
    });

    it('shows reason and message of a gateway 401 without leaking the PAT', async () => {
      const gateway = { code: 401, reason: 'Unauthorized', message: 'Access Denied' };
      const { client } = seq([{ status: 401, body: gateway }, { status: 401, body: gateway }]);
      const r = await client.linkIssueToEpic(INPUT);
      if (r.ok) throw new Error('expected failure');
      expect(r.message).toContain('HTTP 401');
      expect(r.message).toContain('Unauthorized');
      expect(r.message).toContain('Access Denied');
      expect(r.message).not.toContain(PAT);
      expect(JSON.stringify(r)).not.toContain(PAT);
    });

    it('masks a PAT echoed back inside a gateway body', async () => {
      const gateway = { code: 401, reason: 'Unauthorized', message: `bad token ${PAT}` };
      const { client } = seq([{ status: 401, body: gateway }, { status: 401, body: gateway }]);
      const r = await client.linkIssueToEpic(INPUT);
      if (r.ok) throw new Error('expected failure');
      expect(r.message).toContain('Unauthorized');
      expect(r.message).not.toContain(PAT);
    });
  });
});
