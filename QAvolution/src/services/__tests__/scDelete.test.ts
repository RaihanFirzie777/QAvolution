// Phase 11 Part 2 task 23.1 (Requirement 15.2, 15.4, 15.5, 15.8): permintaan hapus (`qav.delete`) dan eksekusi
// penghapusan berurutan, dengan klien Confluence dan Jira palsu.
import type { ClientResult, ConfluenceClient, ConfluenceError } from '../confluence';
import type { PublishDeps } from '../confluencePublish';
import {
  cancelDeleteRequest,
  executeProjectDeletion,
  planProjectDeletion,
  readDeleteRequest,
  requestProjectDelete,
  submitDecision,
} from '../scDelete';
import type { DeletionDeps, DeletionProject } from '../scDelete';
import { DELETE_REQUEST_TTL_MS, requestStatus } from '../../utils/deleteApproval';

const PAT = 'pat-secret-value';
const FOLDER = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=100';
const PAGE = '555';
const INPUT = { pageId: PAGE, folderUrl: FOLDER };
const T0 = new Date('2025-03-04T05:06:07.000Z');
const at = (offsetMs: number) => new Date(T0.getTime() + offsetMs);
const A = { pn: '10000001', name: 'Ani' };
const B = { pn: '10000002', name: 'Budi' };
const C = { pn: '10000003', name: 'Cici' };

type Stored = { value: unknown; version: number };

function http<T = never>(status: number): ClientResult<T> {
  const error: ConfluenceError = { kind: 'http', status, duplicateTitle: false };
  return { ok: false, error, message: `HTTP ${status}` };
}

function makeFake() {
  const props = new Map<string, Stored>();
  const calls: string[] = [];
  const state = {
    conflicts: 0,
    putError: null as null | ClientResult<never>,
    deletePageResult: null as null | ClientResult<null>,
    deletePageThrows: false,
    deletePropResult: null as null | ClientResult<null>,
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
      return { ok: true, value: { id, spaceKey: 'MOA' } };
    },
    async getPageBody() {
      return { ok: true, value: '' };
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
    async getContentProperty(_b, _a, _p, key) {
      const cur = props.get(key);
      return { ok: true, value: cur ? { value: clone(cur.value), version: cur.version } : null };
    },
    async putContentProperty(_b, _a, _p, key, value, expectedVersion) {
      if (state.putError) return state.putError;
      calls.push(`put:${key}`);
      if (state.conflicts > 0) {
        state.conflicts--;
        return http(409);
      }
      const cur = props.get(key);
      if (expectedVersion === null) {
        if (cur) return http(409);
        props.set(key, { value: clone(value), version: 1 });
        return { ok: true, value: { version: 1 } };
      }
      if (!cur || cur.version !== expectedVersion) return http(409);
      props.set(key, { value: clone(value), version: cur.version + 1 });
      return { ok: true, value: { version: cur.version + 1 } };
    },
    async deleteContentProperty(_b, _a, _p, key) {
      if (state.deletePropResult) return state.deletePropResult;
      calls.push(`delprop:${key}`);
      props.delete(key);
      return { ok: true, value: null };
    },
    async deletePage(_b, _a, pageId) {
      calls.push(`page:${pageId}`);
      if (state.deletePageThrows) throw new Error('boom');
      return state.deletePageResult ?? { ok: true, value: null };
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
    loadToken: async () => ({ token: PAT }),
    fileExists: async () => true,
    save: () => undefined,
    now: () => T0,
  };
  const seed = (key: string, value: unknown) => {
    const cur = props.get(key);
    props.set(key, { value: clone(value), version: (cur?.version ?? 0) + 1 });
  };
  return { props, calls, state, deps, seed };
}

const req = (over: Partial<Parameters<typeof requestProjectDelete>[1]> = {}) => ({
  requester: A,
  members: [A, B, C],
  projectTitle: 'Proyek X',
  now: T0,
  id: 'req-1',
  ...over,
});

describe('requestProjectDelete', () => {
  it('menulis permintaan baru ke qav.delete: pengaju approved, lain pending, 7 hari', async () => {
    const f = makeFake();
    const r = await requestProjectDelete(INPUT, req(), f.deps);
    expect(r).toMatchObject({ ok: true, existing: false });
    if (!r.ok) throw new Error('tidak terduga');
    expect(r.request.expiresAt).toBe(at(DELETE_REQUEST_TTL_MS).toISOString());
    expect(f.props.get('qav.delete')?.version).toBe(1);
    const read = await readDeleteRequest(INPUT, f.deps);
    expect(read).toEqual({ ok: true, request: r.request });
    expect(r.request.approvals[A.pn].decision).toBe('approved');
    expect(r.request.approvals[B.pn].decision).toBe('pending');
  });

  it('permintaan aktif tidak ditimpa: dikembalikan dengan existing true tanpa menulis', async () => {
    const f = makeFake();
    await requestProjectDelete(INPUT, req(), f.deps);
    f.calls.length = 0;
    const second = await requestProjectDelete(INPUT, req({ requester: B, id: 'req-2', now: at(1000) }), f.deps);
    expect(second).toMatchObject({ ok: true, existing: true });
    if (!second.ok) throw new Error('tidak terduga');
    expect(second.request.id).toBe('req-1');
    expect(f.calls).toEqual([]);
  });

  it('permintaan yang semua setuju dan belum dijalankan juga tidak ditimpa', async () => {
    const f = makeFake();
    await requestProjectDelete(INPUT, req({ members: [A, B] }), f.deps);
    await submitDecision(INPUT, { pn: B.pn, decision: 'approved', now: at(1000) }, f.deps);
    const again = await requestProjectDelete(INPUT, req({ requester: B, id: 'req-2', now: at(2000) }), f.deps);
    expect(again).toMatchObject({ ok: true, existing: true });
  });

  it('permintaan kedaluwarsa, ditolak, atau properti rusak digantikan', async () => {
    const f = makeFake();
    await requestProjectDelete(INPUT, req(), f.deps);
    const expired = await requestProjectDelete(INPUT, req({ id: 'req-2', now: at(DELETE_REQUEST_TTL_MS + 1) }), f.deps);
    expect(expired).toMatchObject({ ok: true, existing: false });
    if (!expired.ok) throw new Error('tidak terduga');
    expect(expired.request.id).toBe('req-2');

    await submitDecision(INPUT, { pn: B.pn, decision: 'rejected', now: at(DELETE_REQUEST_TTL_MS + 2) }, f.deps);
    const afterReject = await requestProjectDelete(INPUT, req({ id: 'req-3', now: at(DELETE_REQUEST_TTL_MS + 3) }), f.deps);
    expect(afterReject).toMatchObject({ ok: true, existing: false });

    f.seed('qav.delete', { id: 5, bogus: true });
    const broken = await requestProjectDelete(INPUT, req({ id: 'req-4', now: at(DELETE_REQUEST_TTL_MS + 4) }), f.deps);
    expect(broken).toMatchObject({ ok: true, existing: false });
  });

  it('konflik versi: dibaca ulang dan ditulis lagi; permintaan pihak lain yang masuk lebih dulu tidak ditimpa', async () => {
    const f = makeFake();
    f.state.conflicts = 1;
    const r = await requestProjectDelete(INPUT, req(), f.deps);
    expect(r).toMatchObject({ ok: true, existing: false });
    expect(f.calls.filter((c) => c === 'put:qav.delete')).toHaveLength(2);

    const g = makeFake();
    g.state.conflicts = 1;
    const original = g.deps.client.putContentProperty.bind(g.deps.client);
    g.deps.client.putContentProperty = async (...args) => {
      const res = await original(...args);
      if (!res.ok) {
        // Pihak lain menulis permintaan mereka sebelum percobaan ulang kita.
        g.seed('qav.delete', {
          id: 'other',
          projectTitle: 'P',
          requesterPn: B.pn,
          requesterName: 'Budi',
          createdAt: T0.toISOString(),
          expiresAt: at(DELETE_REQUEST_TTL_MS).toISOString(),
          approvals: { [B.pn]: { name: 'Budi', decision: 'approved' }, [A.pn]: { name: 'Ani', decision: 'pending' } },
        });
      }
      return res;
    };
    const lost = await requestProjectDelete(INPUT, req(), g.deps);
    expect(lost).toMatchObject({ ok: true, existing: true });
    if (!lost.ok) throw new Error('tidak terduga');
    expect(lost.request.id).toBe('other');
  });

  it('konflik terus-menerus: galat jelas setelah 3 percobaan', async () => {
    const f = makeFake();
    f.state.conflicts = 10;
    const r = await requestProjectDelete(INPUT, req(), f.deps);
    expect(r.ok).toBe(false);
    expect(f.calls.filter((c) => c === 'put:qav.delete')).toHaveLength(3);
  });

  it('galat tulis diteruskan sebagai kegagalan terstruktur', async () => {
    const f = makeFake();
    f.state.putError = http(403);
    expect(await requestProjectDelete(INPUT, req(), f.deps)).toMatchObject({ ok: false, reason: 'forbidden' });
  });
});

describe('submitDecision dan cancelDeleteRequest', () => {
  it('menyetujui dan menolak; hasil memuat permintaan terbaru', async () => {
    const f = makeFake();
    await requestProjectDelete(INPUT, req(), f.deps);
    const ok = await submitDecision(INPUT, { pn: B.pn, decision: 'approved', now: at(1000) }, f.deps);
    expect(ok).toMatchObject({ ok: true, changed: true });
    if (!ok.ok || !ok.request) throw new Error('tidak terduga');
    expect(ok.request.approvals[B.pn].decision).toBe('approved');
    expect(requestStatus(ok.request, at(1000))).toBe('pending');

    const rej = await submitDecision(INPUT, { pn: C.pn, decision: 'rejected', now: at(2000) }, f.deps);
    if (!rej.ok || !rej.request) throw new Error('tidak terduga');
    expect(requestStatus(rej.request, at(2000))).toBe('rejected');
    const stored = await readDeleteRequest(INPUT, f.deps);
    expect(stored).toEqual({ ok: true, request: rej.request });
  });

  it('keputusan tanpa perubahan atau tanpa permintaan tidak menulis', async () => {
    const f = makeFake();
    expect(await submitDecision(INPUT, { pn: B.pn, decision: 'approved', now: T0 }, f.deps)).toEqual({
      ok: true,
      request: null,
      changed: false,
    });
    await requestProjectDelete(INPUT, req(), f.deps);
    f.calls.length = 0;
    expect(await submitDecision(INPUT, { pn: '99999999', decision: 'approved', now: T0 }, f.deps)).toMatchObject({ ok: true, changed: false });
    expect(await submitDecision(INPUT, { pn: A.pn, decision: 'approved', now: T0 }, f.deps)).toMatchObject({ ok: true, changed: false });
    expect(await submitDecision(INPUT, { pn: B.pn, decision: 'approved', now: at(DELETE_REQUEST_TTL_MS + 1) }, f.deps)).toMatchObject({
      ok: true,
      changed: false,
    });
    expect(f.calls).toEqual([]);
  });

  it('konflik versi pada keputusan: keputusan lain yang masuk lebih dulu tetap ada', async () => {
    const f = makeFake();
    await requestProjectDelete(INPUT, req(), f.deps);
    f.state.conflicts = 1;
    const original = f.deps.client.putContentProperty.bind(f.deps.client);
    f.deps.client.putContentProperty = async (...args) => {
      const res = await original(...args);
      if (!res.ok) {
        const cur = f.props.get('qav.delete');
        const value = JSON.parse(JSON.stringify(cur?.value)) as { approvals: Record<string, { decision: string }> };
        value.approvals[C.pn].decision = 'approved';
        f.seed('qav.delete', value);
      }
      return res;
    };
    const r = await submitDecision(INPUT, { pn: B.pn, decision: 'approved', now: at(1000) }, f.deps);
    if (!r.ok || !r.request) throw new Error('tidak terduga');
    expect(r.request.approvals[B.pn].decision).toBe('approved');
    expect(r.request.approvals[C.pn].decision).toBe('approved');
    expect(requestStatus(r.request, at(1000))).toBe('approved');
  });

  it('cancelDeleteRequest menghapus qav.delete dan aman diulang', async () => {
    const f = makeFake();
    await requestProjectDelete(INPUT, req(), f.deps);
    expect(await cancelDeleteRequest(INPUT, f.deps)).toEqual({ ok: true });
    expect(f.props.has('qav.delete')).toBe(false);
    expect(await readDeleteRequest(INPUT, f.deps)).toEqual({ ok: true, request: null });
    expect(await cancelDeleteRequest(INPUT, f.deps)).toEqual({ ok: true });
    f.state.deletePropResult = http(403);
    expect(await cancelDeleteRequest(INPUT, f.deps)).toMatchObject({ ok: false, reason: 'forbidden' });
  });
});

// ---------- Eksekusi ----------

type JiraBehavior = Record<string, ClientResult<null> | 'throw'>;

function makeExec(over: { project?: Partial<DeletionProject>; behavior?: JiraBehavior; fake?: ReturnType<typeof makeFake> } = {}) {
  const fake = over.fake ?? makeFake();
  const behavior: JiraBehavior = over.behavior ?? {};
  const deps: DeletionDeps = {
    jira: {
      async deleteIssue(key) {
        fake.calls.push(`jira:${key}`);
        const b = behavior[key];
        if (b === 'throw') throw new Error('boom');
        return b ?? { ok: true, value: null };
      },
    },
    publish: fake.deps,
  };
  const project: DeletionProject = {
    confluenceFolderUrl: FOLDER,
    scPage: { pageId: PAGE },
    jiraTestKeys: { tc1: 'SQA-1', tc2: 'SQA-2', tc3: 'SQA-3' },
    jiraTestSetKey: 'SQA-100',
    ...over.project,
  };
  return { fake, deps, project, behavior };
}

describe('executeProjectDeletion', () => {
  it('urutan: semua Test, lalu Test Set, lalu halaman', async () => {
    const x = makeExec();
    const r = await executeProjectDeletion({ project: x.project }, x.deps);
    expect(r).toMatchObject({ ok: true, dryRun: false });
    expect(x.fake.calls).toEqual(['jira:SQA-1', 'jira:SQA-2', 'jira:SQA-3', 'jira:SQA-100', 'page:555']);
    if (!r.ok) throw new Error('tidak terduga');
    expect(r.report).toEqual({
      tests: [
        { key: 'SQA-1', status: 'deleted' },
        { key: 'SQA-2', status: 'deleted' },
        { key: 'SQA-3', status: 'deleted' },
      ],
      testSet: 'deleted',
      page: 'deleted',
      skippedTcWithoutKey: 0,
      testsNotAttempted: 0,
    });
  });

  it('melaporkan kemajuan per tahap', async () => {
    const x = makeExec();
    const events: unknown[] = [];
    await executeProjectDeletion({ project: x.project }, { ...x.deps, onProgress: (p) => events.push(p) });
    expect(events).toEqual([
      { stage: 'tests', done: 1, total: 3, key: 'SQA-1' },
      { stage: 'tests', done: 2, total: 3, key: 'SQA-2' },
      { stage: 'tests', done: 3, total: 3, key: 'SQA-3' },
      { stage: 'testSet', done: 1, total: 1, key: 'SQA-100' },
      { stage: 'page', done: 1, total: 1 },
    ]);
    // Pelapor yang melempar tidak menggagalkan penghapusan.
    const y = makeExec();
    const r = await executeProjectDeletion({ project: y.project }, {
      ...y.deps,
      onProgress: () => {
        throw new Error('ui');
      },
    });
    expect(r.ok).toBe(true);
  });

  it('Test gagal: berhenti, Test Set dan halaman tidak disentuh', async () => {
    const x = makeExec({ behavior: { 'SQA-2': http(403) } });
    const r = await executeProjectDeletion({ project: x.project }, x.deps);
    expect(x.fake.calls).toEqual(['jira:SQA-1', 'jira:SQA-2']);
    expect(r).toMatchObject({ ok: false, stage: 'tests' });
    if (r.ok) throw new Error('tidak terduga');
    expect(r.message).toContain('SQA-2');
    expect(r.report).toEqual({
      tests: [
        { key: 'SQA-1', status: 'deleted' },
        { key: 'SQA-2', status: 'failed' },
      ],
      testSet: 'skipped',
      page: 'skipped',
      skippedTcWithoutKey: 0,
      testsNotAttempted: 1,
    });
  });

  it('401 dan galat lain pada Test juga menghentikan proses', async () => {
    for (const status of [401, 500]) {
      const x = makeExec({ behavior: { 'SQA-1': http(status) } });
      const r = await executeProjectDeletion({ project: x.project }, x.deps);
      expect(r).toMatchObject({ ok: false, stage: 'tests' });
      expect(x.fake.calls).toEqual(['jira:SQA-1']);
    }
  });

  it('Test Set gagal: halaman tidak disentuh', async () => {
    const x = makeExec({ behavior: { 'SQA-100': http(403) } });
    const r = await executeProjectDeletion({ project: x.project }, x.deps);
    expect(r).toMatchObject({ ok: false, stage: 'testSet' });
    expect(x.fake.calls).toEqual(['jira:SQA-1', 'jira:SQA-2', 'jira:SQA-3', 'jira:SQA-100']);
    if (r.ok) throw new Error('tidak terduga');
    expect(r.report).toMatchObject({ testSet: 'failed', page: 'skipped', testsNotAttempted: 0 });
    expect(r.report.tests.map((t) => t.status)).toEqual(['deleted', 'deleted', 'deleted']);
  });

  it('halaman gagal (403): dilaporkan sebagai tahap page, Test dan Test Set sudah terhapus', async () => {
    const x = makeExec();
    x.fake.state.deletePageResult = http(403);
    const r = await executeProjectDeletion({ project: x.project }, x.deps);
    expect(r).toMatchObject({ ok: false, stage: 'page' });
    if (r.ok) throw new Error('tidak terduga');
    expect(r.report).toMatchObject({ testSet: 'deleted', page: 'failed' });
  });

  it('404 dianggap berhasil (notFound) pada Test dan Test Set; 404 halaman sukses', async () => {
    const x = makeExec({ behavior: { 'SQA-1': http(404), 'SQA-100': http(404) } });
    const r = await executeProjectDeletion({ project: x.project }, x.deps);
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error('tidak terduga');
    expect(r.report.tests.map((t) => t.status)).toEqual(['notFound', 'deleted', 'deleted']);
    expect(r.report.testSet).toBe('notFound');
    expect(r.report.page).toBe('deleted');
  });

  it('TC tanpa key dilewati dan dihitung; key valid dari meta digabung tanpa duplikat', async () => {
    const x = makeExec({
      project: { jiraTestKeys: { tc1: 'SQA-1', tc2: '', tc3: 'bukan-key', tc4: ' SQA-4 ' }, jiraTestSetKey: undefined },
    });
    const r = await executeProjectDeletion(
      {
        project: x.project,
        meta: { testSetKey: 'SQA-100', testKeys: { tc1: 'SQA-1', tc5: 'SQA-5' } },
        tcIds: ['tc1', 'tc2', 'tc3', 'tc4', 'tc5', 'tc6'],
      },
      x.deps,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error('tidak terduga');
    expect(x.fake.calls).toEqual(['jira:SQA-1', 'jira:SQA-4', 'jira:SQA-5', 'jira:SQA-100', 'page:555']);
    expect(r.report.skippedTcWithoutKey).toBe(3); // tc2, tc3, tc6
  });

  it('tanpa key Test Set: dilewati (none) dan halaman tetap dihapus; tanpa halaman SC: page skipped', async () => {
    const a = makeExec({ project: { jiraTestSetKey: undefined } });
    const ra = await executeProjectDeletion({ project: a.project }, a.deps);
    expect(ra).toMatchObject({ ok: true, report: { testSet: 'none', page: 'deleted' } });
    expect(a.fake.calls).toEqual(['jira:SQA-1', 'jira:SQA-2', 'jira:SQA-3', 'page:555']);

    const b = makeExec({ project: { scPage: undefined } });
    const rb = await executeProjectDeletion({ project: b.project }, b.deps);
    expect(rb).toMatchObject({ ok: true, report: { testSet: 'deleted', page: 'skipped' } });
  });

  it('mengulang setelah gagal sebagian aman: yang sudah terhapus (404) dianggap berhasil', async () => {
    const first = makeExec({ behavior: { 'SQA-3': http(403) } });
    const r1 = await executeProjectDeletion({ project: first.project }, first.deps);
    expect(r1).toMatchObject({ ok: false, stage: 'tests' });

    // Percobaan kedua: Test 1 dan 2 sudah terhapus (404), Test 3 kini diizinkan.
    const second = makeExec({ behavior: { 'SQA-1': http(404), 'SQA-2': http(404) } });
    const r2 = await executeProjectDeletion({ project: second.project }, second.deps);
    expect(r2.ok).toBe(true);
    if (!r2.ok) throw new Error('tidak terduga');
    expect(r2.report.tests.map((t) => t.status)).toEqual(['notFound', 'notFound', 'deleted']);
    expect(second.fake.calls.slice(-2)).toEqual(['jira:SQA-100', 'page:555']);
  });

  it('dryRun: tanpa panggilan apa pun, hanya rencana', async () => {
    const x = makeExec();
    const r = await executeProjectDeletion({ project: x.project, dryRun: true }, x.deps);
    expect(x.fake.calls).toEqual([]);
    expect(r).toMatchObject({
      ok: true,
      dryRun: true,
      plan: { testKeys: ['SQA-1', 'SQA-2', 'SQA-3'], testSetKey: 'SQA-100', pageId: PAGE },
    });
  });

  it('tidak pernah throw: klien Jira atau Confluence yang melempar menjadi kegagalan terstruktur', async () => {
    const a = makeExec({ behavior: { 'SQA-2': 'throw' } });
    const ra = await executeProjectDeletion({ project: a.project }, a.deps);
    expect(ra).toMatchObject({ ok: false, stage: 'tests' });
    expect(a.fake.calls).toEqual(['jira:SQA-1', 'jira:SQA-2']);

    const b = makeExec({ behavior: { 'SQA-100': 'throw' } });
    expect(await executeProjectDeletion({ project: b.project }, b.deps)).toMatchObject({ ok: false, stage: 'testSet' });

    const c = makeExec();
    c.fake.state.deletePageThrows = true;
    const rc = await executeProjectDeletion({ project: c.project }, c.deps);
    expect(rc).toMatchObject({ ok: false, stage: 'page', report: { page: 'failed', testSet: 'deleted' } });
  });

  it('link folder tidak ada: tahap page gagal setelah Test dan Test Set; halaman tidak dihapus', async () => {
    const x = makeExec({ project: { confluenceFolderUrl: null } });
    const r = await executeProjectDeletion({ project: x.project }, x.deps);
    expect(r).toMatchObject({ ok: false, stage: 'page', report: { testSet: 'deleted', page: 'failed' } });
    expect(x.fake.calls).not.toContain('page:555');
  });
});

describe('planProjectDeletion', () => {
  it('murni: tidak mengubah masukan', () => {
    const project = { confluenceFolderUrl: null, jiraTestKeys: { a: 'X-1' }, jiraTestSetKey: 'X-9' };
    const meta = { testSetKey: null, testKeys: { b: 'X-2' } };
    const before = JSON.stringify({ project, meta });
    expect(planProjectDeletion({ project, meta })).toEqual({
      testKeys: ['X-1', 'X-2'],
      testSetKey: 'X-9',
      pageId: null,
      skippedTcWithoutKey: 0,
    });
    expect(JSON.stringify({ project, meta })).toBe(before);
  });
});
