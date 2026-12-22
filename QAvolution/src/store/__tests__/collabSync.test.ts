// Phase 11 Part 2 task 21.1 (Requirement 13.1, 13.3, 13.4): pencatatan collaborator (import dan bagikan), penyegaran
// cache dari halaman SC, dan putaran sinkronisasi yang ikut menyegarkan collaborator. Memakai klien Confluence palsu
// yang menyimpan properti halaman beserta versinya.
import { PRODUCT_APPS } from '../../constants/config';
import type { ClientResult, ConfluenceClient, ConfluenceError, PageVersion } from '../../services/confluence';
import type { PublishDeps } from '../../services/confluencePublish';
import { createEmptyState } from '../../services/workspaceStorage';
import type { Project, ProjectCollaborator, RunResult, ScenarioTestCase } from '../../types/scenario';
import type { AppState } from '../../types/workspace';
import { buildConfluenceStorageBody } from '../../utils/confluenceBody';
import type { ParsedScTc } from '../../utils/confluenceTcParse';
import { recordSelfAsCollaborator, refreshProjectCollaborators } from '../collabSync';
import { applyRemoteContent, applyRemoteResults, setProjectCollaborators, setProjectShareCode, setSyncMarkers } from '../scenario';
import type { CollaboratorCacheExtra } from '../scenario';
import { createProjectFromSharedPage } from '../scenarioSharedImport';
import { shareProjectLink } from '../scenarioShare';
import type { ShareDeps } from '../scenarioShare';
import { syncSharedProject } from '../sharedSyncEngine';

const PAT = 'pat-secret-value';
const BASE = 'https://confluence.bri.co.id';
const FOLDER = `${BASE}/pages/viewpage.action?pageId=100`;
const PAGE_ID = '555';
const PAGE_URL = `${BASE}/pages/viewpage.action?pageId=${PAGE_ID}`;
const PN = '11111111';
const OTHER_PN = '22222222';
const NOW = new Date('2025-03-04T05:06:07.000Z');
const PRODUCT = PRODUCT_APPS[0].id;

type Stored = { value: unknown; version: number };

function http(status: number): ClientResult<never> {
  const error: ConfluenceError = { kind: 'http', status, duplicateTitle: false };
  return { ok: false, error, message: `Confluence menolak permintaan (HTTP ${status})` };
}

const ver = (number: number, displayName: string | null, username: string | null, when: string): PageVersion => ({
  number,
  by: { displayName, username },
  when,
});

function makeFake(opts: { body?: string } = {}) {
  const props = new Map<string, Stored>();
  const writes: { key: string }[] = [];
  const state = {
    getErrorForKey: {} as Record<string, ClientResult<never>>,
    putErrorForKey: {} as Record<string, ClientResult<never>>,
    versions: { ok: true, value: [] } as ClientResult<PageVersion[]>,
    versionCalls: 0,
    propReads: 0,
  };
  const clone = <T,>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));
  const client: ConfluenceClient = {
    async resolveShortLink() {
      return { ok: false, error: { kind: 'bad_response' }, message: 'tidak dipakai' };
    },
    async testConnection() {
      return { ok: true, value: { displayName: 'Tester' } };
    },
    async getPage(_b, _a, id) {
      return { ok: true, value: { id, spaceKey: 'MOA', title: 'SC - Transfer', parentId: '100' } };
    },
    async getPageBody() {
      return { ok: true, value: opts.body ?? '' };
    },
    async findPageByTitle() {
      return { ok: true, value: null };
    },
    async createPage() {
      return { ok: true, value: { id: 'NEW', url: 'u' } };
    },
    async uploadAttachment() {
      return { ok: true, value: null };
    },
    async findAttachment() {
      return { ok: true, value: null };
    },
    async deleteAttachment() {
      return { ok: true, value: null };
    },
    async updatePageBody() {
      return { ok: true, value: null };
    },
    async getContentProperty(_b, _a, _pageId, key) {
      state.propReads++;
      if (state.getErrorForKey[key]) return state.getErrorForKey[key];
      const cur = props.get(key);
      return { ok: true, value: cur ? { value: clone(cur.value), version: cur.version } : null };
    },
    async putContentProperty(_b, _a, _pageId, key, value, expectedVersion) {
      if (state.putErrorForKey[key]) return state.putErrorForKey[key];
      writes.push({ key });
      const cur = props.get(key);
      if (expectedVersion === null) {
        if (cur) return http(409);
        props.set(key, { value: clone(value), version: 1 });
        return { ok: true, value: { version: 1 } };
      }
      if (!cur) return http(404);
      if (cur.version !== expectedVersion) return http(409);
      props.set(key, { value: clone(value), version: cur.version + 1 });
      return { ok: true, value: { version: cur.version + 1 } };
    },
    async deleteContentProperty() {
      return { ok: true, value: null };
    },
    async deletePage() {
      return { ok: true, value: null };
    },
    async getPageVersions() {
      state.versionCalls++;
      return state.versions;
    },
    async getPageCreator() {
      return { ok: true, value: null };
    },
  };
  const publishDeps: PublishDeps = {
    client,
    allowedHostSuffixes: ['.bri.co.id'],
    deviceLabels: ['Android', 'iOS', 'Huawei'],
    session: { tokenId: 'SESS' },
    loadToken: async () => ({ token: PAT }),
    fileExists: async () => true,
    save: () => undefined,
    now: () => NOW,
  };
  const seed = (key: string, value: unknown) => {
    const cur = props.get(key);
    props.set(key, { value: clone(value), version: (cur?.version ?? 0) + 1 });
  };
  const writesOf = (key: string) => writes.filter((w) => w.key === key).length;
  return { props, writes, state, publishDeps, seed, writesOf };
}

function project(over: Partial<Project> = {}): Project {
  return {
    id: 'P1',
    title: 'Transfer',
    productId: PRODUCT,
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: FOLDER,
    status: 'Approved',
    createdAt: NOW.toISOString(),
    scPage: { pageId: PAGE_ID, pageUrl: PAGE_URL },
    ...over,
  };
}

function holderOf(initial: AppState) {
  const holder = { state: initial };
  const sink = jest.fn((id: string, list: ProjectCollaborator[], at: string, extra?: CollaboratorCacheExtra) => {
    holder.state = setProjectCollaborators(holder.state, id, list, at, extra);
  });
  const cached = (id = 'P1') => holder.state.projects.find((p) => p.id === id);
  return { holder, sink, cached };
}

const stateWith = (...projects: Project[]): AppState => ({ ...createEmptyState(), projects });

const seedCollab = (f: ReturnType<typeof makeFake>, members: ProjectCollaborator[] | Array<Record<string, unknown>>) =>
  f.seed('qav.collab', { members });
const seedShare = (f: ReturnType<typeof makeFake>) =>
  f.seed('qav.share', { salt: 's', hash: 'h', creatorPn: PN, creatorName: 'Pembuat Satu', createdAt: 'T' });

const creatorMember = { pn: PN, name: 'Pembuat Satu', role: 'creator', joinedAt: '2025-01-01T00:00:00.000Z' };
const budiMember = { pn: OTHER_PN, name: 'Budi Santoso', role: 'collaborator', joinedAt: '2025-02-01T00:00:00.000Z' };

// ---------------------------------------------------------------------------
// Import: mencatat diri
// ---------------------------------------------------------------------------

describe('recordSelfAsCollaborator (setelah import)', () => {
  it('mencatat PN dan nama user di qav.collab dan menyimpan daftar sebagai cache project', async () => {
    const f = makeFake();
    seedShare(f);
    seedCollab(f, [creatorMember]);
    const h = holderOf(stateWith(project({ scShared: true })));
    const out = await recordSelfAsCollaborator('P1', { pn: OTHER_PN, name: 'Budi Santoso' }, {
      getState: () => h.holder.state,
      publishDeps: f.publishDeps,
      setCollaborators: h.sink,
    });
    expect(out).toEqual({ ok: true, changed: true, count: 2 });
    expect(f.props.get('qav.collab')?.value).toEqual({
      members: [creatorMember, { pn: OTHER_PN, name: 'Budi Santoso', role: 'collaborator', joinedAt: NOW.toISOString() }],
    });
    expect(h.cached()?.collaborators?.map((c) => [c.pn, c.role])).toEqual([[PN, 'creator'], [OTHER_PN, 'collaborator']]);
  });

  it('nama kosong memakai PN; nama yang sudah tercatat tidak ditimpa PN', async () => {
    const f = makeFake();
    const h = holderOf(stateWith(project({ scShared: true })));
    const deps = { getState: () => h.holder.state, publishDeps: f.publishDeps, setCollaborators: h.sink };
    await recordSelfAsCollaborator('P1', { pn: OTHER_PN, name: '  ' }, deps);
    expect((f.props.get('qav.collab')?.value as { members: Array<{ name: string }> }).members[0].name).toBe(OTHER_PN);
    await recordSelfAsCollaborator('P1', { pn: OTHER_PN, name: 'Budi Santoso' }, deps);
    expect((f.props.get('qav.collab')?.value as { members: Array<{ name: string }> }).members[0].name).toBe('Budi Santoso');
    await recordSelfAsCollaborator('P1', { pn: OTHER_PN, name: OTHER_PN }, deps);
    expect((f.props.get('qav.collab')?.value as { members: Array<{ name: string }> }).members[0].name).toBe('Budi Santoso');
  });

  it('dipanggil lagi tanpa perubahan: tidak menulis ulang ke halaman', async () => {
    const f = makeFake();
    const h = holderOf(stateWith(project({ scShared: true })));
    const deps = { getState: () => h.holder.state, publishDeps: f.publishDeps, setCollaborators: h.sink };
    await recordSelfAsCollaborator('P1', { pn: OTHER_PN, name: 'Budi' }, deps);
    const second = await recordSelfAsCollaborator('P1', { pn: OTHER_PN, name: 'Budi' }, deps);
    expect(second).toMatchObject({ ok: true, changed: false });
    expect(f.writesOf('qav.collab')).toBe(1);
  });

  it('gagal (PAT ditolak, jaringan, konflik berulang) menjadi hasil gagal tanpa melempar dan tanpa cache', async () => {
    const cases: Array<[string, (f: ReturnType<typeof makeFake>) => void, string]> = [
      ['pat', (f) => (f.state.getErrorForKey['qav.share'] = http(401)), 'pat'],
      ['forbidden', (f) => (f.state.putErrorForKey['qav.collab'] = http(403)), 'forbidden'],
      ['network', (f) => (f.state.getErrorForKey['qav.collab'] = { ok: false, error: { kind: 'network' }, message: 'x' }), 'network'],
      ['conflict', (f) => (f.state.putErrorForKey['qav.collab'] = http(409)), 'error'],
    ];
    for (const [, arrange, reason] of cases) {
      const f = makeFake();
      arrange(f);
      const h = holderOf(stateWith(project({ scShared: true })));
      const out = await recordSelfAsCollaborator('P1', { pn: OTHER_PN, name: 'Budi' }, {
        getState: () => h.holder.state,
        publishDeps: f.publishDeps,
        setCollaborators: h.sink,
      });
      expect(out).toMatchObject({ ok: false, reason });
      expect(h.sink).not.toHaveBeenCalled();
    }
  });

  it('dependensi yang melempar tidak melempar keluar; PN kosong atau project tanpa halaman dilewati tanpa jaringan', async () => {
    const f = makeFake();
    const h = holderOf(stateWith(project({ scShared: true })));
    const base = { getState: () => h.holder.state, publishDeps: f.publishDeps, setCollaborators: h.sink };
    const throwing = await recordSelfAsCollaborator('P1', { pn: OTHER_PN }, {
      ...base,
      register: async () => {
        throw new Error('boom');
      },
    });
    expect(throwing).toMatchObject({ ok: false, reason: 'error' });
    expect(await recordSelfAsCollaborator('P1', { pn: ' ' }, base)).toMatchObject({ ok: false, reason: 'skipped' });
    expect(await recordSelfAsCollaborator('NOPE', { pn: OTHER_PN }, base)).toMatchObject({ ok: false, reason: 'skipped' });
    const noPage = holderOf(stateWith({ ...project(), scPage: undefined }));
    expect(
      await recordSelfAsCollaborator('P1', { pn: OTHER_PN }, { ...base, getState: () => noPage.holder.state }),
    ).toMatchObject({ ok: false, reason: 'skipped' });
    expect(f.state.propReads).toBe(0);
  });

  it('alur import: project dibuat lebih dulu, pencatatan gagal tidak mengubah project yang sudah terbuat', async () => {
    const tcs: ParsedScTc[] = [
      {
        position: 1,
        testCaseNo: 1,
        jiraKey: null,
        functionName: 'F',
        name: 'N',
        testData: '',
        steps: ['a'],
        expectedResult: 'e',
        result: null,
        complete: true,
      },
    ];
    const imported = createProjectFromSharedPage(
      createEmptyState(),
      { productId: PRODUCT, title: 'Transfer', page: { pageId: PAGE_ID, pageUrl: PAGE_URL, parentId: '100', baseUrl: BASE }, tcs },
      NOW,
      { counter: 0, now: NOW.getTime() },
    );
    if (!imported.result.ok) throw new Error('import gagal');
    const projectId = imported.result.projectId;
    const f = makeFake();
    f.state.putErrorForKey['qav.collab'] = http(500);
    const h = holderOf(imported.state);
    const out = await recordSelfAsCollaborator(projectId, { pn: OTHER_PN, name: 'Budi' }, {
      getState: () => h.holder.state,
      publishDeps: f.publishDeps,
      setCollaborators: h.sink,
    });
    expect(out.ok).toBe(false);
    expect(h.holder.state).toBe(imported.state);
    expect(h.holder.state.projects[0].scShared).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Bagikan: Pembuat tercatat
// ---------------------------------------------------------------------------

describe('shareProjectLink: Pembuat tercatat sebagai collaborator', () => {
  function shareHarness(initial: AppState) {
    const f = makeFake();
    const h = holderOf(initial);
    const deps: ShareDeps = {
      getState: () => h.holder.state,
      setShareCode: (id, code) => {
        h.holder.state = setProjectShareCode(h.holder.state, id, code);
      },
      publishDeps: f.publishDeps,
      setCollaborators: h.sink,
    };
    return { f, h, deps };
  }

  it('pertama kali membagikan: Pembuat tercatat dengan peran creator dan masuk cache', async () => {
    const s = shareHarness(stateWith(project()));
    const out = await shareProjectLink('ensure', 'P1', PN, 'Pembuat Satu', s.deps);
    expect(out.ok).toBe(true);
    expect(s.f.props.get('qav.collab')?.value).toEqual({
      members: [{ pn: PN, name: 'Pembuat Satu', role: 'creator', joinedAt: NOW.toISOString() }],
    });
    expect(s.h.cached()?.collaborators?.map((c) => [c.pn, c.name, c.role])).toEqual([[PN, 'Pembuat Satu', 'creator']]);
  });

  it('membagikan lagi: PN sudah di cache sehingga tidak ada pembacaan atau penulisan collaborator tambahan', async () => {
    const s = shareHarness(stateWith(project()));
    await shareProjectLink('ensure', 'P1', PN, 'Pembuat Satu', s.deps);
    const readsBefore = s.f.state.propReads;
    const writesBefore = s.f.writesOf('qav.collab');
    await shareProjectLink('ensure', 'P1', PN, 'Pembuat Satu', s.deps);
    expect(s.f.writesOf('qav.collab')).toBe(writesBefore);
    // Hanya ensureShareMeta yang membaca (satu properti).
    expect(s.f.state.propReads - readsBefore).toBe(1);
  });

  it('pencatatan gagal tidak menggagalkan bagikan: link tetap jadi dan kode tersimpan', async () => {
    const s = shareHarness(stateWith(project()));
    s.f.state.putErrorForKey['qav.collab'] = http(403);
    const out = await shareProjectLink('ensure', 'P1', PN, 'Pembuat Satu', s.deps);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.link).toBe(`${PAGE_URL}#QAV${out.code}.${PN}`);
    expect(s.h.cached()?.shareCode).toBe(out.code);
    expect(s.h.cached()?.collaborators).toBeUndefined();
  });

  it('pembacaan collaborator melempar: bagikan tetap berhasil', async () => {
    const s = shareHarness(stateWith(project()));
    s.f.state.getErrorForKey['qav.collab'] = { ok: false, error: { kind: 'network' }, message: 'x' };
    expect((await shareProjectLink('ensure', 'P1', PN, 'Pembuat Satu', s.deps)).ok).toBe(true);
  });

  it('"Buat kode baru" tidak menyentuh daftar collaborator', async () => {
    const s = shareHarness(stateWith(project()));
    const out = await shareProjectLink('rotate', 'P1', PN, 'Pembuat Satu', s.deps);
    expect(out.ok).toBe(true);
    expect(s.f.props.has('qav.collab')).toBe(false);
  });

  it('nama asli yang sudah tercatat tidak ditimpa PN saat membagikan tanpa nama', async () => {
    const s = shareHarness(stateWith(project()));
    await shareProjectLink('ensure', 'P1', PN, 'Pembuat Satu', s.deps);
    // Pemasangan ulang: cache hilang, kode lokal ada; nama tidak diketahui sehingga memakai PN.
    s.h.holder.state = {
      ...s.h.holder.state,
      projects: s.h.holder.state.projects.map((p) => {
        const { collaborators: _c, scCollabSyncedAt: _s, ...rest } = p;
        void _c;
        void _s;
        return rest as Project;
      }),
    };
    await shareProjectLink('ensure', 'P1', PN, undefined, s.deps);
    expect((s.f.props.get('qav.collab')?.value as { members: Array<{ name: string }> }).members[0].name).toBe('Pembuat Satu');
  });
});

// ---------------------------------------------------------------------------
// Penyegaran cache
// ---------------------------------------------------------------------------

describe('refreshProjectCollaborators', () => {
  const versions: PageVersion[] = [
    ver(4, 'Budi Santoso', 'budi', '2025-03-03T10:00:00.000Z'),
    ver(3, 'Orang Asing', 'asing', '2025-03-02T10:00:00.000Z'),
    ver(2, 'Budi Santoso', 'budi', '2025-03-01T10:00:00.000Z'),
    ver(1, 'Pembuat Satu', PN, '2025-02-01T10:00:00.000Z'),
  ];

  function arrange(over: Partial<Project> = {}) {
    const f = makeFake();
    seedShare(f);
    seedCollab(f, [creatorMember, budiMember]);
    f.state.versions = { ok: true, value: versions };
    const h = holderOf(stateWith(project({ shareCode: '123456', ...over })));
    const deps = { getState: () => h.holder.state, publishDeps: f.publishDeps, setCollaborators: h.sink };
    return { f, h, deps };
  }

  it('menghitung terakhir mengubah dan jumlah perubahan per orang, "Lainnya", dan pengubah terakhir halaman', async () => {
    const { h, deps } = arrange();
    const out = await refreshProjectCollaborators('P1', deps);
    expect(out).toEqual({ ok: true, count: 2, changed: true, historyReadable: true });
    const stored = h.cached();
    expect(stored?.collaborators).toEqual([
      { ...creatorMember, role: 'creator', editCount: 1, lastEditAt: '2025-02-01T10:00:00.000Z' },
      { ...budiMember, role: 'collaborator', editCount: 2, lastEditAt: '2025-03-03T10:00:00.000Z' },
    ]);
    expect(stored?.scOtherEdits).toEqual({ editCount: 1, lastEditAt: '2025-03-02T10:00:00.000Z' });
    expect(stored?.scLastEditor).toEqual({ name: 'Budi Santoso', at: '2025-03-03T10:00:00.000Z' });
  });

  it('putaran kedua dengan hasil sama tidak menyimpan lagi', async () => {
    const { h, deps } = arrange();
    await refreshProjectCollaborators('P1', deps);
    const settled = h.holder.state;
    const again = await refreshProjectCollaborators('P1', deps);
    expect(again).toEqual({ ok: true, count: 2, changed: false, historyReadable: true });
    expect(h.sink).toHaveBeenCalledTimes(1);
    expect(h.holder.state).toBe(settled);
  });

  it('menyimpan lagi hanya bila ada yang berubah (versi baru atau collaborator baru)', async () => {
    const { f, h, deps } = arrange();
    await refreshProjectCollaborators('P1', deps);
    f.state.versions = { ok: true, value: [ver(5, 'Pembuat Satu', PN, '2025-03-05T10:00:00.000Z'), ...versions] };
    const out = await refreshProjectCollaborators('P1', deps);
    expect(out).toMatchObject({ ok: true, changed: true });
    expect(h.cached()?.collaborators?.[0]).toMatchObject({ editCount: 2, lastEditAt: '2025-03-05T10:00:00.000Z' });
    expect(h.sink).toHaveBeenCalledTimes(2);
  });

  it('riwayat tidak terbaca: daftar tetap tersimpan tanpa info pengubah, dan putaran tidak gagal', async () => {
    const { f, h, deps } = arrange();
    f.state.versions = http(500);
    const out = await refreshProjectCollaborators('P1', deps);
    expect(out).toEqual({ ok: true, count: 2, changed: true, historyReadable: false });
    expect(h.cached()?.collaborators?.every((c) => c.editCount === undefined && c.lastEditAt === undefined)).toBe(true);
    expect(h.cached()?.scOtherEdits).toBeUndefined();
  });

  it('riwayat tidak terbaca setelah pernah terbaca: data pengubah sebelumnya dipertahankan', async () => {
    const { f, h, deps } = arrange();
    await refreshProjectCollaborators('P1', deps);
    const before = h.cached()?.collaborators;
    f.state.versions = http(500);
    const out = await refreshProjectCollaborators('P1', deps);
    expect(out).toEqual({ ok: true, count: 2, changed: false, historyReadable: false });
    expect(h.cached()?.collaborators).toEqual(before);
  });

  it('cadangan satu entri (Confluence lama): pengubah terakhir halaman disimpan, jumlah per orang tidak dikarang', async () => {
    const { f, h, deps } = arrange();
    f.state.versions = { ok: true, value: [ver(9, 'Budi Santoso', 'budi', '2025-03-09T10:00:00.000Z')] };
    const out = await refreshProjectCollaborators('P1', deps);
    expect(out).toMatchObject({ ok: true, historyReadable: false });
    expect(h.cached()?.scLastEditor).toEqual({ name: 'Budi Santoso', at: '2025-03-09T10:00:00.000Z' });
    expect(h.cached()?.collaborators?.every((c) => c.editCount === undefined)).toBe(true);
  });

  it('daftar versi kosong dianggap tidak terbaca', async () => {
    const { f, deps } = arrange();
    f.state.versions = { ok: true, value: [] };
    expect(await refreshProjectCollaborators('P1', deps)).toMatchObject({ ok: true, historyReadable: false });
  });

  it('pembuat dari qav.share ikut ditampilkan walau belum tercatat di qav.collab', async () => {
    const { f, h, deps } = arrange();
    seedCollab(f, [budiMember]);
    await refreshProjectCollaborators('P1', deps);
    expect(h.cached()?.collaborators?.map((c) => [c.pn, c.role])).toEqual([[PN, 'creator'], [OTHER_PN, 'collaborator']]);
  });

  it('gagal membaca properti: hasil gagal tanpa melempar dan cache tidak berubah', async () => {
    const { f, h, deps } = arrange();
    f.state.getErrorForKey['qav.collab'] = http(403);
    const out = await refreshProjectCollaborators('P1', deps);
    expect(out).toMatchObject({ ok: false, reason: 'forbidden' });
    expect(h.sink).not.toHaveBeenCalled();
  });

  it('project tanpa halaman SC atau tidak ada: skipped tanpa jaringan', async () => {
    const f = makeFake();
    const h = holderOf(stateWith({ ...project(), scPage: undefined }));
    const deps = { getState: () => h.holder.state, publishDeps: f.publishDeps, setCollaborators: h.sink };
    expect(await refreshProjectCollaborators('P1', deps)).toMatchObject({ ok: false, reason: 'skipped' });
    expect(await refreshProjectCollaborators('NOPE', deps)).toMatchObject({ ok: false, reason: 'skipped' });
    expect(f.state.propReads).toBe(0);
  });

  it('diri sendiri yang belum tercatat (pencatatan import gagal) dicatat saat penyegaran, hanya untuk project yang dibagikan atau tertaut', async () => {
    const f = makeFake();
    seedShare(f);
    seedCollab(f, [creatorMember]);
    f.state.versions = http(500);
    const h = holderOf(stateWith(project({ scShared: true })));
    const out = await refreshProjectCollaborators('P1', {
      getState: () => h.holder.state,
      publishDeps: f.publishDeps,
      setCollaborators: h.sink,
      self: { pn: OTHER_PN, resolveName: async () => 'Budi Santoso' },
    });
    expect(out).toMatchObject({ ok: true, count: 2 });
    expect(f.props.get('qav.collab')?.value).toEqual({
      members: [creatorMember, { pn: OTHER_PN, name: 'Budi Santoso', role: 'collaborator', joinedAt: NOW.toISOString() }],
    });

    // Project milik Pembuat yang belum pernah dibagikan: tidak mencatat apa pun.
    const f2 = makeFake();
    const h2 = holderOf(stateWith(project()));
    await refreshProjectCollaborators('P1', {
      getState: () => h2.holder.state,
      publishDeps: f2.publishDeps,
      setCollaborators: h2.sink,
      self: { pn: PN },
    });
    expect(f2.writesOf('qav.collab')).toBe(0);
  });

  it('nama tidak tersedia atau melempar: memakai PN', async () => {
    const f = makeFake();
    const h = holderOf(stateWith(project({ scShared: true })));
    await refreshProjectCollaborators('P1', {
      getState: () => h.holder.state,
      publishDeps: f.publishDeps,
      setCollaborators: h.sink,
      self: {
        pn: OTHER_PN,
        resolveName: async () => {
          throw new Error('x');
        },
      },
    });
    expect((f.props.get('qav.collab')?.value as { members: Array<{ name: string }> }).members[0].name).toBe(OTHER_PN);
  });
});

// ---------------------------------------------------------------------------
// Putaran sinkronisasi
// ---------------------------------------------------------------------------

describe('syncSharedProject: collaborator ikut disegarkan', () => {
  const tc1: ScenarioTestCase = {
    id: 'tc1',
    projectId: 'P1',
    functionName: 'Login',
    name: 'Skenario 1',
    testData: '',
    steps: ['Langkah'],
    expectedResult: 'Berhasil',
    order: 1,
  };

  function pageBody(result: RunResult | null): string {
    return buildConfluenceStorageBody({
      run: { results: [{ scenarioTestCaseId: tc1.id, result, evidence: [] }] },
      testCases: [tc1],
      deviceLabels: ['Android', 'iOS', 'Huawei'],
      jiraTestKeys: {},
    });
  }

  function arrange(withSink = true) {
    const f = makeFake({ body: pageBody(null) });
    seedShare(f);
    seedCollab(f, [creatorMember, budiMember]);
    f.state.versions = {
      ok: true,
      value: [ver(2, 'Budi Santoso', 'budi', '2025-03-03T10:00:00.000Z'), ver(1, 'Pembuat Satu', PN, '2025-02-01T10:00:00.000Z')],
    };
    const initial: AppState = {
      ...stateWith(project({ scShared: true, scSync: { baseResults: {} } })),
      scenarioTestCases: [tc1],
    };
    const h = holderOf(initial);
    const deps = {
      getState: () => h.holder.state,
      applyRemoteResults: (id: string, items: Parameters<typeof applyRemoteResults>[2], at: string) => {
        h.holder.state = applyRemoteResults(h.holder.state, id, items, at);
      },
      applyRemoteContent: (id: string, patches: Parameters<typeof applyRemoteContent>[2]) => {
        h.holder.state = applyRemoteContent(h.holder.state, id, patches);
      },
      setSyncMarkers: (id: string, markers: Parameters<typeof setSyncMarkers>[2]) => {
        h.holder.state = setSyncMarkers(h.holder.state, id, markers);
      },
      publishDeps: f.publishDeps,
      ...(withSink && { setCollaborators: h.sink }),
    };
    return { f, h, deps };
  }

  it('menyimpan collaborator dan pengubah, dan menyertakan hasilnya di SyncOutcome', async () => {
    const { h, deps } = arrange();
    const out = await syncSharedProject('P1', deps);
    if (!out.ok) throw new Error(`gagal: ${out.message}`);
    expect(out.collab).toEqual({ ok: true, count: 2, changed: true, historyReadable: true });
    expect(h.cached()?.collaborators?.map((c) => [c.pn, c.editCount])).toEqual([[PN, 1], [OTHER_PN, 1]]);
  });

  it('hanya menyimpan collaborator bila berubah: putaran berikutnya tidak memanggil penyimpan', async () => {
    const { h, deps } = arrange();
    await syncSharedProject('P1', deps);
    expect(h.sink).toHaveBeenCalledTimes(1);
    const settled = h.holder.state;
    const second = await syncSharedProject('P1', deps);
    if (!second.ok) throw new Error('gagal');
    expect(second.collab).toMatchObject({ ok: true, changed: false });
    expect(h.sink).toHaveBeenCalledTimes(1);
    expect(h.holder.state).toBe(settled);
  });

  it('membaca riwayat versi sekali per putaran', async () => {
    const { f, deps } = arrange();
    await syncSharedProject('P1', deps);
    expect(f.state.versionCalls).toBe(1);
  });

  it('kegagalan membaca collaborator tidak membuat putaran gagal dan tidak mengubah hasil lain', async () => {
    const { f, h, deps } = arrange();
    f.state.getErrorForKey['qav.collab'] = http(500);
    const out = await syncSharedProject('P1', deps);
    if (!out.ok) throw new Error(`putaran gagal: ${out.message}`);
    expect(out.collab).toMatchObject({ ok: false });
    expect(out.changed).toBe(false);
    expect(h.cached()?.scSync?.lastSyncedAt).toBeDefined();
    expect(h.sink).not.toHaveBeenCalled();
  });

  it('riwayat versi gagal: putaran dan daftar collaborator tetap berhasil', async () => {
    const { f, h, deps } = arrange();
    f.state.versions = http(403);
    const out = await syncSharedProject('P1', deps);
    if (!out.ok) throw new Error('gagal');
    expect(out.collab).toEqual({ ok: true, count: 2, changed: true, historyReadable: false });
    expect(h.cached()?.collaborators).toHaveLength(2);
  });

  it('tanpa penyimpan collaborator (pemanggil lama): bagian collaborator dilewati tanpa jaringan tambahan', async () => {
    const { f, deps } = arrange(false);
    const out = await syncSharedProject('P1', deps);
    if (!out.ok) throw new Error('gagal');
    expect(out.collab).toBeUndefined();
    expect('collab' in out).toBe(false);
    expect(f.state.versionCalls).toBe(0);
  });
});
