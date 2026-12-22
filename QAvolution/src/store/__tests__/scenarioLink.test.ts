// Phase 11 task 5.1: menautkan project baru ke halaman SC yang sudah ada.
// Validates: Requirements 1.1, 1.2, 1.3, 1.4
// Memakai layanan sungguhan (findExistingScPage, readScPage, matchTestCases) dengan ConfluenceClient palsu.
import type { ClientResult, ConfluenceClient, ConfluenceError, PageRef } from '../../services/confluence';
import type { PublishDeps } from '../../services/confluencePublish';
import { createEmptyState } from '../../services/workspaceStorage';
import type { Project, ProjectStatus, RunResult, ScenarioTestCase } from '../../types/scenario';
import type { AppState } from '../../types/workspace';
import { buildConfluenceStorageBody } from '../../utils/confluenceBody';
import { linkProjectToExistingSc, type LinkExistingScInput } from '../scenario';
import { linkExistingScForProject } from '../scenarioLink';

const BASE = 'https://confluence.bri.co.id';
const FOLDER = `${BASE}/spaces/MOA/pages/2230651492/SC+-+Fast+Onboarding`;
const SC_TITLE = 'SC - Fast Onboarding';
const AT = '2025-03-04T05:06:07.000Z';

function okR<T>(value: T): ClientResult<T> {
  return { ok: true, value };
}
function errR<T>(error: ConfluenceError, message = 'gagal'): ClientResult<T> {
  return { ok: false, error, message };
}

function tc(n: number, projectId = 'P1', name = `Skenario ${n}`): ScenarioTestCase {
  return {
    id: `tc${n}`,
    projectId,
    functionName: 'Login',
    name,
    testData: '',
    steps: ['Langkah'],
    expectedResult: 'Berhasil',
    order: n,
  };
}

/** Halaman SC dengan TC 1..n; hasil dan key Jira per nomor. */
function pageBody(
  results: Array<RunResult | null>,
  keys: Record<string, string> = {},
  names: string[] = results.map((_, i) => `Skenario ${i + 1}`),
): string {
  const tcs = results.map((_, i) => tc(i + 1, 'P1', names[i]));
  return buildConfluenceStorageBody({
    run: { results: results.map((result, i) => ({ scenarioTestCaseId: `tc${i + 1}`, result, evidence: [] })) },
    testCases: tcs,
    deviceLabels: ['Android', 'iOS', 'Huawei'],
    jiraTestKeys: keys,
  });
}

type Opts = {
  token?: { token: string } | null;
  search?: ClientResult<PageRef | null>;
  body?: ClientResult<string>;
};

function fakeClient(opts: Opts = {}) {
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
      return errR({ kind: 'bad_response' });
    },
    async testConnection() {
      calls.push('testConnection');
      return okR({ displayName: 'Tester' });
    },
    async getPage(_b, _a, id) {
      calls.push(`getPage:${id}`);
      if (id === '2230651492') return okR({ id, spaceKey: 'MOA' });
      return okR({ id, spaceKey: 'MOA', title: SC_TITLE, parentId: '2230651492' });
    },
    async getPageBody(_b, _a, id) {
      calls.push(`getPageBody:${id}`);
      return opts.body ?? okR(pageBody([null]));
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
  const publishDeps: PublishDeps = {
    client,
    allowedHostSuffixes: ['.bri.co.id'],
    deviceLabels: ['Android', 'iOS', 'Huawei'],
    session: { tokenId: 'SESS' },
    loadToken: async () => (opts.token === undefined ? { token: 'pat-token' } : opts.token),
    fileExists: async () => true,
    save: () => undefined,
    now: () => new Date(AT),
  };
  return { calls, publishDeps };
}

function project(extra: Partial<Project> = {}, status: ProjectStatus = 'Draft'): Project {
  return {
    id: 'P1',
    title: 'Fast Onboarding',
    productId: 'brimo',
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: FOLDER,
    status,
    createdAt: AT,
    ...extra,
  };
}

/** Penyimpan state sederhana yang meniru aksi store: link memakai fungsi store sungguhan. */
function makeStore(initial: AppState) {
  let state = initial;
  return {
    getState: () => state,
    link: (id: string, input: LinkExistingScInput) => {
      state = linkProjectToExistingSc(state, id, input);
    },
  };
}

const stateWith = (p: Project, tcs: ScenarioTestCase[] = []): AppState => ({
  ...createEmptyState(),
  projects: [p],
  scenarioTestCases: tcs,
});

const FOUND = okR<PageRef | null>({ id: 'OLD9', spaceKey: 'MOA' });
const PAGE_URL = `${BASE}/pages/viewpage.action?pageId=OLD9`;

describe('linkExistingScForProject', () => {
  it('project manual tanpa TC: halaman ketemu, tertaut tanpa membaca isi, tanpa jiraTestKeys dan baseResults', async () => {
    const f = fakeClient({ search: FOUND });
    const store = makeStore(stateWith(project()));
    const out = await linkExistingScForProject('P1', { ...store, publishDeps: f.publishDeps });
    expect(out).toEqual({ status: 'linked', pageId: 'OLD9', pageUrl: PAGE_URL, matched: 0 });
    const p = store.getState().projects[0];
    expect(p.scPage).toEqual({ pageId: 'OLD9', pageUrl: PAGE_URL });
    expect(p.scShared).toBe(true);
    expect(p.scSync).toEqual({ baseResults: {}, lastSyncedAt: AT });
    expect(p.jiraTestKeys).toBeUndefined();
    expect(p.status).toBe('Draft');
    expect(f.calls).toContain(`findPageByTitle:MOA:${SC_TITLE}`);
    expect(f.calls.some((c) => c.startsWith('getPageBody'))).toBe(false);
  });

  it('project impor dengan TC: key Jira dipetakan lewat nomor TC, Base_Hasil kosong', async () => {
    const body = pageBody(['Pass', null, 'Fail'], { tc1: 'SQABRIMO26-101', tc3: 'SQABRIMO26-103' });
    const f = fakeClient({ search: FOUND, body: okR(body) });
    const store = makeStore(stateWith(project(), [tc(1), tc(2), tc(3)]));
    const out = await linkExistingScForProject('P1', { ...store, publishDeps: f.publishDeps });
    expect(out).toMatchObject({ status: 'linked', matched: 3 });
    const p = store.getState().projects[0];
    expect(p.jiraTestKeys).toEqual({ tc1: 'SQABRIMO26-101', tc3: 'SQABRIMO26-103' });
    // Base_Hasil tidak diisi dari halaman: sinkronisasi pertama menganggap hasil lokal sebagai base.
    expect(p.scSync?.baseResults).toEqual({});
    expect(f.calls).toContain('getPageBody:OLD9');
    expect(f.calls).not.toContain('createPage');
    expect(f.calls).not.toContain('updatePageBody');
  });

  it('TC lokal sebagian cocok: TC yang tidak ada di halaman dan nama berbeda tidak diisi', async () => {
    const body = pageBody(['Pass', 'Fail'], { tc1: 'K-1', tc2: 'K-2' }, ['Skenario 1', 'Lain sekali']);
    const f = fakeClient({ search: FOUND, body: okR(body) });
    const local = [tc(1), tc(2, 'P1', 'Skenario 2'), tc(3)];
    const store = makeStore(stateWith(project(), local));
    const out = await linkExistingScForProject('P1', { ...store, publishDeps: f.publishDeps });
    expect(out).toMatchObject({ status: 'linked', matched: 1 });
    const p = store.getState().projects[0];
    expect(p.jiraTestKeys).toEqual({ tc1: 'K-1' });
    expect(p.scSync?.baseResults).toEqual({});
  });

  it('halaman tidak ketemu: dilewati, project tidak berubah', async () => {
    const f = fakeClient({ search: okR(null) });
    const initial = stateWith(project(), [tc(1)]);
    const store = makeStore(initial);
    const out = await linkExistingScForProject('P1', { ...store, publishDeps: f.publishDeps });
    expect(out).toEqual({ status: 'skipped', reason: 'notFound' });
    expect(store.getState()).toBe(initial);
    expect(f.calls.some((c) => c.startsWith('getPageBody'))).toBe(false);
  });

  it('pencarian gagal (HTTP 500 dan jaringan): dilewati tanpa throw, project tidak berubah', async () => {
    for (const error of [{ kind: 'http', status: 500, duplicateTitle: false } as ConfluenceError, { kind: 'network' } as ConfluenceError]) {
      const f = fakeClient({ search: errR(error) });
      const initial = stateWith(project());
      const store = makeStore(initial);
      const out = await linkExistingScForProject('P1', { ...store, publishDeps: f.publishDeps });
      expect(out).toEqual({ status: 'skipped', reason: 'searchFailed' });
      expect(store.getState()).toBe(initial);
    }
  });

  it('pembacaan halaman gagal: dilewati, project tidak berubah', async () => {
    const f = fakeClient({ search: FOUND, body: errR({ kind: 'network' }) });
    const initial = stateWith(project(), [tc(1)]);
    const store = makeStore(initial);
    const out = await linkExistingScForProject('P1', { ...store, publishDeps: f.publishDeps });
    expect(out).toEqual({ status: 'skipped', reason: 'readFailed' });
    expect(store.getState()).toBe(initial);
  });

  it('tanpa folder: dilewati tanpa panggilan jaringan', async () => {
    for (const folder of [null, '', '   ']) {
      const f = fakeClient({ search: FOUND });
      const initial = stateWith(project({ confluenceFolderUrl: folder }));
      const store = makeStore(initial);
      const out = await linkExistingScForProject('P1', { ...store, publishDeps: f.publishDeps });
      expect(out).toEqual({ status: 'skipped', reason: 'noFolder' });
      expect(f.calls).toHaveLength(0);
      expect(store.getState()).toBe(initial);
    }
  });

  it('tanpa PAT (kosong, spasi, atau loadToken gagal): dilewati tanpa panggilan jaringan', async () => {
    for (const token of [null, { token: '  ' }]) {
      const f = fakeClient({ search: FOUND, token });
      const initial = stateWith(project());
      const store = makeStore(initial);
      const out = await linkExistingScForProject('P1', { ...store, publishDeps: f.publishDeps });
      expect(out).toEqual({ status: 'skipped', reason: 'noPat' });
      expect(f.calls).toHaveLength(0);
      expect(store.getState()).toBe(initial);
    }
    const f = fakeClient({ search: FOUND });
    const store = makeStore(stateWith(project()));
    const publishDeps = {
      ...f.publishDeps,
      loadToken: async () => {
        throw new Error('storage rusak');
      },
    };
    expect(await linkExistingScForProject('P1', { ...store, publishDeps })).toEqual({
      status: 'skipped',
      reason: 'noPat',
    });
    expect(f.calls).toHaveLength(0);
  });

  it('link folder tidak valid: dilewati sebagai config tanpa panggilan pencarian', async () => {
    const f = fakeClient({ search: FOUND });
    const store = makeStore(stateWith(project({ confluenceFolderUrl: 'bukan link' })));
    const out = await linkExistingScForProject('P1', { ...store, publishDeps: f.publishDeps });
    expect(out).toEqual({ status: 'skipped', reason: 'config' });
    expect(f.calls.some((c) => c.startsWith('findPageByTitle'))).toBe(false);
  });

  it('project tidak ada atau sudah tertaut: dilewati tanpa panggilan jaringan', async () => {
    const f = fakeClient({ search: FOUND });
    const missing = makeStore(stateWith(project({ id: 'P9' })));
    expect(await linkExistingScForProject('P1', { ...missing, publishDeps: f.publishDeps })).toEqual({
      status: 'skipped',
      reason: 'noProject',
    });
    const linked = makeStore(stateWith(project({ scPage: { pageId: 'X', pageUrl: `${BASE}/x` } })));
    expect(await linkExistingScForProject('P1', { ...linked, publishDeps: f.publishDeps })).toEqual({
      status: 'skipped',
      reason: 'alreadyLinked',
    });
    expect(f.calls).toHaveLength(0);
  });

  it('project dihapus selama pencarian: tidak ada yang ditulis', async () => {
    let state = stateWith(project());
    const link = jest.fn();
    const base = fakeClient({ search: FOUND }).publishDeps;
    const publishDeps: PublishDeps = {
      ...base,
      client: {
        ...base.client,
        async findPageByTitle(...args) {
          state = { ...state, projects: [] };
          return base.client.findPageByTitle(...args);
        },
      },
    };
    const out = await linkExistingScForProject('P1', { getState: () => state, link, publishDeps });
    expect(out).toEqual({ status: 'skipped', reason: 'noProject' });
    expect(link).not.toHaveBeenCalled();
  });

  it('store tidak menerapkan tautan: dilaporkan notApplied, bukan linked', async () => {
    const f = fakeClient({ search: FOUND });
    const initial = stateWith(project());
    const out = await linkExistingScForProject('P1', {
      getState: () => initial,
      link: () => undefined,
      publishDeps: f.publishDeps,
    });
    expect(out).toEqual({ status: 'skipped', reason: 'notApplied' });
  });

  it('galat tak terduga dari dependensi tidak dilempar', async () => {
    const f = fakeClient();
    const store = makeStore(stateWith(project()));
    const out = await linkExistingScForProject('P1', {
      ...store,
      publishDeps: f.publishDeps,
      find: async () => {
        throw new Error('boom');
      },
    });
    expect(out).toEqual({ status: 'skipped', reason: 'error' });
  });
});
