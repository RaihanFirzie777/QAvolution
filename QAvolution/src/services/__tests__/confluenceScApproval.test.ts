// Phase 9 task 32.1: halaman SC dibuat saat Setuju dan Lanjutkan.
// Memakai ConfluenceClient palsu (port) dan state nyata dari store. Tanpa jaringan.
import type { ClientResult, ConfluenceClient, PageRef } from '../confluence';
import { createScSkeleton } from '../confluencePublish';
import type { PublishDeps } from '../confluencePublish';
import { deserialize, serialize, validateState } from '../workspaceStorage';
import { createScPageForApproval } from '../../store/scenarioApproval';
import {
  addScenarioTestCase,
  createProject,
  setProjectScPage,
  setProjectStatus,
} from '../../store/scenario';
import { createSeedData } from '../../store/seed';
import type { AppState } from '../../types/workspace';
import { buildScPageTitle } from '../../utils/scTitle';
import { SCREEN_CAPTURE_HEADING } from '../../utils/confluenceBody';

const NOW = new Date('2025-03-10T08:00:00.000Z');
const SEED = { counter: 0, now: 1_700_000_000_000 };
const FOLDER = 'https://confluence.bri.co.id/spaces/MOA/pages/2230651492/SC+-+Fast+Onboarding';
const PROJECT_TITLE = 'Login';

function okR<T>(value: T): ClientResult<T> {
  return { ok: true, value };
}
function netErr<T>(): ClientResult<T> {
  return { ok: false, error: { kind: 'network' }, message: 'Tidak dapat terhubung ke Confluence' };
}

/** Project Draft dengan `cases` test case. Folder kosong berarti confluenceFolderUrl null. */
function draftWithCases(folderUrl: string, cases = 2): { state: AppState; projectId: string } {
  const created = createProject(
    createSeedData(NOW),
    {
      title: PROJECT_TITLE,
      productId: 'brimo',
      mode: 'manual',
      frdText: '',
      trdText: '',
      confluenceFolderUrl: folderUrl,
    },
    NOW,
    SEED,
  );
  if (!created.result.ok) throw new Error('fixture project gagal');
  const projectId = created.result.value.id;
  let state = created.state;
  for (let i = 0; i < cases; i++) {
    const added = addScenarioTestCase(
      state,
      projectId,
      {
        jiraKey: '',
        functionName: 'Login',
        name: `Skenario ${i + 1}`,
        testData: '',
        steps: ['Buka aplikasi'],
        expectedResult: 'Masuk beranda',
      },
      SEED,
    );
    if (!added.result.ok) throw new Error('fixture test case gagal');
    state = added.state;
  }
  return { state, projectId };
}

type Call = { method: string; args: unknown[] };

type FakeOpts = {
  search?: ClientResult<PageRef | null>;
  create?: ClientResult<{ id: string; url: string }>;
};

/** ConfluenceClient palsu. Mencatat setiap panggilan agar tes bisa menghitung endpoint tulis. */
function fakeClient(opts: FakeOpts = {}) {
  const calls: Call[] = [];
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
      return { ok: false, error: { kind: 'bad_response' }, message: 'tidak dipakai' };
    },
    async testConnection() {
      return okR({ displayName: 'Tester' });
    },
    async getPage(_b, _a, id) {
      calls.push({ method: 'getPage', args: [id] });
      return okR({ id, spaceKey: 'MOA' });
    },
    async getPageBody() {
      calls.push({ method: 'getPageBody', args: [] });
      return okR('');
    },
    async findPageByTitle(_b, _a, spaceKey, title) {
      calls.push({ method: 'findPageByTitle', args: [spaceKey, title] });
      return opts.search ?? okR(null);
    },
    async createPage(_b, _a, page) {
      calls.push({ method: 'createPage', args: [page] });
      return opts.create ?? okR({ id: 'NEW1', url: 'https://confluence.bri.co.id/x/NEW1' });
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
    async uploadAttachment(_b, _a, pageId, file) {
      calls.push({ method: 'uploadAttachment', args: [pageId, file.filename] });
      return okR(null);
    },
  };
  return { client, calls, count: (m: string) => calls.filter((c) => c.method === m).length };
}

function depsFor(client: ConfluenceClient): PublishDeps {
  return {
    client,
    allowedHostSuffixes: ['.bri.co.id'],
    session: { tokenId: 'SESS' },
    loadToken: async () => ({ token: 'pat-token' }),
    fileExists: async () => true,
    save: () => undefined,
    now: () => NOW,
  };
}

function approvalFor(state: AppState, projectId: string, client: ConfluenceClient) {
  return createScPageForApproval(state, projectId, (input) => createScSkeleton(input, depsFor(client)));
}

function projectOf(state: AppState, projectId: string) {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) throw new Error('project tidak ditemukan di fixture');
  return project;
}

describe('Phase 9 task 32.1: halaman SC saat Setuju dan Lanjutkan', () => {
  it('membuat halaman dengan judul SC dan semua TC NOT RUN, lalu project bisa disetujui dengan pageId dan url', async () => {
    const { state, projectId } = draftWithCases(FOLDER, 2);
    const f = fakeClient();

    const made = await approvalFor(state, projectId, f.client);

    expect(made).toEqual({ ok: true, page: { pageId: 'NEW1', pageUrl: 'https://confluence.bri.co.id/x/NEW1' } });
    const page = f.calls.find((c) => c.method === 'createPage')!.args[0] as { title: string; storageBody: string };
    expect(page.title).toBe(buildScPageTitle(PROJECT_TITLE));
    // Kolom Result tiap TC berisi NOT RUN, dan tiap TC punya blok --copy begin-- ... --copy end--.
    expect(page.storageBody.match(/NOT RUN/g)).toHaveLength(2);
    expect(page.storageBody.match(/--copy begin--/g)).toHaveLength(2);
    expect(page.storageBody.match(/--copy end--/g)).toHaveLength(2);

    if (!made.ok) return;
    const saved = setProjectScPage(state, projectId, made.page);
    const approved = setProjectStatus(saved, projectId, 'Approved');
    expect(approved.result.ok).toBe(true);
    expect(projectOf(approved.state, projectId)).toMatchObject({
      status: 'Approved',
      scPage: { pageId: 'NEW1', pageUrl: 'https://confluence.bri.co.id/x/NEW1' },
    });
  });

  it('jalur manual: heading TEST SCENARIO DETAIL & SCREEN CAPTURE muncul satu kali tepat di atas TC 01', async () => {
    // Requirement 48.1 dan 48.2 (berlaku sama dengan Requirement 27). Project dibuat dengan mode manual.
    const { state, projectId } = draftWithCases(FOLDER, 3);
    expect(projectOf(state, projectId).mode).toBe('manual');
    const f = fakeClient();

    const made = await approvalFor(state, projectId, f.client);

    expect(made.ok).toBe(true);
    const page = f.calls.find((c) => c.method === 'createPage')!.args[0] as { storageBody: string };
    const body = page.storageBody;
    expect(body.split(SCREEN_CAPTURE_HEADING)).toHaveLength(2);
    expect(body.startsWith(SCREEN_CAPTURE_HEADING + '<ac:layout>')).toBe(true);
    expect(body.indexOf(SCREEN_CAPTURE_HEADING)).toBeLessThan(body.indexOf('TC01'));
  });

  it('judul SC sudah ada di folder: hasil existing (jalur tertaut), bukan duplicate, tidak ada halaman dibuat, project tetap Draft', async () => {
    const { state, projectId } = draftWithCases(FOLDER, 2);
    const f = fakeClient({ search: okR({ id: 'OLD9', spaceKey: 'MOA' }) });

    const made = await approvalFor(state, projectId, f.client);

    expect(made).toEqual({
      ok: true,
      existing: true,
      page: { pageId: 'OLD9', pageUrl: 'https://confluence.bri.co.id/pages/viewpage.action?pageId=OLD9' },
    });
    expect(f.count('createPage')).toBe(0);
    expect(projectOf(state, projectId)).toMatchObject({ status: 'Draft' });
    expect(projectOf(state, projectId).scPage).toBeUndefined();
  });

  it('Confluence menolak judul yang sama saat create: duplicate, project tetap Draft', async () => {
    const { state, projectId } = draftWithCases(FOLDER, 1);
    const f = fakeClient({
      create: { ok: false, error: { kind: 'http', status: 400, duplicateTitle: true }, message: 'duplikat' },
    });

    const made = await approvalFor(state, projectId, f.client);

    expect(made).toMatchObject({ ok: false, reason: 'duplicate' });
    expect(f.count('createPage')).toBe(1);
    expect(projectOf(state, projectId).status).toBe('Draft');
  });

  it('link folder kosong: ditolak sebagai folderMissing tanpa panggilan ke Confluence', async () => {
    const { state, projectId } = draftWithCases('', 1);
    const f = fakeClient();

    const made = await approvalFor(state, projectId, f.client);

    expect(made).toMatchObject({ ok: false, reason: 'folderMissing' });
    expect(f.calls).toHaveLength(0);
    expect(projectOf(state, projectId).status).toBe('Draft');
  });

  it('pencarian judul gagal: ditolak sebagai searchFailed, tanpa membuat halaman, project tetap Draft', async () => {
    const { state, projectId } = draftWithCases(FOLDER, 2);
    const f = fakeClient({ search: netErr() });

    const made = await approvalFor(state, projectId, f.client);

    expect(made).toMatchObject({ ok: false, reason: 'searchFailed' });
    expect(f.count('createPage')).toBe(0);
    expect(projectOf(state, projectId).status).toBe('Draft');
  });

  it('project tanpa test case: ditolak sebelum menyentuh Confluence', async () => {
    const { state, projectId } = draftWithCases(FOLDER, 0);
    const f = fakeClient();

    const made = await approvalFor(state, projectId, f.client);

    expect(made).toMatchObject({ ok: false, reason: 'invalid' });
    expect(f.calls).toHaveLength(0);
  });

  it('scPage tersimpan lewat serialize dan deserialize, dan project lama tanpa scPage tetap valid', () => {
    const { state, projectId } = draftWithCases(FOLDER, 1);
    const withPage = setProjectScPage(state, projectId, {
      pageId: 'NEW1',
      pageUrl: 'https://confluence.bri.co.id/x/NEW1',
    });

    const restored = deserialize(serialize(withPage));
    expect(restored).not.toBeNull();
    expect(restored?.projects[0].scPage).toEqual({
      pageId: 'NEW1',
      pageUrl: 'https://confluence.bri.co.id/x/NEW1',
    });

    const legacy = deserialize(serialize(state));
    expect(legacy).not.toBeNull();
    expect('scPage' in (legacy?.projects[0] ?? {})).toBe(false);
    expect(validateState(JSON.parse(serialize(withPage)))).toBe(true);
  });
});
