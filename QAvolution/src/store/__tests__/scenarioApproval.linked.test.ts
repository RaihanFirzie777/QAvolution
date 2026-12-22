// Phase 11 task 6.1: Approve project tertaut (atau yang halamannya ketemu saat Approve).
// Validates: Requirements 2.1, 2.2, 2.3, 2.4
// Memakai runProjectApproval dengan layanan sungguhan (findExistingScPage, readScPage, createScSkeleton),
// ConfluenceClient palsu yang mencatat panggilan, dan reducer store sungguhan.
import type { ClientResult, ConfluenceClient, ConfluenceError, PageRef } from '../../services/confluence';
import { createScSkeleton, type PublishDeps } from '../../services/confluencePublish';
import { createEmptyState } from '../../services/workspaceStorage';
import type { Project, RunResult, ScenarioTestCase } from '../../types/scenario';
import type { AppState } from '../../types/workspace';
import { buildConfluenceStorageBody } from '../../utils/confluenceBody';
import { setProjectStatus } from '../scenario';
import { runProjectApproval, createScPageForApproval, type ApprovalDecision } from '../scenarioApproval';
import type { JiraSyncOutcome } from '../scenarioJira';

const BASE = 'https://confluence.bri.co.id';
const FOLDER = `${BASE}/spaces/MOA/pages/2230651492/SC+-+Fast+Onboarding`;
const SC_TITLE = 'SC - Fast Onboarding';
const AT = '2025-03-04T05:06:07.000Z';
const PAGE_URL = `${BASE}/pages/viewpage.action?pageId=OLD9`;

const okR = <T,>(value: T): ClientResult<T> => ({ ok: true, value });
const errR = <T,>(error: ConfluenceError, message = 'gagal'): ClientResult<T> => ({ ok: false, error, message });

function tc(n: number, over: Partial<ScenarioTestCase> = {}): ScenarioTestCase {
  return {
    id: `tc${n}`,
    projectId: 'P1',
    functionName: 'Login',
    name: `Skenario ${n}`,
    testData: '',
    steps: ['Langkah'],
    expectedResult: 'Berhasil',
    order: n,
    ...over,
  };
}

function pageBody(remote: ScenarioTestCase[], results: Array<RunResult | null> = [], keys: Record<string, string> = {}) {
  return buildConfluenceStorageBody({
    run: { results: remote.map((t, i) => ({ scenarioTestCaseId: t.id, result: results[i] ?? null, evidence: [] })) },
    testCases: remote,
    deviceLabels: ['Android', 'iOS', 'Huawei'],
    jiraTestKeys: keys,
  });
}

type Opts = {
  /** Hasil findPageByTitle per panggilan ke-n (mulai 1). Bawaan: null. */
  search?: (n: number) => PageRef | null;
  /** Bila diisi, setiap pencarian judul gagal dengan galat ini. */
  searchError?: ConfluenceError;
  body?: ClientResult<string>;
  create?: ClientResult<{ id: string; url: string }>;
};

const FOUND: PageRef = { id: 'OLD9', spaceKey: 'MOA' };

function fakeClient(opts: Opts = {}) {
  const calls: string[] = [];
  let searches = 0;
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
      return errR({ kind: 'bad_response' });
    },
    async testConnection() {
      return okR({ displayName: 'Tester' });
    },
    async getPage(_b, _a, id) {
      calls.push(`getPage:${id}`);
      if (id === '2230651492') return okR({ id, spaceKey: 'MOA' });
      return okR({ id, spaceKey: 'MOA', title: SC_TITLE, parentId: '2230651492' });
    },
    async getPageBody(_b, _a, id) {
      calls.push(`getPageBody:${id}`);
      return opts.body ?? okR(pageBody([tc(1)]));
    },
    async findPageByTitle() {
      searches += 1;
      calls.push('findPageByTitle');
      if (opts.searchError) return errR(opts.searchError);
      return okR(opts.search ? opts.search(searches) : null);
    },
    async createPage() {
      calls.push('createPage');
      return opts.create ?? okR({ id: 'NEW1', url: `${BASE}/x/NEW1` });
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
    loadToken: async () => ({ token: 'pat-token' }),
    fileExists: async () => true,
    save: () => undefined,
    now: () => new Date(AT),
  };
  const writes = () => calls.filter((c) => ['createPage', 'updatePageBody', 'uploadAttachment'].includes(c));
  return { calls, publishDeps, writes };
}

function project(extra: Partial<Project> = {}): Project {
  return {
    id: 'P1',
    title: 'Fast Onboarding',
    productId: 'brimo',
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: FOLDER,
    status: 'Draft',
    createdAt: AT,
    ...extra,
  };
}

function makeHarness(
  opts: Opts,
  localTcs: ScenarioTestCase[],
  projectExtra: Partial<Project> = {},
  jira: JiraSyncOutcome = { status: 'done' },
) {
  const f = fakeClient(opts);
  let state: AppState = { ...createEmptyState(), projects: [project(projectExtra)], scenarioTestCases: localTcs };
  const initial = state;
  const syncJira = jest.fn(async (): Promise<JiraSyncOutcome> => jira);
  const createSc = jest.fn((input: Parameters<typeof createScSkeleton>[0]) => createScSkeleton(input, f.publishDeps));
  const run = (decision?: ApprovalDecision) =>
    runProjectApproval('P1', decision, {
      getState: () => state,
      update: (reduce) => {
        state = reduce(state);
      },
      publishDeps: f.publishDeps,
      syncJira,
      createSc,
      approve: (id) => {
        const out = setProjectStatus(state, id, 'Approved');
        if (out.result.ok) state = out.state;
        return out.result;
      },
    });
  return {
    f,
    run,
    syncJira,
    createSc,
    initial,
    state: () => state,
    project: () => state.projects[0],
    tcs: () => state.scenarioTestCases,
  };
}

const LOCAL3 = [tc(1), tc(2), tc(3)];
const SAME_AS_LOCAL3 = pageBody(LOCAL3, ['Pass', null, 'Fail'], { tc1: 'K-1', tc2: 'K-2', tc3: 'K-3' });

describe('Approve project tertaut tanpa selisih (Requirement 2.1, 2.4)', () => {
  it('project tertaut: Jira dan pembuatan halaman tidak dipanggil, halaman tidak ditulis, key dari halaman tersimpan', async () => {
    const h = makeHarness(
      { body: okR(SAME_AS_LOCAL3) },
      LOCAL3,
      {
        scShared: true,
        scPage: { pageId: 'OLD9', pageUrl: PAGE_URL },
        scSync: { baseResults: {}, lastSyncedAt: AT },
        jiraTestKeys: { tc1: 'LOCAL-1' },
      },
    );

    const out = await h.run();

    expect(out).toEqual({ ok: true, page: { pageId: 'OLD9', pageUrl: PAGE_URL }, linked: true });
    expect(h.syncJira).not.toHaveBeenCalled();
    expect(h.createSc).not.toHaveBeenCalled();
    expect(h.f.writes()).toEqual([]);
    expect(h.f.calls).toContain('getPageBody:OLD9');
    const p = h.project();
    expect(p.status).toBe('Approved');
    // Key lokal tidak ditimpa, key yang belum ada diisi dari halaman.
    expect(p.jiraTestKeys).toEqual({ tc1: 'LOCAL-1', tc2: 'K-2', tc3: 'K-3' });
    expect(p.jiraScPagePatched).toBe(true);
    expect(p.scSync?.mismatchedTcIds).toEqual([]);
    expect(p.scSync?.missingTcIds).toEqual([]);
    // Isi TC tidak berubah tanpa selisih.
    expect(h.tcs()).toEqual(LOCAL3);
  });

  it('project belum tertaut tetapi halaman berjudul sama ketemu: ditautkan, bukan ditolak "SC sudah ada"', async () => {
    const h = makeHarness({ search: () => FOUND, body: okR(SAME_AS_LOCAL3) }, LOCAL3);

    const out = await h.run();

    expect(out).toEqual({ ok: true, page: { pageId: 'OLD9', pageUrl: PAGE_URL }, linked: true });
    expect(h.syncJira).not.toHaveBeenCalled();
    expect(h.createSc).not.toHaveBeenCalled();
    expect(h.f.writes()).toEqual([]);
    const p = h.project();
    expect(p.status).toBe('Approved');
    expect(p.scShared).toBe(true);
    expect(p.scPage).toEqual({ pageId: 'OLD9', pageUrl: PAGE_URL });
    expect(p.jiraTestKeys).toEqual({ tc1: 'K-1', tc2: 'K-2', tc3: 'K-3' });
    // Base_Hasil tidak diisi dari halaman; sinkronisasi pertama yang mengisinya (sharedSyncEngine).
    expect(p.scSync?.baseResults).toEqual({});
  });

  it('pembacaan halaman gagal: ditolak, project tetap Draft, tidak ada yang ditulis', async () => {
    const h = makeHarness({ search: () => FOUND, body: errR({ kind: 'network' }) }, LOCAL3);

    const out = await h.run();

    expect(out).toMatchObject({ ok: false, reason: 'searchFailed' });
    expect(h.project().status).toBe('Draft');
    expect(h.state()).toBe(h.initial);
    expect(h.syncJira).not.toHaveBeenCalled();
    expect(h.f.writes()).toEqual([]);
  });
});

describe('Approve dengan selisih TC (Requirement 2.2, 2.3)', () => {
  // Halaman memuat dua TC: TC1 sama dengan lokal, TC2 bernama dan berlangkah lain. TC3 lokal tidak ada di halaman.
  const body2 = pageBody([tc(1), tc(2, { name: 'Nama di halaman', steps: ['Langkah halaman'] })], ['Pass', 'Fail'], {
    tc1: 'K-1',
    tc2: 'K-2',
  });

  it('selisih tanpa keputusan: needsReview, tidak ada perubahan state, Jira, atau penulisan', async () => {
    const h = makeHarness({ search: () => FOUND, body: okR(body2) }, LOCAL3);

    const out = await h.run();

    expect(out.ok).toBe(false);
    if (out.ok || out.reason !== 'needsReview') throw new Error('harus needsReview');
    expect(out.review.nameDiffers).toEqual([
      { tcId: 'tc2', order: 2, localName: 'Skenario 2', remoteName: 'Nama di halaman' },
    ]);
    expect(out.review.localOnly).toEqual([{ tcId: 'tc3', order: 3, name: 'Skenario 3' }]);
    expect(out.review.remoteOnly).toEqual([]);
    expect(h.state()).toBe(h.initial);
    expect(h.project().status).toBe('Draft');
    expect(h.syncJira).not.toHaveBeenCalled();
    expect(h.createSc).not.toHaveBeenCalled();
    expect(h.f.writes()).toEqual([]);
  });

  it('TC hanya di halaman saja juga memicu dialog, sebagai informasi', async () => {
    const h = makeHarness({ search: () => FOUND, body: okR(pageBody([tc(1), tc(2), tc(3), tc(4)])) }, LOCAL3);

    const out = await h.run();

    if (out.ok || out.reason !== 'needsReview') throw new Error('harus needsReview');
    expect(out.review.remoteOnly).toEqual([{ position: 4, testCaseNo: 4, name: 'Skenario 4' }]);
    expect(out.review.nameDiffers).toEqual([]);
    expect(out.review.localOnly).toEqual([]);
    expect(h.state()).toBe(h.initial);
  });

  it('"Tautkan tanpa mengubah TC": isi TC tetap, selisih tercatat di mismatchedTcIds dan missingTcIds', async () => {
    const h = makeHarness({ search: () => FOUND, body: okR(body2) }, LOCAL3);

    const out = await h.run('keepLocal');

    expect(out).toEqual({ ok: true, page: { pageId: 'OLD9', pageUrl: PAGE_URL }, linked: true });
    expect(h.tcs()).toEqual(LOCAL3);
    const p = h.project();
    expect(p.status).toBe('Approved');
    expect(p.scShared).toBe(true);
    expect(p.scSync?.mismatchedTcIds).toEqual(['tc2']);
    expect(p.scSync?.missingTcIds).toEqual(['tc3']);
    // TC nama berbeda tidak ikut menerima key halaman.
    expect(p.jiraTestKeys).toEqual({ tc1: 'K-1' });
    expect(h.syncJira).not.toHaveBeenCalled();
    expect(h.createSc).not.toHaveBeenCalled();
    expect(h.f.writes()).toEqual([]);
  });

  it('"Ikuti Confluence": isi TC pasangan diganti isi halaman, TC yang tidak ada di halaman tetap ditandai', async () => {
    const h = makeHarness({ search: () => FOUND, body: okR(body2) }, LOCAL3);

    const out = await h.run('followRemote');

    expect(out).toEqual({ ok: true, page: { pageId: 'OLD9', pageUrl: PAGE_URL }, linked: true });
    const byId = (id: string) => h.tcs().find((t) => t.id === id)!;
    expect(byId('tc2')).toMatchObject({
      id: 'tc2',
      order: 2,
      name: 'Nama di halaman',
      steps: ['Langkah halaman'],
    });
    expect(byId('tc1')).toEqual(LOCAL3[0]);
    expect(byId('tc3')).toEqual(LOCAL3[2]);
    const p = h.project();
    expect(p.status).toBe('Approved');
    expect(p.scSync?.mismatchedTcIds).toEqual([]);
    expect(p.scSync?.missingTcIds).toEqual(['tc3']);
    // Pasangan nama berbeda dianggap TC yang sama setelah mengikuti halaman: key ikut diambil.
    expect(p.jiraTestKeys).toEqual({ tc1: 'K-1', tc2: 'K-2' });
    expect(h.syncJira).not.toHaveBeenCalled();
    expect(h.f.writes()).toEqual([]);
  });

  it('keputusan dipanggil ulang pada project yang sudah tertaut: Base_Hasil tidak diatur ulang', async () => {
    const h = makeHarness(
      { body: okR(body2) },
      LOCAL3,
      {
        scShared: true,
        scPage: { pageId: 'OLD9', pageUrl: PAGE_URL },
        scSync: { baseResults: { tc1: 'Blocked' }, lastSyncedAt: '2025-01-01T00:00:00.000Z' },
      },
    );

    const first = await h.run();
    expect(first).toMatchObject({ ok: false, reason: 'needsReview' });
    expect(h.state()).toBe(h.initial);

    const out = await h.run('keepLocal');
    expect(out).toMatchObject({ ok: true, linked: true });
    expect(h.project().scSync?.baseResults).toEqual({ tc1: 'Blocked' });
    expect(h.project().scSync?.mismatchedTcIds).toEqual(['tc2']);
    expect(h.project().scSync?.missingTcIds).toEqual(['tc3']);
  });
});

describe('Project tanpa halaman: alur lama (Requirement 2.4)', () => {
  it('halaman tidak ada: Jira dan createScSkeleton dipanggil, halaman dibuat, project tidak ditandai tertaut', async () => {
    const h = makeHarness({}, LOCAL3);

    const out = await h.run();

    expect(out).toEqual({ ok: true, page: { pageId: 'NEW1', pageUrl: `${BASE}/x/NEW1` } });
    expect(h.syncJira).toHaveBeenCalledTimes(1);
    expect(h.createSc).toHaveBeenCalledTimes(1);
    expect(h.f.calls.filter((c) => c === 'createPage')).toHaveLength(1);
    const p = h.project();
    expect(p.status).toBe('Approved');
    expect(p.scPage).toEqual({ pageId: 'NEW1', pageUrl: `${BASE}/x/NEW1` });
    expect(p.scShared).toBeUndefined();
  });

  it('Jira gagal: halaman tetap dibuat dan jiraWarning dilaporkan', async () => {
    const h = makeHarness({}, LOCAL3, {}, { status: 'failed', message: 'Jira mati' });

    const out = await h.run();

    expect(out).toEqual({
      ok: true,
      page: { pageId: 'NEW1', pageUrl: `${BASE}/x/NEW1` },
      jiraWarning: 'Jira mati',
    });
    expect(h.project().status).toBe('Approved');
  });

  it('pencarian gagal: alur lama menolak sebagai searchFailed tanpa membuat halaman', async () => {
    const h = makeHarness({ searchError: { kind: 'network' } }, LOCAL3);

    const out = await h.run();

    expect(out).toMatchObject({ ok: false, reason: 'searchFailed' });
    expect(h.project().status).toBe('Draft');
    expect(h.f.writes()).toEqual([]);
  });

  it('balapan create (judul baru dipakai orang lain, tidak terbaca ulang): tetap duplicate, project Draft', async () => {
    const h = makeHarness(
      { create: errR({ kind: 'http', status: 400, duplicateTitle: true }, 'duplikat') },
      LOCAL3,
    );

    const out = await h.run();

    expect(out).toMatchObject({ ok: false, reason: 'duplicate' });
    expect(h.project().status).toBe('Draft');
    expect(h.project().scPage).toBeUndefined();
  });

  it('balapan create yang halamannya terbaca ulang: ditautkan lewat jalur tertaut', async () => {
    // Pencarian 1 (sebelum Approve) dan 2 (di createScSkeleton) kosong; setelah create ditolak, pencarian 3 ketemu.
    const h = makeHarness(
      {
        search: (n) => (n >= 3 ? FOUND : null),
        create: errR({ kind: 'http', status: 400, duplicateTitle: true }, 'duplikat'),
        body: okR(SAME_AS_LOCAL3),
      },
      LOCAL3,
    );

    const out = await h.run();

    expect(out).toMatchObject({ ok: true, linked: true, page: { pageId: 'OLD9' } });
    const p = h.project();
    expect(p.status).toBe('Approved');
    expect(p.scShared).toBe(true);
  });
});

describe('createScPageForApproval', () => {
  it('halaman berjudul sama sudah ada: hasil existing (bukan duplicate), tidak ada halaman dibuat', async () => {
    const h = makeHarness({ search: () => FOUND }, LOCAL3);

    const out = await createScPageForApproval(h.state(), 'P1', h.createSc);

    expect(out).toEqual({ ok: true, existing: true, page: { pageId: 'OLD9', pageUrl: PAGE_URL } });
    expect(h.f.calls).not.toContain('createPage');
  });
});
