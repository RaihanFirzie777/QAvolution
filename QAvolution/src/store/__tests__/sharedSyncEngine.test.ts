// Phase 11 task 7.1: mesin sinkronisasi project bersama.
// Validates: Requirements 3.1, 3.2, 3.3, 3.4, 4.2, 4.3, 5.5
// Memakai readScPage, planSync, dan aksi store sungguhan dengan ConfluenceClient palsu.
import type { ClientResult, ConfluenceClient, ConfluenceError } from '../../services/confluence';
import type { PublishDeps, TcSendOutcome } from '../../services/confluencePublish';
import { readScPage } from '../../services/confluenceSync';
import { createEmptyState, deserialize, serialize } from '../../services/workspaceStorage';
import type { Project, ProjectStatus, RunResult, ScenarioTestCase } from '../../types/scenario';
import type { AppState } from '../../types/workspace';
import { buildConfluenceStorageBody } from '../../utils/confluenceBody';
import {
  applyRemoteContent,
  applyRemoteResults,
  markSent,
  resolveConflict,
  setSyncMarkers,
} from '../scenario';
import { syncSharedProject, writtenResultsOf, type SyncOutcome } from '../sharedSyncEngine';

const BASE = 'https://confluence.bri.co.id';
const FOLDER = `${BASE}/spaces/MOA/pages/2230651492/SC+-+Fast+Onboarding`;
const AT = '2025-03-04T05:06:07.000Z';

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

function pageBody(tcs: ScenarioTestCase[], results: Array<RunResult | null>): string {
  return buildConfluenceStorageBody({
    run: { results: tcs.map((t, i) => ({ scenarioTestCaseId: t.id, result: results[i] ?? null, evidence: [] })) },
    testCases: tcs,
    deviceLabels: ['Android', 'iOS', 'Huawei'],
    jiraTestKeys: {},
  });
}

type ClientOpts = {
  body?: ClientResult<string>;
  connection?: ClientResult<{ displayName: string }>;
  token?: { token: string } | null;
};

function fakeClient(opts: ClientOpts = {}) {
  const calls: string[] = [];
  const onPatRejected = jest.fn(async () => undefined);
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
      calls.push('testConnection');
      return opts.connection ?? okR({ displayName: 'Tester' });
    },
    async getPage(_b, _a, id) {
      calls.push(`getPage:${id}`);
      return okR({ id, spaceKey: 'MOA', title: 'SC - Fast Onboarding', parentId: '2230651492' });
    },
    async getPageBody(_b, _a, id) {
      calls.push(`getPageBody:${id}`);
      return opts.body ?? okR(pageBody([tc(1)], [null]));
    },
    async findPageByTitle() {
      calls.push('findPageByTitle');
      return okR(null);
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
    onPatRejected,
    fileExists: async () => true,
    save: () => undefined,
    now: () => new Date(AT),
  };
  return { calls, publishDeps, onPatRejected };
}

function project(extra: Partial<Project> = {}, status: ProjectStatus = 'Approved'): Project {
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
    scShared: true,
    scPage: { pageId: 'OLD9', pageUrl: `${BASE}/pages/viewpage.action?pageId=OLD9` },
    scSync: { baseResults: {} },
    ...extra,
  };
}

function stateWith(p: Project, tcs: ScenarioTestCase[]): AppState {
  return { ...createEmptyState(), projects: [p], scenarioTestCases: tcs };
}

function makeStore(initial: AppState) {
  let state = initial;
  return {
    get: () => state,
    set: (next: AppState) => {
      state = next;
    },
    deps: {
      getState: () => state,
      applyRemoteResults: (id: string, items: Parameters<typeof applyRemoteResults>[2], at: string) => {
        state = applyRemoteResults(state, id, items, at);
      },
      applyRemoteContent: (id: string, patches: Parameters<typeof applyRemoteContent>[2]) => {
        state = applyRemoteContent(state, id, patches);
      },
      setSyncMarkers: (id: string, markers: Parameters<typeof setSyncMarkers>[2]) => {
        state = setSyncMarkers(state, id, markers);
      },
    },
  };
}

const proj = (s: AppState) => s.projects[0];
const localResult = (s: AppState, tcId: string) =>
  proj(s).draftResults?.find((r) => r.scenarioTestCaseId === tcId)?.result ?? null;
const draft = (tcId: string, result: RunResult | null) => ({ scenarioTestCaseId: tcId, result, evidence: [] });

async function sync(store: ReturnType<typeof makeStore>, f: ReturnType<typeof fakeClient>): Promise<SyncOutcome> {
  return syncSharedProject('P1', { ...store.deps, publishDeps: f.publishDeps });
}

function okOutcome(out: SyncOutcome) {
  if (!out.ok) throw new Error(`sinkronisasi gagal: ${out.reason} ${out.message}`);
  return out;
}

describe('syncSharedProject: hasil (Requirement 3.1)', () => {
  it('sinkronisasi pertama: TC lokal NOT RUN dan halaman Pass langsung diterapkan, base dicatat', async () => {
    const tcs = [tc(1), tc(2)];
    const f = fakeClient({ body: okR(pageBody(tcs, ['Pass', null])) });
    const store = makeStore(stateWith(project(), tcs));
    const out = okOutcome(await sync(store, f));
    expect(out).toMatchObject({ applied: 1, contentApplied: 0, conflicts: [], mismatched: [], missing: [], remoteOnly: 0, changed: true });
    expect(localResult(store.get(), 'tc1')).toBe('Pass');
    expect(proj(store.get()).scSync?.baseResults).toEqual({ tc1: 'Pass', tc2: null });
    expect(proj(store.get()).scSync?.lastSyncedAt).toBe(AT);
    // Hanya membaca: tidak ada tulis ke halaman.
    expect(f.calls).not.toContain('updatePageBody');
    expect(f.calls).not.toContain('createPage');
  });

  it('sinkronisasi pertama: hasil lokal berbeda dari halaman tanpa base tercatat, halaman diterapkan', async () => {
    const tcs = [tc(1)];
    const f = fakeClient({ body: okR(pageBody(tcs, ['Fail'])) });
    const initial = { ...stateWith(project(), tcs) };
    initial.projects = [project({ draftResults: [draft('tc1', 'Pass')] })];
    const store = makeStore(initial);
    const out = okOutcome(await sync(store, f));
    expect(out.applied).toBe(1);
    expect(out.conflicts).toEqual([]);
    expect(localResult(store.get(), 'tc1')).toBe('Fail');
    expect(proj(store.get()).scSync?.baseResults).toEqual({ tc1: 'Fail' });
  });

  it('hasil sama: tidak ada perubahan hasil, base disamakan; putaran kedua tidak mengubah state', async () => {
    const tcs = [tc(1), tc(2)];
    const f = fakeClient({ body: okR(pageBody(tcs, ['Pass', null])) });
    const store = makeStore(stateWith(project({ draftResults: [draft('tc1', 'Pass')] }), tcs));
    const first = okOutcome(await sync(store, f));
    expect(first).toMatchObject({ applied: 0, changed: false });
    expect(proj(store.get()).scSync?.baseResults).toEqual({ tc1: 'Pass', tc2: null });
    const settled = store.get();
    const second = okOutcome(await sync(store, f));
    expect(second).toMatchObject({ applied: 0, conflicts: [], changed: false });
    expect(store.get()).toBe(settled);
  });

  it('lokal sama dengan base dan halaman berbeda: halaman diterapkan, base diperbarui (evidence tetap)', async () => {
    const tcs = [tc(1)];
    const ev = {
      id: 'E1',
      testCaseId: 'tc1',
      type: 'image' as const,
      uri: 'file:///e.jpg',
      device: 'Android',
      capturedAt: AT,
    };
    const f = fakeClient({ body: okR(pageBody(tcs, ['Blocked'])) });
    const store = makeStore(
      stateWith(
        project({
          draftResults: [{ scenarioTestCaseId: 'tc1', result: 'Pass', evidence: [ev] }],
          scSync: { baseResults: { tc1: 'Pass' } },
        }),
        tcs,
      ),
    );
    const out = okOutcome(await sync(store, f));
    expect(out.applied).toBe(1);
    expect(localResult(store.get(), 'tc1')).toBe('Blocked');
    expect(proj(store.get()).draftResults?.[0].evidence).toEqual([ev]);
    expect(proj(store.get()).scSync?.baseResults.tc1).toBe('Blocked');
  });

  it('lokal berbeda dari base dan halaman sama dengan base: hasil lokal dipertahankan', async () => {
    const tcs = [tc(1)];
    const f = fakeClient({ body: okR(pageBody(tcs, ['Pass'])) });
    const initial = stateWith(project({ draftResults: [draft('tc1', 'Fail')], scSync: { baseResults: { tc1: 'Pass' } } }), tcs);
    const store = makeStore(initial);
    const out = okOutcome(await sync(store, f));
    expect(out).toMatchObject({ applied: 0, conflicts: [], changed: false });
    expect(localResult(store.get(), 'tc1')).toBe('Fail');
    expect(proj(store.get()).scSync?.baseResults.tc1).toBe('Pass');
  });

  it('bentrok dicatat, hasil lokal tidak berubah, dan tidak berulang setelah "Kirim punya saya"', async () => {
    const tcs = [tc(1)];
    const f = fakeClient({ body: okR(pageBody(tcs, ['Blocked'])) });
    const store = makeStore(stateWith(project({ draftResults: [draft('tc1', 'Fail')], scSync: { baseResults: { tc1: 'Pass' } } }), tcs));
    const first = okOutcome(await sync(store, f));
    expect(first).toMatchObject({ applied: 0, conflicts: ['tc1'], changed: true });
    expect(localResult(store.get(), 'tc1')).toBe('Fail');
    expect(proj(store.get()).scSync?.conflictTcIds).toEqual(['tc1']);

    // User memilih "Kirim punya saya".
    store.set(resolveConflict(store.get(), 'P1', 'tc1', 'local', 'Blocked'));
    expect(proj(store.get()).scSync?.sendLocalTcIds).toEqual(['tc1']);
    const again = okOutcome(await sync(store, f));
    expect(again).toMatchObject({ conflicts: [], changed: false });
    expect(proj(store.get()).scSync?.conflictTcIds ?? []).toEqual([]);
    expect(proj(store.get()).scSync?.sendLocalTcIds).toEqual(['tc1']);
    expect(localResult(store.get(), 'tc1')).toBe('Fail');

    // Hasil halaman berubah lagi: bentrok baru muncul.
    const f2 = fakeClient({ body: okR(pageBody(tcs, [null])) });
    const third = okOutcome(await sync(store, f2));
    expect(third.conflicts).toEqual(['tc1']);
    expect(proj(store.get()).scSync?.sendLocalTcIds ?? []).toEqual([]);
  });

  it('markSent membersihkan penanda kirim punya saya dan memperbarui base', async () => {
    const tcs = [tc(1)];
    const f = fakeClient({ body: okR(pageBody(tcs, ['Blocked'])) });
    const store = makeStore(stateWith(project({ draftResults: [draft('tc1', 'Fail')], scSync: { baseResults: { tc1: 'Pass' } } }), tcs));
    await sync(store, f);
    store.set(resolveConflict(store.get(), 'P1', 'tc1', 'local', 'Blocked'));
    store.set(markSent(store.get(), 'P1', [{ tcId: 'tc1', value: 'Fail' }]));
    expect(proj(store.get()).scSync?.baseResults.tc1).toBe('Fail');
    expect(proj(store.get()).scSync?.sendLocalTcIds).toEqual([]);
    expect(proj(store.get()).scSync?.sendLocalRemote).toEqual({});
    // Halaman setelah kirim berisi Fail: tidak ada perubahan.
    const after = fakeClient({ body: okR(pageBody(tcs, ['Fail'])) });
    expect(okOutcome(await sync(store, after))).toMatchObject({ applied: 0, conflicts: [], changed: false });
  });

  it('Completed, tidak tertaut, atau tanpa halaman dilewati tanpa panggilan jaringan', async () => {
    const tcs = [tc(1)];
    const cases: Project[] = [
      project({}, 'Completed'),
      project({ scShared: false }),
      project({ scShared: undefined }),
      project({ scPage: undefined }),
    ];
    for (const p of cases) {
      const f = fakeClient();
      const store = makeStore(stateWith(p, tcs));
      const initial = store.get();
      const out = await sync(store, f);
      expect(out).toMatchObject({ ok: false, reason: 'skipped' });
      expect(f.calls).toHaveLength(0);
      expect(store.get()).toBe(initial);
    }
    const f = fakeClient();
    const store = makeStore(stateWith(project(), tcs));
    expect(await syncSharedProject('nope', { ...store.deps, publishDeps: f.publishDeps })).toMatchObject({
      ok: false,
      reason: 'skipped',
    });
  });

  it('project menjadi Completed selama pembacaan: tidak ada yang diterapkan', async () => {
    const tcs = [tc(1)];
    const f = fakeClient({ body: okR(pageBody(tcs, ['Pass'])) });
    const store = makeStore(stateWith(project(), tcs));
    const read: typeof readScPage = async (input, deps) => {
      store.set({ ...store.get(), projects: [{ ...proj(store.get()), status: 'Completed' }] });
      return readScPage(input, deps);
    };
    const out = await syncSharedProject('P1', { ...store.deps, publishDeps: f.publishDeps, read });
    expect(out).toMatchObject({ ok: false, reason: 'skipped' });
    expect(localResult(store.get(), 'tc1')).toBeNull();
  });
});

describe('syncSharedProject: isi (Requirement 4.2, 4.3)', () => {
  const tcs = [tc(1), tc(2)];
  const edited = [tc(1, { steps: ['Langkah baru', 'Dua'], expectedResult: 'Sukses' }), tc(2)];

  it('project Approved: isi dari halaman diterapkan, id, order, dan jiraKey tetap', async () => {
    const f = fakeClient({ body: okR(pageBody(edited, [null, null])) });
    const local = tcs.map((t) => ({ ...t, jiraKey: 'https://jira.bri.co.id/browse/SQA-1' }));
    const store = makeStore(stateWith(project(), local));
    const out = okOutcome(await sync(store, f));
    expect(out).toMatchObject({ contentApplied: 1, applied: 0, changed: true });
    const t1 = store.get().scenarioTestCases[0];
    expect(t1.steps).toEqual(['Langkah baru', 'Dua']);
    expect(t1.expectedResult).toBe('Sukses');
    expect(t1).toMatchObject({ id: 'tc1', order: 1, jiraKey: 'https://jira.bri.co.id/browse/SQA-1', projectId: 'P1' });
    expect(store.get().scenarioTestCases[1]).toBe(local[1]);
    // Putaran kedua: tidak ada perubahan lagi.
    const settled = store.get();
    expect(okOutcome(await sync(store, f))).toMatchObject({ contentApplied: 0, changed: false });
    expect(store.get()).toBe(settled);
  });

  it('project Draft: hanya penanda perbedaan isi, TC tidak diubah', async () => {
    const f = fakeClient({ body: okR(pageBody(edited, [null, null])) });
    const store = makeStore(stateWith(project({}, 'Draft'), tcs));
    const out = okOutcome(await sync(store, f));
    expect(out).toMatchObject({ contentApplied: 0, contentDiffs: ['tc1'], changed: true });
    expect(store.get().scenarioTestCases).toEqual(tcs);
  });

  it('TC halaman tidak lengkap: isi lokal tidak ditimpa dengan nilai kosong', async () => {
    const broken = [tc(1, { steps: [''], expectedResult: '' }), tc(2)];
    const f = fakeClient({ body: okR(pageBody(broken, [null, null])) });
    const store = makeStore(stateWith(project(), tcs));
    const out = okOutcome(await sync(store, f));
    expect(out.contentApplied).toBe(0);
    expect(store.get().scenarioTestCases).toEqual(tcs);
  });
});

describe('syncSharedProject: mismatch, missing, dan TC yang hanya ada di halaman (Requirement 2.2, 2.3, 4.4)', () => {
  it('TC mismatched dikecualikan dari hasil dan isi, penanda dari Approve tetap, TC halaman lain diterapkan', async () => {
    const local = [tc(1), tc(2, { name: 'Nama lokal' }), tc(3)];
    const page = [tc(1), tc(2, { name: 'Nama halaman', steps: ['Lain'] })];
    const f = fakeClient({ body: okR(pageBody(page, ['Pass', 'Fail'])) });
    const store = makeStore(
      stateWith(project({ scSync: { baseResults: {}, mismatchedTcIds: ['tc2'], missingTcIds: ['tc3'] } }), local),
    );
    const out = okOutcome(await sync(store, f));
    expect(out).toMatchObject({ applied: 1, mismatched: ['tc2'], missing: ['tc3'], remoteOnly: 0, contentApplied: 0 });
    expect(localResult(store.get(), 'tc1')).toBe('Pass');
    expect(localResult(store.get(), 'tc2')).toBeNull();
    expect(store.get().scenarioTestCases[1]).toBe(local[1]);
    expect(proj(store.get()).scSync).toMatchObject({ mismatchedTcIds: ['tc2'], missingTcIds: ['tc3'] });
  });

  it('TC yang kini cocok keluar dari mismatched dan ikut disinkronkan; TC halaman tambahan hanya dihitung', async () => {
    const local = [tc(1), tc(2, { name: 'Nama sama' })];
    const page = [tc(1), tc(2, { name: 'Nama sama' }), tc(3)];
    const f = fakeClient({ body: okR(pageBody(page, [null, 'Blocked', 'Pass'])) });
    const store = makeStore(stateWith(project({ scSync: { baseResults: {}, mismatchedTcIds: ['tc2'] } }), local));
    const out = okOutcome(await sync(store, f));
    expect(out).toMatchObject({ applied: 1, mismatched: [], missing: [], remoteOnly: 1 });
    expect(localResult(store.get(), 'tc2')).toBe('Blocked');
    expect(proj(store.get()).scSync?.mismatchedTcIds).toEqual([]);
    expect(store.get().scenarioTestCases).toHaveLength(2);
  });

  it('halaman tanpa TC dilaporkan galat dan tidak mengubah penanda', async () => {
    const f = fakeClient({ body: okR('<p>halaman biasa</p>') });
    const store = makeStore(stateWith(project({ scSync: { baseResults: {}, missingTcIds: ['tc1'] } }), [tc(1)]));
    const initial = store.get();
    const out = await sync(store, f);
    expect(out).toMatchObject({ ok: false, reason: 'error' });
    expect(store.get()).toBe(initial);
  });
});

describe('syncSharedProject: galat (Requirement 5.5)', () => {
  const tcs = [tc(1)];
  async function failWith(opts: ClientOpts) {
    const f = fakeClient(opts);
    const store = makeStore(stateWith(project(), tcs));
    const initial = store.get();
    const out = await sync(store, f);
    expect(store.get()).toBe(initial);
    return { out, f };
  }

  it('PAT belum ada: reason pat, tanpa panggilan jaringan dan tanpa menandai kedaluwarsa', async () => {
    const { out, f } = await failWith({ token: null });
    expect(out).toMatchObject({ ok: false, reason: 'pat' });
    expect(f.calls).toHaveLength(0);
    expect(f.onPatRejected).not.toHaveBeenCalled();
  });

  it('PAT ditolak (401): reason pat dan PAT ditandai kedaluwarsa', async () => {
    const { out, f } = await failWith({ connection: errR({ kind: 'http', status: 401, duplicateTitle: false }) });
    expect(out).toMatchObject({ ok: false, reason: 'pat' });
    expect(f.onPatRejected).toHaveBeenCalledTimes(1);
  });

  it('jaringan putus saat verifikasi atau saat membaca: reason network, PAT tidak ditandai kedaluwarsa', async () => {
    const a = await failWith({ connection: errR({ kind: 'network' }) });
    expect(a.out).toMatchObject({ ok: false, reason: 'network' });
    expect(a.f.onPatRejected).not.toHaveBeenCalled();
    const b = await failWith({ body: errR({ kind: 'network' }) });
    expect(b.out).toMatchObject({ ok: false, reason: 'network' });
    expect(b.f.onPatRejected).not.toHaveBeenCalled();
    const c = await failWith({ body: errR({ kind: 'timeout' }) });
    expect(c.out).toMatchObject({ ok: false, reason: 'network' });
  });

  it('halaman 404 dan 403 menghasilkan notFound dan forbidden tanpa crash', async () => {
    const nf = await failWith({ body: errR({ kind: 'http', status: 404, duplicateTitle: false }) });
    expect(nf.out).toMatchObject({ ok: false, reason: 'notFound' });
    const fb = await failWith({ body: errR({ kind: 'http', status: 403, duplicateTitle: false }) });
    expect(fb.out).toMatchObject({ ok: false, reason: 'forbidden' });
    expect(fb.f.onPatRejected).not.toHaveBeenCalled();
  });

  it('dependensi yang melempar menghasilkan reason error, tidak dilempar', async () => {
    const f = fakeClient();
    const store = makeStore(stateWith(project(), tcs));
    const out = await syncSharedProject('P1', {
      ...store.deps,
      publishDeps: f.publishDeps,
      read: async () => {
        throw new Error('boom');
      },
    });
    expect(out).toMatchObject({ ok: false, reason: 'error' });
  });
});

describe('writtenResultsOf dan markSent (Requirement 3.3)', () => {
  const tcs = [tc(1), tc(2), tc(3)];
  const results = [draft('tc1', 'Pass'), draft('tc2', null), draft('tc3', 'Fail')];
  const sent = (items: Array<[number, 'sent' | 'partial' | 'failed' | 'not_found' | 'no_evidence']>, pageError?: string): TcSendOutcome => ({
    ok: true,
    pageId: 'OLD9',
    items: items.map(([testCaseNo, status]) => ({ testCaseNo, status, failures: [] })),
    ...(pageError !== undefined && { pageError }),
  });

  it('hanya TC ketemu di halaman dengan hasil non-null', () => {
    expect(
      writtenResultsOf(results, tcs, sent([[1, 'sent'], [2, 'no_evidence'], [3, 'not_found']])),
    ).toEqual([{ tcId: 'tc1', value: 'Pass' }]);
    expect(writtenResultsOf(results, tcs, sent([[1, 'partial'], [3, 'failed']]))).toEqual([
      { tcId: 'tc1', value: 'Pass' },
      { tcId: 'tc3', value: 'Fail' },
    ]);
  });

  it('pengiriman gagal atau halaman tidak bisa ditulis tidak memperbarui base', () => {
    expect(writtenResultsOf(results, tcs, { ok: false, reason: 'searchFailed', message: 'x' })).toEqual([]);
    expect(writtenResultsOf(results, tcs, sent([[1, 'sent']], 'versi bentrok'))).toEqual([]);
  });

  it('markSent dengan hasil terkirim menyamakan base sehingga sinkronisasi berikutnya tidak bentrok', async () => {
    const page = [tc(1)];
    let state = stateWith(project({ draftResults: [draft('tc1', 'Fail')], scSync: { baseResults: { tc1: 'Pass' } } }), page);
    state = markSent(state, 'P1', writtenResultsOf([draft('tc1', 'Fail')], page, sent([[1, 'sent']])));
    expect(proj(state).scSync?.baseResults).toEqual({ tc1: 'Fail' });
    const store = makeStore(state);
    const f = fakeClient({ body: okR(pageBody(page, ['Fail'])) });
    expect(okOutcome(await sync(store, f))).toMatchObject({ applied: 0, conflicts: [], changed: false });
  });
});

describe('penyimpanan penanda baru', () => {
  it('sendLocalTcIds dan sendLocalRemote bertahan serialize lalu deserialize; yang rusak dibuang', () => {
    const tcs = [tc(1)];
    let state = stateWith(project({ draftResults: [draft('tc1', 'Fail')], scSync: { baseResults: { tc1: 'Pass' } } }), tcs);
    state = resolveConflict(state, 'P1', 'tc1', 'local', 'Blocked');
    expect(deserialize(serialize(state))).toEqual(state);
    const raw = JSON.parse(serialize(state));
    raw.projects[0].scSync.sendLocalTcIds = [1];
    raw.projects[0].scSync.sendLocalRemote = { tc1: 'Maybe' };
    const loaded = deserialize(JSON.stringify(raw)) as AppState;
    expect(loaded.projects[0].scSync?.sendLocalTcIds).toBeUndefined();
    expect(loaded.projects[0].scSync?.sendLocalRemote).toBeUndefined();
    expect(loaded.projects[0].scSync?.baseResults).toEqual({ tc1: 'Pass' });
  });
});
