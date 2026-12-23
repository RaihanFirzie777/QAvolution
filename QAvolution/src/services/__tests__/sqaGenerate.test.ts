// Phase 11 Part 4 task 36.2: orkestrator SQA Generate dengan klien Jira dan Confluence palsu, tanpa jaringan.
// **Validates: Requirements 27.2, 27.3, 27.4, 27.5, 27.6, 27.7**
import * as fs from 'fs';
import * as path from 'path';
import fc from 'fast-check';

import type { ClientResult, ConfluenceClient, ConfluenceError } from '../confluence';
import type { PublishDeps } from '../confluencePublish';
import type { JiraCreateTestIssueResult, JiraClient } from '../jiraClient';
import { SC_PROP_META } from '../scCollab';
import { generateSqaFromScPage, resumeOf, SQA_RUN_KEYS, SQA_STEPS } from '../sqaGenerate';
import type { SqaGenerateDeps, SqaGenerateFail, SqaGenerateInput, SqaStep } from '../sqaGenerate';
import { DICT } from '../../i18n/locales';
import type { RunResult, ScenarioTestCase } from '../../types/scenario';
import { buildConfluenceStorageBody } from '../../utils/confluenceBody';
import { parseScPage } from '../../utils/confluenceTcParse';
import type { ParsedScTc } from '../../utils/confluenceTcParse';
import { patchJiraMacrosInScBody } from '../../utils/scPageJiraPatch';
import { SQA_ERROR_KEYS } from '../../utils/sqaGenerate';

const JIRA_PAT = 'jira-pat-secret';
const CONF_PAT = 'conf-pat-secret';
const PAGE_ID = '777';
const LINK = `https://confluence.bri.co.id/pages/viewpage.action?pageId=${PAGE_ID}`;
const NOW = new Date(2026, 11, 3);

type TcSpec = { name: string; steps: string[]; expectedResult: string; result?: RunResult | null };

function tcOf(n: number, spec: TcSpec): ScenarioTestCase {
  return {
    id: `local${n}`,
    projectId: 'PRJ',
    functionName: 'Transfer',
    name: spec.name,
    testData: '',
    steps: spec.steps,
    expectedResult: spec.expectedResult,
    order: n,
  };
}

function bodyOf(specs: TcSpec[]): string {
  return buildConfluenceStorageBody({
    run: {
      results: specs.map((s, i) => ({ scenarioTestCaseId: `local${i + 1}`, result: s.result ?? null, evidence: [] })),
    },
    testCases: specs.map((s, i) => tcOf(i + 1, s)),
    deviceLabels: ['Android', 'iOS', 'Huawei'],
  });
}

const SPECS: TcSpec[] = [
  { name: 'Transfer sesama BRI', steps: ['Buka aplikasi', 'Pilih Transfer'], expectedResult: 'Transfer berhasil', result: 'Pass' },
  { name: 'Transfer antar bank', steps: ['Pilih bank tujuan'], expectedResult: 'Biaya tampil', result: 'Fail' },
  { name: 'Transfer saldo kurang', steps: ['Isi nominal besar'], expectedResult: 'Pesan saldo kurang' },
];

const http = (status: number): ConfluenceError => ({ kind: 'http', status, duplicateTitle: false });
function errR<T>(error: ConfluenceError, message: string): ClientResult<T> {
  return { ok: false, error, message };
}

type ConfOpts = { body?: string; title?: string | null; meta?: unknown };

function makeConfluence(opts: ConfOpts = {}) {
  const props = new Map<string, { value: unknown; version: number }>();
  if (opts.meta !== undefined) props.set(SC_PROP_META, { value: opts.meta, version: 1 });
  const state = {
    body: opts.body ?? bodyOf(SPECS),
    calls: [] as string[],
    /** Berapa updatePageBody berikutnya yang dijawab 409. */
    pageConflicts: 0,
    pageError: null as ClientResult<null> | null,
    bodyError: null as ClientResult<string> | null,
    putError: null as ClientResult<{ version: number }> | null,
  };
  const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const client: ConfluenceClient = {
    async resolveShortLink() {
      state.calls.push('resolveShortLink');
      return errR({ kind: 'bad_response' }, 'tidak dipakai');
    },
    async testConnection() {
      state.calls.push('testConnection');
      return { ok: true, value: { displayName: 'Tester' } };
    },
    async getPage(_b, _a, id) {
      state.calls.push(`getPage:${id}`);
      const title = opts.title === undefined ? 'SC - Transfer Dana' : opts.title;
      return { ok: true, value: { id, spaceKey: 'MOA', ...(title !== null && { title }), parentId: '100' } };
    },
    async getPageBody(_b, _a, id) {
      state.calls.push(`getPageBody:${id}`);
      return state.bodyError ?? { ok: true, value: state.body };
    },
    async findPageByTitle() {
      state.calls.push('findPageByTitle');
      return { ok: true, value: null };
    },
    async createPage() {
      state.calls.push('createPage');
      return errR({ kind: 'bad_response' }, 'tidak dipakai');
    },
    async uploadAttachment() {
      state.calls.push('uploadAttachment');
      return { ok: true, value: null };
    },
    async findAttachment() {
      return { ok: true, value: null };
    },
    async deleteAttachment() {
      return { ok: true, value: null };
    },
    async updatePageBody(_b, _a, _id, next) {
      state.calls.push('updatePageBody');
      if (state.pageError) return state.pageError;
      if (state.pageConflicts > 0) {
        state.pageConflicts--;
        return errR(http(409), 'Confluence menolak permintaan (HTTP 409)');
      }
      state.body = next;
      return { ok: true, value: null };
    },
    async getContentProperty(_b, _a, _id, key) {
      state.calls.push(`getProp:${key}`);
      const cur = props.get(key);
      return { ok: true, value: cur ? { value: clone(cur.value), version: cur.version } : null };
    },
    async putContentProperty(_b, _a, _id, key, value, expectedVersion) {
      state.calls.push(`putProp:${key}`);
      if (state.putError) return state.putError;
      const cur = props.get(key);
      if ((cur ? cur.version : null) !== expectedVersion) return errR(http(409), 'Confluence menolak permintaan (HTTP 409)');
      const version = cur ? cur.version + 1 : 1;
      props.set(key, { value: clone(value), version });
      return { ok: true, value: { version } };
    },
    async deleteContentProperty() {
      return { ok: true, value: null };
    },
    async deletePage() {
      return { ok: true, value: null };
    },
    async getPageVersions() {
      return { ok: true, value: [] };
    },
    async getPageCreator() {
      return { ok: true, value: null };
    },
  };
  const deps: PublishDeps = {
    client,
    allowedHostSuffixes: ['.bri.co.id'],
    session: { tokenId: 'SESS' },
    loadToken: async () => ({ token: CONF_PAT }),
    fileExists: async () => true,
    save: () => undefined,
    now: () => NOW,
  };
  const writes = () => state.calls.filter((c) => c === 'updatePageBody' || c.startsWith('putProp:'));
  return { state, props, deps, writes };
}

type JiraFail = 'epic' | 'testSet' | 'link' | null;

function makeJira() {
  const state = {
    calls: [] as string[],
    epicCreates: 0,
    testSetCreates: 0,
    links: 0,
    testCreates: [] as string[],
    failAt: null as JiraFail,
    /** Gagal saat membuat Test ke-n (mulai 1, dihitung lintas panggilan). null: tidak gagal. */
    failTestNo: null as number | null,
    epicInputs: [] as unknown[],
    testSetInputs: [] as unknown[],
    testInputs: [] as { testSetKey: string; workingMonths: string; ids: string[] }[],
  };
  const fail = (message: string) => ({ ok: false as const, error: http(400), message });
  const jira: SqaGenerateDeps['jira'] = {
    async createEpic(input) {
      state.calls.push('createEpic');
      state.epicInputs.push(input);
      if (state.failAt === 'epic') return fail('HTTP 400: Jira menolak data yang dikirim');
      state.epicCreates++;
      return { ok: true, value: `SQABRIMO26-${state.epicCreates}` };
    },
    async createTestSet(input) {
      state.calls.push('createTestSet');
      state.testSetInputs.push(input);
      if (input.existingTestSetKey) return { ok: true, value: input.existingTestSetKey };
      if (state.failAt === 'testSet') return fail('HTTP 400: Jira menolak data yang dikirim');
      state.testSetCreates++;
      return { ok: true, value: `SQABRIMO26-5${state.testSetCreates}` };
    },
    async linkIssueToEpic() {
      state.calls.push('linkIssueToEpic');
      if (state.failAt === 'link') return fail('HTTP 403: PAT Jira tidak memiliki akses ke data ini');
      state.links++;
      return { ok: true, value: null };
    },
    async createTestIssue(input): Promise<JiraCreateTestIssueResult> {
      state.calls.push('createTestIssue');
      state.testInputs.push({
        testSetKey: input.testSetKey,
        workingMonths: input.workingMonths,
        ids: input.testCases.map((t) => t.id),
      });
      const created: { tcId: string; key: string }[] = [];
      for (const tc of input.testCases) {
        const no = state.testCreates.length + 1;
        if (state.failTestNo === no) {
          return { ok: false, created, error: http(400), message: 'HTTP 400: Jira menolak data yang dikirim' };
        }
        state.testCreates.push(tc.id);
        const key = `SQABRIMO26-${100 + no}`;
        created.push({ tcId: tc.id, key });
        input.onCreated(tc.id, key);
      }
      return { ok: true, created };
    },
  };
  return { state, jira };
}

function setup(conf: ConfOpts = {}, pat: string | null = JIRA_PAT) {
  const c = makeConfluence(conf);
  const j = makeJira();
  const patLoads = { count: 0 };
  const deps: SqaGenerateDeps = {
    jira: j.jira,
    loadJiraPat: async () => {
      patLoads.count++;
      return pat;
    },
    publishDeps: c.deps,
    now: () => NOW,
  };
  return { c, j, deps, patLoads };
}

const input = (over: Partial<SqaGenerateInput> = {}): SqaGenerateInput => ({
  link: LINK,
  projectKey: ' sqabrimo26 ',
  ...over,
});

/** Isi TC tanpa sel Jira, untuk membandingkan halaman sebelum dan sesudah. */
function contentOf(tcs: ParsedScTc[]) {
  return tcs.map(({ jiraKey: _jiraKey, ...rest }) => rest);
}

function expectFail(r: Awaited<ReturnType<typeof generateSqaFromScPage>>): SqaGenerateFail {
  expect(r.ok).toBe(false);
  return r as SqaGenerateFail;
}

describe('generateSqaFromScPage: jalur sukses', () => {
  it('urutan langkah, body halaman ber-macro, dan qav.meta', async () => {
    const { c, j, deps } = setup();
    const before = parseScPage(c.state.body);
    const steps: string[] = [];
    const created: string[] = [];
    const r = await generateSqaFromScPage(
      input({
        onStep: (s, status) => steps.push(`${s}:${status}`),
        onTestCreated: (id, key) => created.push(`${id}=${key}`),
      }),
      deps,
    );

    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(j.state.calls).toEqual(['createEpic', 'createTestSet', 'linkIssueToEpic', 'createTestIssue']);
    expect(j.state.epicInputs).toEqual([{ projectKey: 'SQABRIMO26', summary: 'Transfer Dana', workingMonths: '12-Dec' }]);
    expect(j.state.testSetInputs).toEqual([
      { epicKey: 'SQABRIMO26-1', epicSummary: 'Transfer Dana', existingTestSetKey: null },
    ]);
    expect(j.state.testInputs).toEqual([
      { testSetKey: 'SQABRIMO26-51', workingMonths: '12-Dec', ids: ['tc-1', 'tc-2', 'tc-3'] },
    ]);
    expect(created).toEqual(['tc-1=SQABRIMO26-101', 'tc-2=SQABRIMO26-102', 'tc-3=SQABRIMO26-103']);
    expect(r.completedSteps).toEqual([...SQA_STEPS]);
    expect(steps).toEqual(SQA_STEPS.flatMap((s) => [`${s}:running`, `${s}:done`]));
    expect(r.keys).toEqual({
      epicKey: 'SQABRIMO26-1',
      testSetKey: 'SQABRIMO26-51',
      linked: true,
      testKeys: { 'tc-1': 'SQABRIMO26-101', 'tc-2': 'SQABRIMO26-102', 'tc-3': 'SQABRIMO26-103' },
    });
    expect(r.page).toMatchObject({ pageId: PAGE_ID, title: 'SC - Transfer Dana', epicTitle: 'Transfer Dana' });
    expect(r.page.pageUrl).toBe(LINK);
    expect(r.page.tcs).toEqual(before);
    expect(r.missingMacros).toEqual([]);

    // Macro per TC di halaman, isi TC lain tidak berubah.
    const after = parseScPage(c.state.body);
    expect(after.map((t) => t.jiraKey)).toEqual(['SQABRIMO26-101', 'SQABRIMO26-102', 'SQABRIMO26-103']);
    expect(contentOf(after)).toEqual(contentOf(before));
    expect(c.state.calls.filter((x) => x === 'updatePageBody')).toHaveLength(1);

    expect(c.props.get(SC_PROP_META)?.value).toEqual({
      testSetKey: 'SQABRIMO26-51',
      testKeys: { 'tc-1': 'SQABRIMO26-101', 'tc-2': 'SQABRIMO26-102', 'tc-3': 'SQABRIMO26-103' },
      epicKey: 'SQABRIMO26-1',
    });
    expect(JSON.stringify(r)).not.toMatch(/pat-secret/);
  });

  it('qav.meta yang sudah ada (tanpa key Jira) digabung, bukan ditimpa', async () => {
    const { c, deps } = setup({ meta: { testSetKey: null, testKeys: {}, other: 1 } });
    const r = await generateSqaFromScPage(input(), deps);
    expect(r.ok).toBe(true);
    expect(c.props.get(SC_PROP_META)).toMatchObject({ version: 2 });
    expect((c.props.get(SC_PROP_META)?.value as { epicKey: string }).epicKey).toBe('SQABRIMO26-1');
  });

  it('versi halaman bentrok (409): body dibaca ulang lalu ditulis lagi', async () => {
    const { c, deps } = setup();
    c.state.pageConflicts = 1;
    const r = await generateSqaFromScPage(input(), deps);
    expect(r.ok).toBe(true);
    expect(c.state.calls.filter((x) => x === 'updatePageBody')).toHaveLength(2);
    expect(parseScPage(c.state.body).every((t) => t.jiraKey !== null)).toBe(true);
  });

  it('bentrok terus sampai MAX_PAGE_WRITE_ATTEMPTS: gagal di langkah page dengan key tetap dikembalikan', async () => {
    const { c, deps } = setup();
    c.state.pageConflicts = 10;
    const f = expectFail(await generateSqaFromScPage(input(), deps));
    expect(f).toMatchObject({ failedStep: 'page', reason: 'confluenceFailed', message: SQA_RUN_KEYS.pageConflict });
    expect(c.state.calls.filter((x) => x === 'updatePageBody')).toHaveLength(3);
    expect(Object.keys(f.keys.testKeys)).toHaveLength(3);
  });

  it('property: isi TC selain sel Jira tidak berubah', async () => {
    const text = fc.stringMatching(/^[A-Za-z0-9][A-Za-z0-9 .,]{0,15}$/);
    const spec = fc.record({
      name: text,
      steps: fc.array(text, { minLength: 1, maxLength: 3 }),
      expectedResult: text,
      result: fc.constantFrom<RunResult | null>('Pass', 'Fail', 'Blocked', null),
    });
    await fc.assert(
      fc.asyncProperty(fc.array(spec, { minLength: 1, maxLength: 5 }), async (specs) => {
        const { c, deps } = setup({ body: bodyOf(specs) });
        const before = parseScPage(c.state.body);
        const r = await generateSqaFromScPage(input(), deps);
        expect(r.ok).toBe(true);
        const after = parseScPage(c.state.body);
        expect(contentOf(after)).toEqual(contentOf(before));
        expect(after.every((t) => t.jiraKey !== null)).toBe(true);
      }),
      { numRuns: 25 },
    );
  });
});

describe('generateSqaFromScPage: penolakan tanpa tulis', () => {
  it('PAT Jira kosong atau tidak ada: ditolak tanpa request Jira atau Confluence', async () => {
    for (const pat of [null, '', '   ']) {
      const { c, j, deps, patLoads } = setup({}, pat);
      const f = expectFail(await generateSqaFromScPage(input(), deps));
      expect(f).toMatchObject({ failedStep: 'read', reason: 'jiraPatMissing', message: SQA_RUN_KEYS.jiraPatMissing });
      expect(patLoads.count).toBe(1);
      expect(j.state.calls).toEqual([]);
      expect(c.state.calls).toEqual([]);
    }
  });

  it('project key dan link tidak valid: ditolak tanpa request', async () => {
    const a = setup();
    const f1 = expectFail(await generateSqaFromScPage(input({ projectKey: 'sqa-1' }), a.deps));
    expect(f1).toMatchObject({ reason: 'invalidKey', message: SQA_ERROR_KEYS.keyInvalid });
    const f2 = expectFail(await generateSqaFromScPage(input({ link: 'https://evil.example.com/x/ab' }), a.deps));
    expect(f2).toMatchObject({ reason: 'invalidLink', message: SQA_ERROR_KEYS.linkHostNotAllowed });
    expect(a.patLoads.count).toBe(0);
    expect(a.c.state.calls).toEqual([]);
    expect(a.j.state.calls).toEqual([]);
  });

  it('halaman tidak terbaca, tanpa TC, atau tanpa judul: ditolak tanpa tulis', async () => {
    const unreadable = setup();
    unreadable.c.state.bodyError = errR(http(404), 'Confluence menolak permintaan (HTTP 404)');
    expect(expectFail(await generateSqaFromScPage(input(), unreadable.deps))).toMatchObject({
      failedStep: 'read',
      reason: 'readFailed',
      page: null,
    });

    const empty = setup({ body: '<p>Tanpa tabel</p>' });
    expect(expectFail(await generateSqaFromScPage(input(), empty.deps))).toMatchObject({
      reason: 'noTestCases',
      message: SQA_ERROR_KEYS.noTestCases,
    });

    const untitled = setup({ title: 'SC - ' });
    expect(expectFail(await generateSqaFromScPage(input(), untitled.deps))).toMatchObject({
      reason: 'readFailed',
      message: SQA_RUN_KEYS.noTitle,
    });

    for (const s of [unreadable, empty, untitled]) {
      expect(s.j.state.calls).toEqual([]);
      expect(s.c.writes()).toEqual([]);
    }
  });

  it('Halaman_Ber_SQA (key Test di TC, atau key di qav.meta): ditolak tanpa tulis apa pun', async () => {
    const withMacro = patchJiraMacrosInScBody(bodyOf(SPECS), { a: 'OTHER-1' }, ['', 'a']).body;
    const cases = [
      setup({ body: withMacro }),
      setup({ meta: { testSetKey: 'SQABRIMO26-9001', testKeys: {} } }),
      setup({ meta: { testSetKey: null, testKeys: {}, epicKey: 'SQABRIMO26-1' } }),
      setup({ meta: { testSetKey: null, testKeys: { 'tc-1': 'SQABRIMO26-7' } } }),
    ];
    for (const s of cases) {
      const f = expectFail(await generateSqaFromScPage(input(), s.deps));
      expect(f).toMatchObject({ failedStep: 'read', reason: 'alreadySqa', message: SQA_ERROR_KEYS.alreadySqa });
      expect(f.completedSteps).toEqual([]);
      expect(s.j.state.calls).toEqual([]);
      expect(s.c.writes()).toEqual([]);
    }
  });
});

describe('generateSqaFromScPage: gagal di tiap langkah', () => {
  const cases: { step: SqaStep; arrange: (s: ReturnType<typeof setup>) => void; keys: Record<string, unknown> }[] = [
    { step: 'epic', arrange: (s) => (s.j.state.failAt = 'epic'), keys: { epicKey: null, testSetKey: null, linked: false } },
    {
      step: 'testSet',
      arrange: (s) => (s.j.state.failAt = 'testSet'),
      keys: { epicKey: 'SQABRIMO26-1', testSetKey: null, linked: false },
    },
    {
      step: 'link',
      arrange: (s) => (s.j.state.failAt = 'link'),
      keys: { epicKey: 'SQABRIMO26-1', testSetKey: 'SQABRIMO26-51', linked: false },
    },
    {
      step: 'tests',
      arrange: (s) => (s.j.state.failTestNo = 2),
      keys: { epicKey: 'SQABRIMO26-1', testSetKey: 'SQABRIMO26-51', linked: true, testKeys: { 'tc-1': 'SQABRIMO26-101' } },
    },
    {
      step: 'page',
      arrange: (s) => (s.c.state.pageError = errR(http(403), 'Confluence menolak permintaan (HTTP 403)')),
      keys: { linked: true },
    },
    {
      step: 'meta',
      arrange: (s) => (s.c.state.putError = errR(http(403), 'Confluence menolak permintaan (HTTP 403)')),
      keys: { linked: true },
    },
  ];

  it.each(cases)('gagal di $step: key yang sudah dibuat dan langkah selesai dikembalikan', async ({ step, arrange, keys }) => {
    const s = setup();
    arrange(s);
    const f = expectFail(await generateSqaFromScPage(input(), s.deps));
    expect(f.failedStep).toBe(step);
    expect(f.message).not.toBe('');
    expect(f.keys).toMatchObject(keys);
    expect(f.completedSteps).toEqual(SQA_STEPS.slice(0, SQA_STEPS.indexOf(step)));
    expect(f.page?.pageId).toBe(PAGE_ID);
    // Tidak ada langkah tulis setelah langkah yang gagal.
    if (SQA_STEPS.indexOf(step) < SQA_STEPS.indexOf('page')) expect(s.c.writes()).toEqual([]);
    if (step === 'page') expect(s.c.writes()).toEqual(['updatePageBody']);
    expect(JSON.stringify(f)).not.toMatch(/pat-secret/);
  });
});

describe('generateSqaFromScPage: coba lagi tanpa duplikasi', () => {
  it.each<SqaStep>(['epic', 'testSet', 'link', 'tests', 'page', 'meta'])(
    'gagal di %s lalu resume: satu Epic, satu Test Set, satu penautan, satu Test per TC',
    async (step) => {
      const s = setup();
      if (step === 'epic' || step === 'testSet' || step === 'link') s.j.state.failAt = step;
      if (step === 'tests') s.j.state.failTestNo = 2;
      if (step === 'page') s.c.state.pageError = errR(http(503), 'Confluence menolak permintaan (HTTP 503)');
      if (step === 'meta') s.c.state.putError = errR(http(503), 'Confluence menolak permintaan (HTTP 503)');
      const first = expectFail(await generateSqaFromScPage(input(), s.deps));
      expect(first.failedStep).toBe(step);

      s.j.state.failAt = null;
      s.j.state.failTestNo = null;
      s.c.state.pageError = null;
      s.c.state.putError = null;
      const second = await generateSqaFromScPage(input({ resume: resumeOf(first) }), s.deps);
      expect(second.ok).toBe(true);

      expect(s.j.state.epicCreates).toBe(1);
      expect(s.j.state.testSetCreates).toBe(1);
      expect(s.j.state.links).toBe(1);
      expect(s.j.state.testCreates).toEqual(['tc-1', 'tc-2', 'tc-3']);
      expect(parseScPage(s.c.state.body).map((t) => t.jiraKey)).toEqual([
        'SQABRIMO26-101',
        'SQABRIMO26-102',
        'SQABRIMO26-103',
      ]);
      expect(c_meta(s)).toEqual({
        testSetKey: 'SQABRIMO26-51',
        testKeys: { 'tc-1': 'SQABRIMO26-101', 'tc-2': 'SQABRIMO26-102', 'tc-3': 'SQABRIMO26-103' },
        epicKey: 'SQABRIMO26-1',
      });
    },
  );

  it('resume dengan key yang tidak cocok dengan halaman: ditolak sebagai Halaman_Ber_SQA tanpa tulis', async () => {
    const withMacro = patchJiraMacrosInScBody(bodyOf(SPECS), { a: 'OTHER-1' }, ['a']).body;
    const s = setup({ body: withMacro });
    const resume = { pageId: PAGE_ID, epicKey: 'SQABRIMO26-1', testSetKey: 'SQABRIMO26-51', linked: true, testKeys: {} };
    const f = expectFail(await generateSqaFromScPage(input({ resume }), s.deps));
    expect(f).toMatchObject({ reason: 'alreadySqa', failedStep: 'read' });
    expect(s.j.state.calls).toEqual([]);
    expect(s.c.writes()).toEqual([]);
  });

  it('resume untuk halaman lain diabaikan: halaman ini diperiksa seperti percobaan pertama', async () => {
    const s = setup();
    const resume = { pageId: '999', epicKey: 'SQABRIMO26-1', testSetKey: 'SQABRIMO26-51', linked: true, testKeys: {} };
    const r = await generateSqaFromScPage(input({ resume }), s.deps);
    expect(r.ok).toBe(true);
    expect(s.j.state.epicCreates).toBe(1);
    expect(s.j.state.testSetInputs).toEqual([
      { epicKey: 'SQABRIMO26-1', epicSummary: 'Transfer Dana', existingTestSetKey: null },
    ]);
  });
});

function c_meta(s: ReturnType<typeof setup>): unknown {
  return s.c.props.get(SC_PROP_META)?.value;
}

describe('kunci i18n dan penyambungan StoreProvider', () => {
  it('SQA_RUN_KEYS ada di id dan en', () => {
    for (const key of Object.values(SQA_RUN_KEYS)) {
      expect(typeof DICT.id[key]).toBe('string');
      expect(typeof DICT.en[key]).toBe('string');
    }
  });

  it('StoreProvider: aksi generateSqaFromScPage memakai makePublishDeps, klien Jira ber-PAT tersimpan, dan single-flight', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '..', '..', 'store', 'StoreProvider.tsx'), 'utf8');
    expect(src).toMatch(/generateSqaFromScPage: \(input: SqaGenerateInput, session: Session\) => Promise<SqaGenerateResult>;/);
    expect(src).toMatch(/const loadJiraPat = \(\) => jiraCredentials\.load\(session\.personalNumber\);/);
    expect(src).toMatch(/jira: createJiraClient\(loadJiraPat, globalJiraFetch\)/);
    expect(src).toMatch(/publishDeps: makePublishDeps\(session, \(\) => undefined\)/);
    expect(src).toMatch(/if \(sqaGeneratingRef\.current\) \{/);
    expect(src).toMatch(/sqaGeneratingRef\.current = false;/);
    // Terdaftar di value dan dependensi useMemo.
    expect(src.match(/^\s+generateSqaFromScPage,$/gm)).toHaveLength(2);
    // Aksi ini tidak membuat project (task 36.3).
    const body = src.slice(src.indexOf('const generateSqaFromScPage = useCallback('), src.indexOf('const publishRun = useCallback('));
    expect(body).not.toMatch(/createProjectFromSharedPage|commit\(/);
  });
});

// Tipe JiraClient tetap kompatibel dengan dependensi orkestrator.
const _typeCheck: Pick<JiraClient, 'createEpic' | 'createTestSet' | 'linkIssueToEpic' | 'createTestIssue'> = makeJira().jira;
void _typeCheck;
