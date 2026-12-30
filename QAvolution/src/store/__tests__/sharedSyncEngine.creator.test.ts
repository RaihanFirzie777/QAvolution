// Phase 13 task 115.1: sinkronisasi hasil untuk Pembuat (test-first; tes khusus Pembuat gagal sampai 115.2).
// Validates: Requirements 117
import fc from 'fast-check';
import type { ClientResult, ConfluenceClient, ConfluenceError } from '../../services/confluence';
import type { PublishDeps } from '../../services/confluencePublish';
import { createEmptyState } from '../../services/workspaceStorage';
import type { Project, ProjectRun, ProjectStatus, RunResult, ScenarioTestCase } from '../../types/scenario';
import type { AppState } from '../../types/workspace';
import { buildConfluenceStorageBody } from '../../utils/confluenceBody';
import {
  applyRemoteContent,
  applyRemoteResults,
  recordSentToPage,
  resolveConflict,
  setSyncMarkers,
} from '../scenario';
import { savedResultsOf } from '../projectProgress';
import { syncSharedProject, type SyncOutcome } from '../sharedSyncEngine';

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

function fakeClient(body: string) {
  const calls: string[] = [];
  const client: ConfluenceClient = {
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
      return okR({ displayName: 'Tester' });
    },
    async getPage(_b, _a, id) {
      calls.push(`getPage:${id}`);
      return okR({ id, spaceKey: 'MOA', title: 'SC - Fast Onboarding', parentId: '2230651492' });
    },
    async getPageBody(_b, _a, id) {
      calls.push(`getPageBody:${id}`);
      return okR(body);
    },
    async findPageByTitle() {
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
    loadToken: async () => ({ token: 'pat-token' }),
    onPatRejected: async () => undefined,
    fileExists: async () => true,
    save: () => undefined,
    now: () => new Date(AT),
  };
  return { calls, publishDeps };
}

function creatorProject(extra: Partial<Project> = {}, status: ProjectStatus = 'Approved'): Project {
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
    shareCode: 'ABCD-1234',
    collaborators: [],
    scPage: { pageId: 'OLD9', pageUrl: `${BASE}/pages/viewpage.action?pageId=OLD9` },
    ...extra,
  };
}

const linkedProject = (extra: Partial<Project> = {}, status: ProjectStatus = 'Approved'): Project => {
  const { shareCode: _s, collaborators: _c, ...rest } = creatorProject({}, status);
  return { ...rest, scShared: true, scSync: { baseResults: {} }, ...extra };
};

function stateWith(p: Project, tcs: ScenarioTestCase[], runs: ProjectRun[] = []): AppState {
  return { ...createEmptyState(), projects: [p], scenarioTestCases: tcs, projectRuns: runs };
}

function makeStore(initial: AppState) {
  let state = initial;
  return {
    get: () => state,
    update: (fn: (s: AppState) => AppState) => {
      state = fn(state);
    },
    deps: {
      getState: () => state,
      applyRemoteResults: (id: string, items: Parameters<typeof applyRemoteResults>[2], at: string) => {
        state = applyRemoteResults(state, id, items, at);
      },
      applyRemoteContent: jest.fn((id: string, patches: Parameters<typeof applyRemoteContent>[2]) => {
        state = applyRemoteContent(state, id, patches);
      }),
      setSyncMarkers: (id: string, markers: Parameters<typeof setSyncMarkers>[2]) => {
        state = setSyncMarkers(state, id, markers);
      },
    },
  };
}

const draft = (tcId: string, result: RunResult | null) => ({ scenarioTestCaseId: tcId, result, evidence: [] });
const resultOf = (s: AppState, tcId: string) =>
  savedResultsOf(s, 'P1').find((r) => r.scenarioTestCaseId === tcId)?.result ?? null;

async function sync(store: ReturnType<typeof makeStore>, body: string, extra: Record<string, unknown> = {}): Promise<SyncOutcome> {
  const f = fakeClient(body);
  return syncSharedProject('P1', { ...store.deps, publishDeps: f.publishDeps, ...extra });
}

function ok(out: SyncOutcome) {
  if (!out.ok) throw new Error(`sinkronisasi gagal: ${out.reason} ${out.message}`);
  return out;
}

describe('sinkronisasi Pembuat (Requirement 117)', () => {
  it('hasil halaman berbeda, base ada dan lokal == base: halaman diterapkan', async () => {
    const tcs = [tc(1)];
    const store = makeStore(
      stateWith(creatorProject({ draftResults: [draft('tc1', 'Pass')], scSync: { baseResults: { tc1: 'Pass' } } }), tcs),
    );
    const out = ok(await sync(store, pageBody(tcs, ['Fail'])));
    expect(out).toMatchObject({ applied: 1, conflicts: [], changed: true });
    expect(resultOf(store.get(), 'tc1')).toBe('Fail');
  });

  it('sinkronisasi pertama tanpa base, lokal berbeda dari halaman: bentrok, lokal tidak berubah', async () => {
    const tcs = [tc(1)];
    const store = makeStore(stateWith(creatorProject({ draftResults: [draft('tc1', 'Pass')] }), tcs));
    const out = ok(await sync(store, pageBody(tcs, ['Fail'])));
    expect(out.conflicts).toEqual(['tc1']);
    expect(out.applied).toBe(0);
    expect(out.changed).toBe(true);
    expect(resultOf(store.get(), 'tc1')).toBe('Pass');
  });

  it('hasil sama dengan halaman tanpa base: dicatat sebagai base, tidak bentrok', async () => {
    const tcs = [tc(1), tc(2)];
    const store = makeStore(stateWith(creatorProject({ draftResults: [draft('tc1', 'Pass')] }), tcs));
    const out = ok(await sync(store, pageBody(tcs, ['Pass', null])));
    expect(out).toMatchObject({ applied: 0, conflicts: [], changed: false });
    expect(store.get().projects[0].scSync?.baseResults).toEqual({ tc1: 'Pass', tc2: null });
  });

  it('isi TC Pembuat tidak berubah walau isi halaman berbeda', async () => {
    const tcs = [tc(1)];
    const edited = [tc(1, { steps: ['Baru'], expectedResult: 'Lain' })];
    const store = makeStore(stateWith(creatorProject({ scSync: { baseResults: { tc1: null } } }), tcs));
    const out = ok(await sync(store, pageBody(edited, [null])));
    expect(store.deps.applyRemoteContent).not.toHaveBeenCalled();
    expect(out.contentApplied).toBe(0);
    expect(out.contentDiffs).toEqual([]);
    expect(store.get().scenarioTestCases).toEqual(tcs);
  });

  it('hasil yang hanya ada di run terbaru (draftResults undefined) terbaca lewat savedResultsOf', async () => {
    const tcs = [tc(1), tc(2)];
    const run: ProjectRun = {
      id: 'R1',
      projectId: 'P1',
      title: 'Fast Onboarding',
      productId: 'brimo',
      finishedAt: AT,
      confirmedAt: AT,
      testerPersonalNumber: '1',
      testerDisplayName: null,
      results: [draft('tc1', 'Pass'), draft('tc2', 'Fail')],
      pass: 1,
      fail: 1,
      blocked: 0,
      total: 2,
      confluence: { status: 'not_sent' },
    };
    const store = makeStore(stateWith(creatorProject(), tcs, [run]));
    // Halaman sama dengan run: tidak ada bentrok (run terbaca sebagai hasil lokal).
    const out = ok(await sync(store, pageBody(tcs, ['Pass', 'Fail'])));
    expect(out.conflicts).toEqual([]);
    // Halaman berbeda pada TC 1 tanpa base: bentrok, run tidak berubah.
    const store2 = makeStore(stateWith(creatorProject(), tcs, [run]));
    const out2 = ok(await sync(store2, pageBody(tcs, ['Blocked', 'Fail'])));
    expect(out2.conflicts).toEqual(['tc1']);
    expect(resultOf(store2.get(), 'tc1')).toBe('Pass');
    expect(resultOf(store2.get(), 'tc2')).toBe('Fail');
  });

  it('applyRemoteResults tanpa draftResults membangun daftar penuh dari savedResultsOf dan idempoten', () => {
    const tcs = [tc(1), tc(2)];
    const run: ProjectRun = {
      id: 'R1',
      projectId: 'P1',
      title: 't',
      productId: 'brimo',
      finishedAt: AT,
      confirmedAt: AT,
      testerPersonalNumber: '1',
      testerDisplayName: null,
      results: [draft('tc1', 'Pass'), draft('tc2', 'Fail')],
      pass: 1,
      fail: 1,
      blocked: 0,
      total: 2,
      confluence: { status: 'not_sent' },
    };
    const state = stateWith(creatorProject({ scSync: { baseResults: { tc1: 'Pass', tc2: 'Fail' } } }), tcs, [run]);
    const once = applyRemoteResults(state, 'P1', [{ tcId: 'tc1', value: 'Blocked' }], AT);
    expect(resultOf(once, 'tc1')).toBe('Blocked');
    expect(resultOf(once, 'tc2')).toBe('Fail');
    expect(once.projects[0].draftResults).toHaveLength(2);
    const twice = applyRemoteResults(once, 'P1', [{ tcId: 'tc1', value: 'Blocked' }], AT);
    expect(twice).toEqual(once);
  });

  it('Completed: dilewati', async () => {
    const tcs = [tc(1)];
    const store = makeStore(stateWith(creatorProject({}, 'Completed'), tcs));
    expect(await sync(store, pageBody(tcs, ['Pass']))).toMatchObject({ ok: false, reason: 'skipped' });
  });

  it('collaborator disegarkan tiap putaran berhasil bila setCollaborators diberikan', async () => {
    const tcs = [tc(1)];
    const store = makeStore(stateWith(creatorProject({ scSync: { baseResults: { tc1: null } } }), tcs));
    const extra = { setCollaborators: jest.fn() };
    const a = ok(await sync(store, pageBody(tcs, [null]), extra));
    const b = ok(await sync(store, pageBody(tcs, [null]), extra));
    expect(a.collab).toMatchObject({ ok: true });
    expect(b.collab).toMatchObject({ ok: true });
  });
});

describe('project tertaut tidak berubah (regresi)', () => {
  it('isi diterapkan untuk Approved', async () => {
    const tcs = [tc(1)];
    const edited = [tc(1, { steps: ['Baru'] })];
    const store = makeStore(stateWith(linkedProject(), tcs));
    const out = ok(await sync(store, pageBody(edited, [null])));
    expect(out.contentApplied).toBe(1);
    expect(store.get().scenarioTestCases[0].steps).toEqual(['Baru']);
  });

  it('tanpa base, hasil halaman berbeda langsung diterapkan', async () => {
    const tcs = [tc(1)];
    const store = makeStore(stateWith(linkedProject({ draftResults: [draft('tc1', 'Pass')] }), tcs));
    const out = ok(await sync(store, pageBody(tcs, ['Fail'])));
    expect(out).toMatchObject({ applied: 1, conflicts: [] });
    expect(resultOf(store.get(), 'tc1')).toBe('Fail');
  });
});

describe('Property 2', () => {
  // Feature: phase13-creator-sync, Property 2: sinkronisasi pertama Pembuat tidak menimpa
  // Validates: Requirements 117
  it('sinkronisasi pertama Pembuat tidak menimpa hasil lokal yang berbeda dan mencatatnya sebagai bentrok', async () => {
    const value = fc.constantFrom<RunResult | null>('Pass', 'Fail', 'Blocked', null);
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.record({ local: value, page: value }), { minLength: 1, maxLength: 6 }),
        async (rows) => {
          const tcs = rows.map((_, i) => tc(i + 1));
          const locals = rows.map((r) => r.local);
          const store = makeStore(
            stateWith(
              creatorProject({ draftResults: tcs.flatMap((t, i) => (locals[i] === null ? [] : [draft(t.id, locals[i])])) }),
              tcs,
            ),
          );
          const out = ok(await sync(store, pageBody(tcs, rows.map((r) => r.page))));
          rows.forEach((r, i) => {
            const id = tcs[i].id;
            expect(resultOf(store.get(), id)).toBe(r.local);
            if (r.local !== r.page) expect(out.conflicts).toContain(id);
            else expect(out.conflicts).not.toContain(id);
          });
        },
      ),
      { numRuns: 100 },
    );
  });
});


// Task 115.3: penyelesaian bentrok dan pencatatan hasil terkirim, Pembuat dan tertaut harus berperilaku sama.
describe.each([
  ['creator', (extra: Partial<Project>) => creatorProject(extra)],
  ['linked', (extra: Partial<Project>) => linkedProject(extra)],
] as const)('bentrok dan hasil terkirim (%s)', (_role, make) => {
  const tcs = [tc(1)];
  const bentrok = () =>
    makeStore(stateWith(make({ draftResults: [draft('tc1', 'Pass')], scSync: { baseResults: { tc1: null } } }), tcs));
  const scSyncOf = (s: AppState) => s.projects[0].scSync;

  it('(a) pilih halaman: hasil menjadi nilai halaman, keluar dari bentrok, base diperbarui', async () => {
    const store = bentrok();
    const out = ok(await sync(store, pageBody(tcs, ['Fail'])));
    expect(out.conflicts).toEqual(['tc1']);
    expect(out.conflictRemote).toEqual({ tc1: 'Fail' });
    store.update((s) => resolveConflict(s, 'P1', 'tc1', 'remote', out.conflictRemote.tc1));
    expect(resultOf(store.get(), 'tc1')).toBe('Fail');
    expect(scSyncOf(store.get())?.conflictTcIds ?? []).toEqual([]);
    expect(scSyncOf(store.get())?.baseResults.tc1).toBe('Fail');
    expect(ok(await sync(store, pageBody(tcs, ['Fail']))).conflicts).toEqual([]);
  });

  it('(b) pilih lokal: hasil tetap, ditahan tanpa bentrok ulang, penahanan lepas saat halaman = lokal', async () => {
    const store = bentrok();
    const out = ok(await sync(store, pageBody(tcs, ['Fail'])));
    store.update((s) => resolveConflict(s, 'P1', 'tc1', 'local', out.conflictRemote.tc1));
    expect(resultOf(store.get(), 'tc1')).toBe('Pass');
    expect(scSyncOf(store.get())?.sendLocalTcIds).toEqual(['tc1']);
    expect(scSyncOf(store.get())?.conflictTcIds ?? []).toEqual([]);

    const again = ok(await sync(store, pageBody(tcs, ['Fail'])));
    expect(again.conflicts).toEqual([]);
    expect(scSyncOf(store.get())?.sendLocalTcIds).toEqual(['tc1']);
    expect(resultOf(store.get(), 'tc1')).toBe('Pass');

    // Halaman berubah menjadi sama dengan lokal: penahanan selesai.
    const same = ok(await sync(store, pageBody(tcs, ['Pass'])));
    expect(same.conflicts).toEqual([]);
    expect(scSyncOf(store.get())?.sendLocalTcIds ?? []).toEqual([]);
    expect(scSyncOf(store.get())?.baseResults.tc1).toBe('Pass');
  });

  it('(b) pilih lokal lalu halaman kembali ke Base: tetap tanpa bentrok, hasil lokal utuh', async () => {
    const store = bentrok();
    const out = ok(await sync(store, pageBody(tcs, ['Fail'])));
    store.update((s) => resolveConflict(s, 'P1', 'tc1', 'local', out.conflictRemote.tc1));
    const back = ok(await sync(store, pageBody(tcs, [null])));
    expect(back.conflicts).toEqual([]);
    expect(resultOf(store.get(), 'tc1')).toBe('Pass');
  });

  it('(c) setelah hasil dikirim, perubahan halaman berikutnya diterapkan tanpa bentrok palsu', async () => {
    const store = bentrok();
    const first = ok(await sync(store, pageBody(tcs, ['Fail'])));
    store.update((s) => resolveConflict(s, 'P1', 'tc1', 'local', first.conflictRemote.tc1));
    // Pengiriman berhasil: halaman kini berisi Pass. Fungsi yang sama dipanggil StoreProvider.sendTcEvidence.
    store.update((s) => recordSentToPage(s, 'P1', [{ tcId: 'tc1', value: 'Pass' }]));
    expect(scSyncOf(store.get())?.baseResults.tc1).toBe('Pass');
    expect(scSyncOf(store.get())?.sendLocalTcIds ?? []).toEqual([]);
    expect(ok(await sync(store, pageBody(tcs, ['Pass']))).conflicts).toEqual([]);

    const next = ok(await sync(store, pageBody(tcs, ['Fail'])));
    expect(next).toMatchObject({ applied: 1, conflicts: [] });
    expect(resultOf(store.get(), 'tc1')).toBe('Fail');
  });

  it('(c) kirim tanpa sinkronisasi di antaranya, lalu halaman berubah: bukan bentrok palsu', async () => {
    const store = bentrok();
    store.update((s) => recordSentToPage(s, 'P1', [{ tcId: 'tc1', value: 'Pass' }]));
    const out = ok(await sync(store, pageBody(tcs, ['Fail'])));
    expect(out).toMatchObject({ applied: 1, conflicts: [] });
    expect(resultOf(store.get(), 'tc1')).toBe('Fail');
  });

  it('pengiriman tidak mengubah hasil lokal; sentResults hanya untuk bukan tertaut', () => {
    const store = bentrok();
    store.update((s) => recordSentToPage(s, 'P1', [{ tcId: 'tc1', value: 'Pass' }]));
    expect(resultOf(store.get(), 'tc1')).toBe('Pass');
    expect(store.get().projects[0].sentResults?.tc1).toBe(_role === 'creator' ? 'Pass' : undefined);
  });
});
