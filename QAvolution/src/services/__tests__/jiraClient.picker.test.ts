import fc from 'fast-check';
import {
  createJiraClient,
  JIRA_CLIENT_MESSAGES,
  JIRA_PICKER_TASK_JQL,
  parsePickerIssues,
  stripHtmlTags,
  type JiraLoadPat,
} from '../jiraClient';
import { JIRA_BASE_URL, type JiraFetchFn } from '../jira';

// Fetch palsu dan PAT palsu. Tidak ada request ke Jira sungguhan.
const PAT = 'jira-pat-Zq9Wx2';
const KEY_PATTERN = /^[A-Z][A-Z0-9_]*-\d+$/;
const TAG_PATTERN = /<[^>]*>/;
type Call = { url: string; init: RequestInit | undefined };
type Reply = { status: number; body?: unknown } | 'throw';

function setup(reply: Reply, loadPat: JiraLoadPat = async () => PAT) {
  const calls: Call[] = [];
  const fetchFn: JiraFetchFn = async (url, init) => {
    calls.push({ url, init });
    if (reply === 'throw') throw new TypeError('Network request failed');
    return { status: reply.status, json: async () => reply.body };
  };
  return { client: createJiraClient(loadPat, fetchFn), calls };
}

function headersOf(call: Call): Record<string, string> {
  return (call.init?.headers ?? {}) as Record<string, string>;
}

// Generator body picker: key valid, tidak valid, atau bukan string; summary bertag HTML acak;
// summaryText ada atau tidak; pool key kecil agar issue ganda antar section sering muncul.
const keyArb = fc.constantFrom<unknown>(
  'BRIMO25-1',
  'BRIMO25-2',
  'SQA_1-30',
  ' BRIMO25-7 ',
  'brimo25-1',
  'BRIMO25',
  '-1',
  'BRIMO25-x',
  '',
  '   ',
  5,
  null,
  undefined,
);
const tagArb = fc.constantFrom('<b>', '</b>', '<span class="hl">', '</span>', '<em>', '<br/>', '<', '>');
const htmlTextArb = fc
  .array(fc.oneof(fc.string({ maxLength: 8 }), tagArb), { maxLength: 6 })
  .map((parts) => parts.join(''));
const textFieldArb = fc.oneof(htmlTextArb, fc.constant(undefined), fc.integer());
const issueArb = fc.oneof(
  { weight: 8, arbitrary: fc.record({ key: keyArb, summary: textFieldArb, summaryText: textFieldArb }) },
  { weight: 1, arbitrary: fc.constantFrom<unknown>(null, 'BRIMO25-9', 3) },
);
const sectionArb = fc.oneof(
  { weight: 6, arbitrary: fc.record({ label: fc.string({ maxLength: 5 }), issues: fc.array(issueArb, { maxLength: 6 }) }) },
  { weight: 1, arbitrary: fc.constantFrom<unknown>(null, {}, { issues: 'x' }, []) },
);
const bodyArb = fc.record({ sections: fc.array(sectionArb, { maxLength: 4 }) });

/** Urutan kemunculan pertama key valid, dihitung terpisah dari implementasi. */
function expectedKeys(body: { sections: unknown[] }): string[] {
  const keys: string[] = [];
  for (const section of body.sections) {
    const issues = (section as { issues?: unknown } | null)?.issues;
    if (!Array.isArray(issues)) continue;
    for (const issue of issues) {
      if (typeof issue !== 'object' || issue === null) continue;
      const raw = (issue as { key?: unknown }).key;
      if (typeof raw !== 'string') continue;
      const key = raw.trim();
      if (KEY_PATTERN.test(key) && !keys.includes(key)) keys.push(key);
    }
  }
  return keys;
}

describe('jiraClient.pickIssues properties', () => {
  // Feature: phase12-enhancement-2, Property 7: Parsing respons issue picker
  // **Validates: Requirements 67.8**
  it('returns parsePickerIssues(body) with valid unique keys in first-seen order and tag-free titles', async () => {
    await fc.assert(
      fc.asyncProperty(bodyArb, async (body) => {
        const { client, calls } = setup({ status: 200, body });
        const r = await client.pickIssues({ query: 'BRIMO' });
        expect(calls).toHaveLength(1);
        expect(r).toEqual({ ok: true, value: parsePickerIssues(body) });
        if (!r.ok) return;
        const keys = r.value.map((i) => i.key);
        expect(keys).toEqual(expectedKeys(body));
        expect(new Set(keys).size).toBe(keys.length);
        for (const item of r.value) {
          expect(item.key).toMatch(KEY_PATTERN);
          expect(item.title).not.toMatch(TAG_PATTERN);
        }
      }),
      { numRuns: 100 },
    );
  });
});

describe('jiraClient.pickIssues examples', () => {
  const OK_BODY = { sections: [{ issues: [{ key: 'BRIMO25-1', summary: 'Login' }] }] };

  it('sends GET to the picker on JIRA_BASE_URL with the default Task JQL and a Bearer PAT', async () => {
    const { client, calls } = setup({ status: 200, body: OK_BODY });
    const r = await client.pickIssues({ query: '  BRIMO 25 login  ' });
    expect(r).toEqual({ ok: true, value: [{ key: 'BRIMO25-1', title: 'Login' }] });
    expect(calls).toHaveLength(1);
    const { url, init } = calls[0];
    expect(url.startsWith(`${JIRA_BASE_URL}/`)).toBe(true);
    expect(url).toBe(
      `${JIRA_BASE_URL}/rest/api/2/issue/picker?query=BRIMO%2025%20login` +
        '&currentJQL=issuetype%20%3D%20Task&showSubTasks=false&showSubTaskParent=false',
    );
    expect(JIRA_PICKER_TASK_JQL).toBe('issuetype = Task');
    expect(init?.method).toBe('GET');
    expect(init?.body).toBeUndefined();
    expect(headersOf(calls[0]).Authorization).toBe(`Bearer ${PAT}`);
    expect(url).not.toContain(PAT);
    expect(JSON.stringify(r)).not.toContain(PAT);
  });

  it('encodes a custom currentJql', async () => {
    const jql = 'project = BRIMO25 AND issuetype = Task';
    const { client, calls } = setup({ status: 200, body: OK_BODY });
    await client.pickIssues({ query: 'BRIMO25-1', currentJql: jql });
    expect(calls[0].url).toContain(`currentJQL=${encodeURIComponent(jql)}&`);
    expect(calls[0].url).toContain('showSubTasks=false');
    expect(calls[0].url).toContain('showSubTaskParent=false');
  });

  it('prefers summaryText over summary and strips tags from both', async () => {
    const { client } = setup({
      status: 200,
      body: {
        sections: [
          { issues: [{ key: 'BRIMO25-1', summary: '<b>BRIMO</b>25 lama', summaryText: 'Teks <em>baru</em>' }] },
          { issues: [{ key: 'BRIMO25-2', summary: '<b>BRIMO</b>25 task' }, { key: 'BRIMO25-1', summary: 'ganda' }] },
        ],
      },
    });
    expect(await client.pickIssues({ query: 'BRIMO' })).toEqual({
      ok: true,
      value: [
        { key: 'BRIMO25-1', title: 'Teks baru' },
        { key: 'BRIMO25-2', title: 'BRIMO25 task' },
      ],
    });
  });

  it('strips HTML tags', () => {
    expect(stripHtmlTags('<b>BRIMO</b>25 task')).toBe('BRIMO25 task');
  });

  it.each([null, [], {}, { sections: 1 }])('returns badResponse for body %j', async (body) => {
    const { client } = setup({ status: 200, body });
    expect(await client.pickIssues({ query: 'BRIMO' })).toMatchObject({
      ok: false,
      error: { kind: 'bad_response' },
      message: JIRA_CLIENT_MESSAGES.badResponse,
    });
  });

  it.each<[Reply, string]>([
    [{ status: 401 }, JIRA_CLIENT_MESSAGES.unauthorized],
    [{ status: 403 }, JIRA_CLIENT_MESSAGES.forbidden],
    [{ status: 404 }, JIRA_CLIENT_MESSAGES.notFound],
    [{ status: 500 }, JIRA_CLIENT_MESSAGES.httpStatus(500)],
    ['throw', JIRA_CLIENT_MESSAGES.network],
  ])('maps %j like searchUsers without leaking the PAT', async (reply, message) => {
    const picked = await setup(reply).client.pickIssues({ query: 'BRIMO' });
    const users = await setup(reply).client.searchUsers({ query: 'BRIMO' });
    expect(picked).toMatchObject({ ok: false, message });
    expect(picked).toEqual(users);
    expect(JSON.stringify(picked)).not.toContain(PAT);
  });

  it('returns ok [] without a request for a blank query', async () => {
    const { client, calls } = setup({ status: 200, body: OK_BODY });
    expect(await client.pickIssues({ query: '   ' })).toEqual({ ok: true, value: [] });
    expect(calls).toHaveLength(0);
  });

  it('returns patMissing without a request when no PAT is stored', async () => {
    const { client, calls } = setup({ status: 200, body: OK_BODY }, async () => null);
    const r = await client.pickIssues({ query: 'BRIMO' });
    expect(r).toMatchObject({ ok: false, message: JIRA_CLIENT_MESSAGES.patMissing });
    expect(calls).toHaveLength(0);
  });
});
