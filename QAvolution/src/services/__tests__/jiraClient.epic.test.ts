// Phase 11 task 35.1: createEpic (Requirement 26.1 sampai 26.4).
// Fetch palsu dan PAT palsu. Tidak ada request ke Jira sungguhan.
import fc from 'fast-check';
import {
  createJiraClient,
  JIRA_CLIENT_MESSAGES,
  JIRA_PROJECT_KEY_PATTERN,
  JIRA_WORKING_MONTHS_FIELD,
} from '../jiraClient';
import type { JiraFetchFn } from '../jira';
import { translateMessage } from '../../i18n/messages';

const PAT = 'jira-pat-Zq9Wx2';
const BASE = 'https://jira.bri.co.id';
const PROJECT = 'SQABRIMO26';
const EPIC_TYPE_ID = '10000';
const EPIC_NAME_ID = 'customfield_10102';
const INPUT = { projectKey: PROJECT, summary: 'Fast Onboarding', workingMonths: '12-Dec' };

const NEW_META_PATH = `/rest/api/2/issue/createmeta/${PROJECT}/issuetypes/${EPIC_TYPE_ID}`;
const LEGACY_META_PATH = '/rest/api/2/issue/createmeta?';

type Reply = { status: number; body?: unknown; badJson?: boolean } | 'throw';
type Route = { match: (url: string, method: string) => boolean; reply: Reply };
type Call = { url: string; method: string; body: unknown };

function setup(routes: Route[]) {
  const calls: Call[] = [];
  const fetchFn: JiraFetchFn = async (url, init) => {
    const method = init?.method ?? 'GET';
    calls.push({ url, method, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
    const route = routes.find((r) => r.match(url, method));
    if (route === undefined) return { status: 500, json: async () => ({}) };
    const reply = route.reply;
    if (reply === 'throw') throw new TypeError('Network request failed');
    return {
      status: reply.status,
      json: async () => {
        if (reply.badJson) throw new SyntaxError('Unexpected token <');
        return reply.body;
      },
    };
  };
  return { client: createJiraClient(async () => PAT, fetchFn), calls };
}

const get = (path: string, reply: Reply): Route => ({
  match: (url, method) => method === 'GET' && url.startsWith(BASE + path),
  reply,
});
const post = (reply: Reply): Route => ({
  match: (url, method) => method === 'POST' && url === `${BASE}/rest/api/2/issue`,
  reply,
});

const ISSUE_TYPES = get('/rest/api/2/issuetype', {
  status: 200,
  body: [
    { id: '1', name: 'Bug' },
    { id: EPIC_TYPE_ID, name: 'Epic' },
  ],
});

type MetaField = { fieldId: string; name?: string; required: boolean; hasDefaultValue?: boolean; schema?: unknown };

const field = (fieldId: string, name: string | undefined, required: boolean, extra: Partial<MetaField> = {}) => ({
  fieldId,
  ...(name !== undefined ? { name } : {}),
  required,
  ...extra,
});

const BASE_FIELDS = [
  field('project', 'Project', true),
  field('issuetype', 'Issue Type', true),
  field('summary', 'Summary', true),
  field('reporter', 'Reporter', true),
  field('priority', 'Priority', true, { hasDefaultValue: true }),
  field('description', 'Description', false),
];

const newMeta = (fields: unknown[]): Route =>
  get(NEW_META_PATH, { status: 200, body: { startAt: 0, maxResults: 100, total: fields.length, isLast: true, values: fields } });

const created = post({ status: 201, body: { id: '777', key: `${PROJECT}-9500` } });

const posts = (calls: Call[]) => calls.filter((c) => c.method === 'POST');

describe('jiraClient.createEpic sukses (Requirement 26.1, 26.2)', () => {
  it('membaca createmeta baru lalu POST dengan summary, Epic Name, dan Working Months wajib', async () => {
    const { client, calls } = setup([
      ISSUE_TYPES,
      newMeta([
        ...BASE_FIELDS,
        field(EPIC_NAME_ID, 'Epic Name', true),
        field(JIRA_WORKING_MONTHS_FIELD, 'Working Months', true),
      ]),
      created,
    ]);
    await expect(client.createEpic(INPUT)).resolves.toEqual({ ok: true, value: `${PROJECT}-9500` });

    expect(calls.map((c) => `${c.method} ${c.url.replace(BASE, '')}`)).toEqual([
      'GET /rest/api/2/issuetype',
      `GET ${NEW_META_PATH}?startAt=0&maxResults=100`,
      'POST /rest/api/2/issue',
    ]);
    expect(posts(calls)[0].body).toEqual({
      fields: {
        project: { key: PROJECT },
        issuetype: { id: EPIC_TYPE_ID },
        summary: 'Fast Onboarding',
        [EPIC_NAME_ID]: 'Fast Onboarding',
        [JIRA_WORKING_MONTHS_FIELD]: { value: '12-Dec' },
      },
    });
    expect(JSON.stringify(posts(calls)[0].body)).not.toContain(PAT);
  });

  it('Working Months tidak dikirim bila tidak wajib, juga bila tidak ada di createmeta', async () => {
    for (const extra of [[field(JIRA_WORKING_MONTHS_FIELD, 'Working Months', false)], []]) {
      const { client, calls } = setup([
        ISSUE_TYPES,
        newMeta([...BASE_FIELDS, field(EPIC_NAME_ID, 'Epic Name', true), ...extra]),
        created,
      ]);
      const r = await client.createEpic({ ...INPUT, workingMonths: '' });
      expect(r).toEqual({ ok: true, value: `${PROJECT}-9500` });
      const fields = (posts(calls)[0].body as { fields: Record<string, unknown> }).fields;
      expect(fields).not.toHaveProperty(JIRA_WORKING_MONTHS_FIELD);
      expect(fields[EPIC_NAME_ID]).toBe('Fast Onboarding');
    }
  });

  it('Working Months wajib tetapi kosong: gagal tanpa POST', async () => {
    const { client, calls } = setup([
      ISSUE_TYPES,
      newMeta([...BASE_FIELDS, field(EPIC_NAME_ID, 'Epic Name', true), field(JIRA_WORKING_MONTHS_FIELD, 'WM', true)]),
      created,
    ]);
    const r = await client.createEpic({ ...INPUT, workingMonths: '  ' });
    expect(r).toMatchObject({ ok: false, message: JIRA_CLIENT_MESSAGES.workingMonthsMissing });
    expect(posts(calls)).toHaveLength(0);
  });

  it('id Epic Name dicari lewat listFields bila createmeta tidak memberi nama field', async () => {
    const { client, calls } = setup([
      ISSUE_TYPES,
      newMeta([...BASE_FIELDS, field(EPIC_NAME_ID, undefined, true)]),
      get('/rest/api/2/field', {
        status: 200,
        body: [
          { id: 'summary', name: 'Summary' },
          { id: EPIC_NAME_ID, name: 'Epic Name' },
        ],
      }),
      created,
    ]);
    await expect(client.createEpic(INPUT)).resolves.toEqual({ ok: true, value: `${PROJECT}-9500` });
    expect(calls.some((c) => c.url === `${BASE}/rest/api/2/field`)).toBe(true);
    expect((posts(calls)[0].body as { fields: Record<string, unknown> }).fields[EPIC_NAME_ID]).toBe('Fast Onboarding');
  });
});

describe('jiraClient.createEpic field wajib lain (Requirement 26.3)', () => {
  it('gagal tanpa POST dan menyebut nama field', async () => {
    const { client, calls } = setup([
      ISSUE_TYPES,
      newMeta([
        ...BASE_FIELDS,
        field(EPIC_NAME_ID, 'Epic Name', true),
        field('components', 'Component/s', true),
        field('customfield_12000', 'Squad', true),
      ]),
      created,
    ]);
    const r = await client.createEpic(INPUT);
    expect(r).toMatchObject({
      ok: false,
      message: JIRA_CLIENT_MESSAGES.epicRequiredFields(['Component/s (components)', 'Squad (customfield_12000)']),
    });
    expect(posts(calls)).toHaveLength(0);
    if (!r.ok) expect(translateMessage(r.message)).toContain('Required Epic fields');
  });
});

describe('jiraClient.createEpic cadangan createmeta lama (Requirement 26.2)', () => {
  const legacyBody = {
    projects: [
      {
        key: PROJECT,
        issuetypes: [
          {
            id: '10500',
            name: 'Epic',
            fields: {
              summary: { required: true, name: 'Summary' },
              issuetype: { required: true, name: 'Issue Type' },
              project: { required: true, name: 'Project' },
              [EPIC_NAME_ID]: { required: true, name: 'Epic Name' },
              [JIRA_WORKING_MONTHS_FIELD]: { required: true, name: 'Working Months' },
            },
          },
        ],
      },
    ],
  };

  it.each<[string, Reply]>([
    ['404', { status: 404 }],
    ['405', { status: 405 }],
    ['bentuk tidak dikenali', { status: 200, body: { fields: {} } }],
    ['JSON rusak', { status: 200, badJson: true }],
  ])('endpoint baru %s: memakai createmeta lama', async (_label, reply) => {
    const { client, calls } = setup([
      ISSUE_TYPES,
      get(NEW_META_PATH, reply),
      get(LEGACY_META_PATH, { status: 200, body: legacyBody }),
      created,
    ]);
    await expect(client.createEpic(INPUT)).resolves.toEqual({ ok: true, value: `${PROJECT}-9500` });
    const legacy = calls.find((c) => c.url.startsWith(BASE + LEGACY_META_PATH));
    expect(legacy?.url).toBe(
      `${BASE}/rest/api/2/issue/createmeta?projectKeys=${PROJECT}&issuetypeNames=Epic&expand=projects.issuetypes.fields`,
    );
    expect(posts(calls)[0].body).toEqual({
      fields: {
        project: { key: PROJECT },
        issuetype: { id: '10500' },
        summary: 'Fast Onboarding',
        [EPIC_NAME_ID]: 'Fast Onboarding',
        [JIRA_WORKING_MONTHS_FIELD]: { value: '12-Dec' },
      },
    });
  });

  it('tipe Epic tidak ada di daftar global: langsung createmeta lama', async () => {
    const { client, calls } = setup([
      get('/rest/api/2/issuetype', { status: 200, body: [{ id: '1', name: 'Bug' }] }),
      get(LEGACY_META_PATH, { status: 200, body: legacyBody }),
      created,
    ]);
    await expect(client.createEpic(INPUT)).resolves.toEqual({ ok: true, value: `${PROJECT}-9500` });
    expect(calls.some((c) => c.url.includes('/issuetypes/'))).toBe(false);
  });

  it('tipe Epic tidak tersedia di project: pesan jelas tanpa POST', async () => {
    const { client, calls } = setup([
      ISSUE_TYPES,
      get(NEW_META_PATH, { status: 404 }),
      get(LEGACY_META_PATH, { status: 200, body: { projects: [{ key: PROJECT, issuetypes: [] }] } }),
      created,
    ]);
    const r = await client.createEpic(INPUT);
    expect(r).toMatchObject({ ok: false, message: JIRA_CLIENT_MESSAGES.epicTypeMissing(PROJECT) });
    expect(posts(calls)).toHaveLength(0);
    if (!r.ok) expect(translateMessage(r.message)).toBe(`Epic issue type is not available in project ${PROJECT}`);
  });
});

describe('jiraClient.createEpic project tidak ditemukan (Requirement 26.4)', () => {
  it.each<[string, Reply, string]>([
    ['404', { status: 404 }, `HTTP 404: ${JIRA_CLIENT_MESSAGES.projectNotFound(PROJECT)}`],
    ['projects kosong', { status: 200, body: { projects: [] } }, JIRA_CLIENT_MESSAGES.projectNotFound(PROJECT)],
  ])('createmeta lama %s: pesan project tidak ditemukan tanpa POST', async (_label, reply, message) => {
    const { client, calls } = setup([ISSUE_TYPES, get(NEW_META_PATH, { status: 404 }), get(LEGACY_META_PATH, reply), created]);
    const r = await client.createEpic(INPUT);
    expect(r).toMatchObject({ ok: false, message });
    expect(posts(calls)).toHaveLength(0);
    if (!r.ok) expect(translateMessage(r.message)).toContain(`Jira project ${PROJECT} not found`);
  });
});

describe('jiraClient.createEpic galat HTTP dan respons rusak', () => {
  const ready = [ISSUE_TYPES, newMeta([...BASE_FIELDS, field(EPIC_NAME_ID, 'Epic Name', true)])];

  it('400 dari POST menyebut field yang ditolak', async () => {
    const { client } = setup([...ready, post({ status: 400, body: { errors: { [EPIC_NAME_ID]: 'too long' } } })]);
    await expect(client.createEpic(INPUT)).resolves.toMatchObject({
      ok: false,
      error: { kind: 'http', status: 400 },
      message: `HTTP 400: ${JIRA_CLIENT_MESSAGES.badRequestFields([EPIC_NAME_ID])}`,
    });
  });

  it.each<[number, string]>([
    [401, `HTTP 401: ${JIRA_CLIENT_MESSAGES.unauthorized}`],
    [403, `HTTP 403: ${JIRA_CLIENT_MESSAGES.forbidden}`],
  ])('POST %i: status di depan pesan', async (status, message) => {
    const { client } = setup([...ready, post({ status })]);
    await expect(client.createEpic(INPUT)).resolves.toMatchObject({ ok: false, error: { status }, message });
  });

  it.each<[number, string]>([
    [401, `HTTP 401: ${JIRA_CLIENT_MESSAGES.unauthorized}`],
    [403, `HTTP 403: ${JIRA_CLIENT_MESSAGES.forbidden}`],
  ])('createmeta %i: gagal tanpa cadangan dan tanpa POST', async (status, message) => {
    const { client, calls } = setup([ISSUE_TYPES, get(NEW_META_PATH, { status }), created]);
    await expect(client.createEpic(INPUT)).resolves.toMatchObject({ ok: false, message });
    expect(calls.some((c) => c.url.startsWith(BASE + LEGACY_META_PATH))).toBe(false);
    expect(posts(calls)).toHaveLength(0);
  });

  it('401 saat membaca tipe issue: gagal tanpa POST', async () => {
    const { client, calls } = setup([get('/rest/api/2/issuetype', { status: 401 }), created]);
    await expect(client.createEpic(INPUT)).resolves.toMatchObject({
      ok: false,
      message: `HTTP 401: ${JIRA_CLIENT_MESSAGES.unauthorized}`,
    });
    expect(calls).toHaveLength(1);
  });

  it('PAT tidak pernah ada di pesan, juga pada 401 gateway', async () => {
    const { client } = setup([
      ...ready,
      post({ status: 401, body: { code: 401, reason: `Bearer ${PAT}`, message: `token ${PAT} ditolak` } }),
    ]);
    const r = await client.createEpic(INPUT);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.message.startsWith('HTTP 401: ')).toBe(true);
      expect(r.message).not.toContain(PAT);
    }
  });

  it.each<[string, Reply]>([
    ['key tidak valid', { status: 201, body: { key: 'bukan-key' } }],
    ['tanpa key', { status: 201, body: { id: '1' } }],
    ['JSON rusak', { status: 201, badJson: true }],
  ])('respons POST rusak (%s): badResponse', async (_label, reply) => {
    const { client } = setup([...ready, post(reply)]);
    await expect(client.createEpic(INPUT)).resolves.toMatchObject({
      ok: false,
      message: JIRA_CLIENT_MESSAGES.badResponse,
    });
  });

  it('createmeta lama rusak: badResponse tanpa POST', async () => {
    const { client, calls } = setup([
      ISSUE_TYPES,
      get(NEW_META_PATH, { status: 404 }),
      get(LEGACY_META_PATH, { status: 200, body: { foo: 1 } }),
      created,
    ]);
    await expect(client.createEpic(INPUT)).resolves.toMatchObject({ ok: false, message: JIRA_CLIENT_MESSAGES.badResponse });
    expect(posts(calls)).toHaveLength(0);
  });

  it('jaringan putus: pesan jaringan', async () => {
    const { client } = setup([get('/rest/api/2/issuetype', 'throw')]);
    await expect(client.createEpic(INPUT)).resolves.toMatchObject({
      ok: false,
      error: { kind: 'network' },
      message: JIRA_CLIENT_MESSAGES.network,
    });
  });
});

describe('jiraClient.createEpic validasi lokal (Requirement 26.4)', () => {
  it('project key tidak valid ditolak tanpa request sama sekali (properti)', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.oneof(fc.string(), fc.constantFrom('', 'S', 'sqabrimo26', '1SQA', 'SQA-26', ' SQABRIMO26', 'SQA BRIMO', 'A'.repeat(31))),
        async (projectKey) => {
          fc.pre(!JIRA_PROJECT_KEY_PATTERN.test(projectKey));
          const { client, calls } = setup([ISSUE_TYPES, created]);
          const r = await client.createEpic({ ...INPUT, projectKey });
          expect(r).toMatchObject({ ok: false, message: JIRA_CLIENT_MESSAGES.projectKeyInvalid });
          expect(calls).toHaveLength(0);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('summary kosong ditolak tanpa request', async () => {
    const { client, calls } = setup([ISSUE_TYPES, created]);
    await expect(client.createEpic({ ...INPUT, summary: '   ' })).resolves.toMatchObject({
      ok: false,
      message: JIRA_CLIENT_MESSAGES.epicSummaryMissing,
    });
    expect(calls).toHaveLength(0);
  });

  it('pesan validasi punya terjemahan en', () => {
    expect(translateMessage(JIRA_CLIENT_MESSAGES.projectKeyInvalid)).toBe('Invalid Jira project key, e.g. SQABRIMO26');
    expect(translateMessage(JIRA_CLIENT_MESSAGES.workingMonthsMissing)).not.toBe(JIRA_CLIENT_MESSAGES.workingMonthsMissing);
  });
});
