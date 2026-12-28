// Phase 12 task 41.5: resolveScPageLink dan readScPageWithEvidence lewat ConfluenceClient palsu, tanpa jaringan.
// Tes readScPageByLink yang lama ada di confluenceSync.test.ts dan tetap berlaku (perilaku tidak berubah).
// **Validates: Requirements 33.3, 33.10, 33.11, 37.1**
import type { ClientResult, ConfluenceClient, ConfluenceError, PageRef } from '../confluence';
import { PUBLISH_MESSAGES, type PublishDeps } from '../confluencePublish';
import { readScPageWithEvidence, resolveScPageLink } from '../confluenceSync';
import { buildConfluenceStorageBody } from '../../utils/confluenceBody';
import type { RunTestCaseResult, ScenarioTestCase } from '../../types/scenario';

const BASE = 'https://confluence.bri.co.id';
const PAGE_LINK = `${BASE}/pages/viewpage.action?pageId=555`;
const SC_TITLE = 'SC - Fast Onboarding';
const PAT = 'pat-token-rahasia';

function okR<T>(value: T): ClientResult<T> {
  return { ok: true, value };
}
function errR<T>(error: ConfluenceError, message = 'gagal'): ClientResult<T> {
  return { ok: false, error, message };
}
const http = (status: number): ConfluenceError => ({ kind: 'http', status, duplicateTitle: false });

function tc(n: number): ScenarioTestCase {
  return {
    id: `tc${n}`,
    projectId: 'PRJ1',
    functionName: 'Login',
    name: `Skenario ${n}`,
    testData: '',
    steps: ['Langkah'],
    expectedResult: 'Berhasil',
    order: n,
  };
}

const RESULTS: RunTestCaseResult[] = [
  {
    scenarioTestCaseId: 'tc1',
    result: 'Pass',
    evidence: [
      {
        id: 'ev1',
        testCaseId: 'tc1',
        type: 'image',
        uri: 'file:///data/evidence/a.jpg',
        device: 'Android',
        capturedAt: '2025-01-02T00:00:00.000Z',
      },
    ],
  },
  { scenarioTestCaseId: 'tc2', result: null, evidence: [] },
];

const PAGE_BODY = buildConfluenceStorageBody({
  run: { results: RESULTS },
  testCases: [tc(1), tc(2)],
  deviceLabels: ['Android', 'iOS', 'Huawei'],
  testerPn: '12345',
});

type Opts = {
  test?: ClientResult<{ displayName: string | null }>;
  page?: ClientResult<PageRef>;
  search?: ClientResult<PageRef | null>;
  body?: ClientResult<string>;
  short?: ClientResult<{ baseUrl: string; pageId?: string; spaceKey?: string; titleHint?: string }>;
  token?: string | null;
};

function fake(opts: Opts = {}) {
  const calls: string[] = [];
  const unused = async () => ({ ok: true as const, value: null });
  const client: ConfluenceClient = {
    getContentProperty: unused,
    async putContentProperty() {
      calls.push('putContentProperty');
      return { ok: true, value: { version: 1 } };
    },
    deleteContentProperty: unused,
    async deletePage() {
      calls.push('deletePage');
      return { ok: true, value: null };
    },
    async getPageVersions() {
      return { ok: true, value: [] };
    },
    getPageCreator: unused,
    async resolveShortLink() {
      calls.push('resolveShortLink');
      return opts.short ?? errR({ kind: 'bad_response' });
    },
    async testConnection() {
      calls.push('testConnection');
      return opts.test ?? okR({ displayName: 'Tester' });
    },
    async getPage(_b, _a, id) {
      calls.push(`getPage:${id}`);
      return opts.page ?? okR({ id, spaceKey: 'MOA', title: SC_TITLE, parentId: '2230651492' });
    },
    async getPageBody(_b, _a, id) {
      calls.push(`getPageBody:${id}`);
      return opts.body ?? okR(PAGE_BODY);
    },
    async findPageByTitle(_b, _a, space, title) {
      calls.push(`findPageByTitle:${space}:${title}`);
      return opts.search ?? okR(null);
    },
    async createPage() {
      calls.push('createPage');
      return errR({ kind: 'bad_response' });
    },
    async uploadAttachment() {
      calls.push('uploadAttachment');
      return okR(null);
    },
    findAttachment: unused,
    async deleteAttachment() {
      calls.push('deleteAttachment');
      return { ok: true, value: null };
    },
    async updatePageBody() {
      calls.push('updatePageBody');
      return okR(null);
    },
  };
  const token = opts.token === undefined ? PAT : opts.token;
  const deps: PublishDeps = {
    client,
    allowedHostSuffixes: ['.bri.co.id'],
    deviceLabels: ['Android', 'iOS', 'Huawei'],
    session: { tokenId: 'SESS' },
    loadToken: async () => (token === null ? null : { token }),
    onPatRejected: async () => undefined,
    fileExists: async () => true,
    save: () => {
      calls.push('save');
    },
    now: () => new Date('2025-03-04T05:06:07.000Z'),
  };
  return { calls, deps };
}

const WRITES = ['createPage', 'updatePageBody', 'uploadAttachment', 'deleteAttachment', 'deletePage', 'putContentProperty', 'save'];

describe('resolveScPageLink', () => {
  it('link viewpage: base, auth PAT, pageId, dan pageUrl tanpa membaca isi halaman', async () => {
    const f = fake();
    expect(await resolveScPageLink(PAGE_LINK, f.deps)).toEqual({
      ok: true,
      base: BASE,
      auth: { kind: 'pat', token: PAT },
      pageId: '555',
      pageUrl: PAGE_LINK,
    });
    expect(f.calls).toEqual(['testConnection']);
  });

  it('link display dicari lewat space dan judul; link Share di-resolve lebih dulu', async () => {
    const display = fake({ search: okR({ id: '777', spaceKey: 'MOA' }) });
    expect(await resolveScPageLink(`${BASE}/display/MOA/SC+-+Fast+Onboarding`, display.deps)).toMatchObject({
      ok: true,
      pageId: '777',
      pageUrl: `${BASE}/pages/viewpage.action?pageId=777`,
    });
    expect(display.calls).toContain(`findPageByTitle:MOA:${SC_TITLE}`);

    const short = fake({ short: okR({ baseUrl: BASE, pageId: '888' }) });
    expect(await resolveScPageLink(`${BASE}/x/AbCdEf`, short.deps)).toMatchObject({ ok: true, pageId: '888' });
    expect(short.calls).toContain('resolveShortLink');
  });

  it('judul display tidak ketemu: notFound; link tidak valid: config tanpa request', async () => {
    const missing = fake();
    expect(await resolveScPageLink(`${BASE}/display/MOA/SC+-+Fast+Onboarding`, missing.deps)).toMatchObject({
      ok: false,
      reason: 'notFound',
    });
    const bad = fake();
    for (const url of ['', 'bukan link', 'https://example.com/pages/viewpage.action?pageId=1']) {
      expect(await resolveScPageLink(url, bad.deps)).toMatchObject({ ok: false, reason: 'config' });
    }
    expect(bad.calls).toHaveLength(0);
  });

  it('tanpa PAT: pat tanpa request ke Confluence', async () => {
    const f = fake({ token: null });
    expect(await resolveScPageLink(PAGE_LINK, f.deps)).toEqual({
      ok: false,
      reason: 'pat',
      message: PUBLISH_MESSAGES.patMissing,
    });
    expect(f.calls).toHaveLength(0);
  });
});

describe('readScPageWithEvidence', () => {
  it('sukses: TC, evidence per device, judul, dan auth hanya dari PAT; hanya membaca', async () => {
    const f = fake();
    const out = await readScPageWithEvidence({ link: PAGE_LINK }, f.deps);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out).toMatchObject({ base: BASE, auth: { kind: 'pat', token: PAT }, pageId: '555', pageUrl: PAGE_LINK });
    expect(out.title).toBe(SC_TITLE);
    expect(out.tcs.map((t) => [t.position, t.name, t.result])).toEqual([
      [1, 'Skenario 1', 'Pass'],
      [2, 'Skenario 2', null],
    ]);
    expect(out.evidence.map((e) => e.position)).toEqual([1, 2]);
    const android = out.evidence[0].captures.find((c) => c.device === 'Android');
    expect(android?.items).toHaveLength(1);
    expect(android?.items[0].kind).toBe('image');
    expect(android?.items[0].filename).toMatch(/^TC01_Android_1_12345\.jpg$/);
    expect(out.evidence[1].captures.every((c) => c.items.length === 0)).toBe(true);
    expect(f.calls).toEqual(expect.arrayContaining(['getPageBody:555', 'getPage:555']));
    for (const w of WRITES) expect(f.calls).not.toContain(w);
  });

  it('pageId diberikan: link hanya untuk host dan autentikasi, tanpa pencarian judul', async () => {
    const byId = fake();
    expect(await readScPageWithEvidence({ link: PAGE_LINK, pageId: ' 999 ' }, byId.deps)).toMatchObject({
      ok: true,
      pageId: '999',
      pageUrl: `${BASE}/pages/viewpage.action?pageId=999`,
    });
    expect(byId.calls).toEqual(expect.arrayContaining(['getPageBody:999', 'getPage:999']));
    expect(byId.calls).not.toContain('getPageBody:555');

    const display = fake();
    expect(
      await readScPageWithEvidence({ link: `${BASE}/display/MOA/SC+-+Fast+Onboarding`, pageId: '999' }, display.deps),
    ).toMatchObject({ ok: true, pageId: '999' });
    expect(display.calls.some((c) => c.startsWith('findPageByTitle'))).toBe(false);
  });

  it('404 pada isi atau halaman: notFound; 403: forbidden; jaringan: network', async () => {
    expect(await readScPageWithEvidence({ link: PAGE_LINK }, fake({ body: errR(http(404)) }).deps)).toMatchObject({
      ok: false,
      reason: 'notFound',
    });
    expect(await readScPageWithEvidence({ link: PAGE_LINK }, fake({ page: errR(http(404)) }).deps)).toMatchObject({
      ok: false,
      reason: 'notFound',
    });
    expect(await readScPageWithEvidence({ link: PAGE_LINK }, fake({ body: errR(http(403)) }).deps)).toMatchObject({
      ok: false,
      reason: 'forbidden',
    });
    expect(
      await readScPageWithEvidence({ link: PAGE_LINK }, fake({ body: errR({ kind: 'network' }) }).deps),
    ).toMatchObject({ ok: false, reason: 'network' });
  });

  it('tanpa PAT: pat tanpa request; PAT ditolak: pat', async () => {
    const none = fake({ token: null });
    expect(await readScPageWithEvidence({ link: PAGE_LINK, pageId: '555' }, none.deps)).toEqual({
      ok: false,
      reason: 'pat',
      message: PUBLISH_MESSAGES.patMissing,
    });
    expect(none.calls).toHaveLength(0);

    const blank = fake({ token: '   ' });
    expect(await readScPageWithEvidence({ link: PAGE_LINK }, blank.deps)).toMatchObject({ ok: false, reason: 'pat' });
    expect(blank.calls).toHaveLength(0);

    const rejected = fake({ test: errR(http(401)) });
    expect(await readScPageWithEvidence({ link: PAGE_LINK }, rejected.deps)).toMatchObject({
      ok: false,
      reason: 'pat',
      message: PUBLISH_MESSAGES.patRejected,
    });
    expect(rejected.calls.some((c) => c.startsWith('getPageBody'))).toBe(false);
  });

  it('body tanpa TC: ok dengan tcs dan evidence kosong', async () => {
    const f = fake({ body: okR('<p>Catatan rapat</p><table><tbody><tr><td>a</td><td>b</td></tr></tbody></table>') });
    const out = await readScPageWithEvidence({ link: PAGE_LINK }, f.deps);
    expect(out).toMatchObject({ ok: true, pageId: '555', title: SC_TITLE, tcs: [], evidence: [] });
  });

  it('hasil gagal tidak memuat PAT', async () => {
    for (const opts of [{ body: errR<string>(http(500)) }, { test: errR<{ displayName: string | null }>(http(403)) }]) {
      const out = await readScPageWithEvidence({ link: PAGE_LINK }, fake(opts).deps);
      expect(out.ok).toBe(false);
      expect(JSON.stringify(out)).not.toContain(PAT);
    }
  });
});
