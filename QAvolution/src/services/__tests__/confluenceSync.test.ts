// Phase 11 task 4.1: pencarian dan pembacaan halaman SC lewat ConfluenceClient palsu, tanpa jaringan.
import type { ClientResult, ConfluenceClient, ConfluenceError, PageRef } from '../confluence';
import { findExistingScPage, readScPage, readScPageByLink } from '../confluenceSync';
import type { PublishDeps } from '../confluencePublish';
import { buildConfluenceStorageBody } from '../../utils/confluenceBody';
import type { ScenarioTestCase } from '../../types/scenario';

const BASE = 'https://confluence.bri.co.id';
const FOLDER = `${BASE}/spaces/MOA/pages/2230651492/SC+-+Fast+Onboarding`;
const TITLE = 'Fast Onboarding';
const SC_TITLE = 'SC - Fast Onboarding';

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

const PAGE_BODY = buildConfluenceStorageBody({
  run: {
    results: [1, 2].map((n) => ({ scenarioTestCaseId: `tc${n}`, result: null, evidence: [] })),
  },
  testCases: [tc(1), tc(2)],
  deviceLabels: ['Android', 'iOS', 'Huawei'],
});

type Opts = {
  test?: ClientResult<{ displayName: string | null }>;
  folder?: ClientResult<PageRef>;
  page?: ClientResult<PageRef>;
  search?: ClientResult<PageRef | null>;
  body?: ClientResult<string>;
  short?: ClientResult<{ baseUrl: string; pageId?: string; spaceKey?: string; titleHint?: string }>;
};

function fake(opts: Opts = {}) {
  const calls: string[] = [];
  const client: ConfluenceClient = {
    // Phase 11 Part 2: stub antarmuka baru, tidak dipakai tes ini.
    async getContentProperty() {
      return { ok: true, value: null };
    },
    async putContentProperty() {
      return { ok: true, value: { version: 1 } };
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
      if (id === '2230651492') return opts.folder ?? okR({ id, spaceKey: 'MOA' });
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
    async findAttachment() {
      return { ok: true, value: null };
    },
    async deleteAttachment() {
      return { ok: true, value: null };
    },
    async updatePageBody() {
      calls.push('updatePageBody');
      return okR(null);
    },
  };
  const rejected = { count: 0 };
  const deps: PublishDeps = {
    client,
    allowedHostSuffixes: ['.bri.co.id'],
    deviceLabels: ['Android', 'iOS', 'Huawei'],
    session: { tokenId: 'SESS' },
    loadToken: async () => ({ token: 'pat-token' }),
    onPatRejected: async () => {
      rejected.count++;
    },
    fileExists: async () => true,
    save: () => undefined,
    now: () => new Date('2025-03-04T05:06:07.000Z'),
  };
  return { calls, deps, rejected };
}

describe('findExistingScPage', () => {
  const input = { folderUrl: FOLDER, projectTitle: TITLE };

  it('halaman ketemu: pageId dan pageUrl, judul dicari memakai judul SC', async () => {
    const f = fake({ search: okR({ id: 'OLD9', spaceKey: 'MOA' }) });
    expect(await findExistingScPage(input, f.deps)).toEqual({
      ok: true,
      found: true,
      pageId: 'OLD9',
      pageUrl: `${BASE}/pages/viewpage.action?pageId=OLD9`,
    });
    expect(f.calls).toContain(`findPageByTitle:MOA:${SC_TITLE}`);
    expect(f.calls).not.toContain('createPage');
  });

  it('halaman tidak ketemu: found false', async () => {
    const f = fake();
    expect(await findExistingScPage(input, f.deps)).toEqual({ ok: true, found: false });
  });

  it('pencarian gagal (HTTP 500 dan jaringan): searchFailed', async () => {
    for (const error of [http(500), { kind: 'network' } as ConfluenceError]) {
      const f = fake({ search: errR(error, 'pesan gagal') });
      expect(await findExistingScPage(input, f.deps)).toEqual({
        ok: false,
        reason: 'searchFailed',
        message: 'pesan gagal',
      });
    }
  });

  it('link folder kosong atau tidak valid: config tanpa panggilan Confluence', async () => {
    const f = fake();
    expect(await findExistingScPage({ folderUrl: null, projectTitle: TITLE }, f.deps)).toMatchObject({
      ok: false,
      reason: 'config',
    });
    expect(await findExistingScPage({ folderUrl: 'bukan link', projectTitle: TITLE }, f.deps)).toMatchObject({
      ok: false,
      reason: 'config',
    });
    expect(f.calls).toHaveLength(0);
  });

  it('PAT ditolak (401): config dan PAT ditandai; jaringan: searchFailed dan PAT tidak ditandai', async () => {
    const rejectedRun = fake({ test: errR(http(401)) });
    expect(await findExistingScPage(input, rejectedRun.deps)).toMatchObject({ ok: false, reason: 'config' });
    expect(rejectedRun.rejected.count).toBe(1);

    const netRun = fake({ test: errR({ kind: 'network' }) });
    expect(await findExistingScPage(input, netRun.deps)).toMatchObject({ ok: false, reason: 'searchFailed' });
    expect(netRun.rejected.count).toBe(0);
  });
});

describe('readScPage', () => {
  const input = { pageId: 'P1', folderUrl: FOLDER };

  it('membaca TC, judul, dan induk halaman', async () => {
    const f = fake();
    const out = await readScPage(input, f.deps);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.tcs.map((t) => t.testCaseNo)).toEqual([1, 2]);
    expect(out.title).toBe(SC_TITLE);
    expect(out.parentId).toBe('2230651492');
    expect(f.calls).toEqual(expect.arrayContaining(['getPageBody:P1', 'getPage:P1']));
    expect(f.calls).not.toContain('updatePageBody');
  });

  it('judul dan induk tidak terbaca menjadi null; halaman tanpa TC menghasilkan daftar kosong', async () => {
    const f = fake({ page: okR({ id: 'P1', spaceKey: 'MOA' }), body: okR('<p>kosong</p>') });
    expect(await readScPage(input, f.deps)).toEqual({ ok: true, tcs: [], title: null, parentId: null });
  });

  it.each([
    [401, 'pat'],
    [403, 'forbidden'],
    [404, 'notFound'],
    [500, 'error'],
  ] as const)('HTTP %i pada baca isi menjadi %s', async (status, reason) => {
    const f = fake({ body: errR(http(status), `HTTP ${status}`) });
    expect(await readScPage(input, f.deps)).toEqual({ ok: false, reason, message: `HTTP ${status}` });
  });

  it('galat getPage juga dipetakan', async () => {
    const f = fake({ page: errR(http(404)) });
    expect(await readScPage(input, f.deps)).toMatchObject({ ok: false, reason: 'notFound' });
  });

  it('jaringan dan timeout menjadi network tanpa menandai PAT kedaluwarsa', async () => {
    for (const error of [{ kind: 'network' }, { kind: 'timeout' }] as ConfluenceError[]) {
      const f = fake({ body: errR(error) });
      expect(await readScPage(input, f.deps)).toMatchObject({ ok: false, reason: 'network' });
      expect(f.rejected.count).toBe(0);
    }
    const auth = fake({ test: errR({ kind: 'network' }) });
    expect(await readScPage(input, auth.deps)).toMatchObject({ ok: false, reason: 'network' });
    expect(auth.rejected.count).toBe(0);
  });

  it('PAT belum ada atau ditolak saat autentikasi: pat; link folder kosong: config', async () => {
    const none = fake();
    none.deps.loadToken = async () => null;
    expect(await readScPage(input, none.deps)).toMatchObject({ ok: false, reason: 'pat' });

    const rejected = fake({ test: errR(http(403)) });
    expect(await readScPage(input, rejected.deps)).toMatchObject({ ok: false, reason: 'pat' });
    expect(rejected.rejected.count).toBe(1);

    const blank = fake();
    expect(await readScPage({ pageId: 'P1', folderUrl: null }, blank.deps)).toMatchObject({
      ok: false,
      reason: 'config',
    });
    expect(blank.calls).toHaveLength(0);
  });
});

describe('readScPageByLink', () => {
  it('link halaman dengan id: membaca halaman dan mengembalikan id, url, dan base', async () => {
    const f = fake();
    const out = await readScPageByLink(`${BASE}/pages/viewpage.action?pageId=555`, f.deps);
    expect(out).toMatchObject({
      ok: true,
      pageId: '555',
      pageUrl: `${BASE}/pages/viewpage.action?pageId=555`,
      baseUrl: BASE,
      title: SC_TITLE,
      parentId: '2230651492',
    });
    expect(out.ok && out.tcs).toHaveLength(2);
  });

  it('link display dicari lewat space dan judul; tidak ketemu menjadi notFound', async () => {
    const found = fake({ search: okR({ id: '777', spaceKey: 'MOA' }) });
    const out = await readScPageByLink(`${BASE}/display/MOA/SC+-+Fast+Onboarding`, found.deps);
    expect(out).toMatchObject({ ok: true, pageId: '777' });
    expect(found.calls).toContain(`findPageByTitle:MOA:${SC_TITLE}`);

    const missing = fake();
    expect(await readScPageByLink(`${BASE}/display/MOA/SC+-+Fast+Onboarding`, missing.deps)).toMatchObject({
      ok: false,
      reason: 'notFound',
    });
  });

  it('link Share di-resolve lebih dulu', async () => {
    const f = fake({ short: okR({ baseUrl: BASE, pageId: '888' }) });
    const out = await readScPageByLink(`${BASE}/x/AbCdEf`, f.deps);
    expect(out).toMatchObject({ ok: true, pageId: '888' });
    expect(f.calls).toContain('resolveShortLink');
  });

  it('link tidak valid atau host tidak diizinkan: config tanpa panggilan Confluence', async () => {
    const f = fake();
    for (const url of ['', 'bukan link', 'https://example.com/pages/viewpage.action?pageId=1']) {
      expect(await readScPageByLink(url, f.deps)).toMatchObject({ ok: false, reason: 'config' });
    }
    expect(f.calls).toHaveLength(0);
  });

  it('404 pada halaman: notFound; 403: forbidden', async () => {
    const link = `${BASE}/pages/viewpage.action?pageId=555`;
    expect(await readScPageByLink(link, fake({ body: errR(http(404)) }).deps)).toMatchObject({
      ok: false,
      reason: 'notFound',
    });
    expect(await readScPageByLink(link, fake({ body: errR(http(403)) }).deps)).toMatchObject({
      ok: false,
      reason: 'forbidden',
    });
  });
});
