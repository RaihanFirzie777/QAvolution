// Phase 9 task 32.3: alur SC lewat klien Confluence asli dengan fetch palsu dan unggah palsu.
// Dicakup: cek judul dan pembuatan skeleton saat persetujuan (semua TC NOT RUN, judul dipakai ditolak
// tanpa membuat halaman), lalu kirim evidence per TC yang membaca kembali body yang tadi dibuat.
// Tanpa jaringan.
import { createConfluenceClient } from '../confluence';
import type { FetchLike, UploadLike, UploadRequest } from '../confluence';
import { checkScTitleFree, createScSkeleton, sendTcEvidence } from '../confluencePublish';
import type { PublishDeps, TcEvidenceInput } from '../confluencePublish';
import { buildConfluenceStorageBody, resultCell } from '../../utils/confluenceBody';
import type { RunTestCaseResult, ScenarioTestCase } from '../../types/scenario';

const BASE = 'https://confluence.bri.co.id';
const FOLDER_ID = '2230651492';
const FOLDER = `${BASE}/spaces/MOA/pages/${FOLDER_ID}/SC+-+Fast+Onboarding`;
const PROJECT_TITLE = 'Login';
const SC_TITLE = 'SC - Login';
const SEARCH_PATH = `/rest/api/content?spaceKey=MOA&title=${encodeURIComponent(SC_TITLE)}&type=page&expand=space`;
const NEW_ID = 'NEW1';
const NEW_URL = `${BASE}/spaces/MOA/pages/${NEW_ID}/SC+-+Login`;
const LABELS = ['Android', 'iOS', 'Huawei'] as const;
const NOW = new Date('2025-03-10T08:00:00.000Z');

const TCS: ScenarioTestCase[] = [tc(1), tc(2)];

type Sent = { method: string; path: string; body?: string };
type FakeOpts = {
  searchStatus?: number;
  searchResults?: unknown[];
  createStatus?: number;
  createMessage?: string;
  putStatus?: number;
  /** Hasil pencarian judul setelah ada percobaan create (balapan: halaman muncul tepat setelah pencarian pertama). */
  searchResultsAfterCreate?: unknown[];
};
type StoredPage = { title: string; version: number; body: string };

/**
 * Fetch palsu untuk satu space MOA. Halaman yang dibuat lewat POST disimpan, sehingga GET dan PUT
 * berikutnya membaca dan mengubah isi yang sama, seperti Confluence sungguhan.
 */
function fakeConfluence(opts: FakeOpts = {}) {
  const sent: Sent[] = [];
  let page: StoredPage | null = null;
  let createTried = false;

  const fetchImpl: FetchLike = async (url, init) => {
    const method = init?.method ?? 'GET';
    const path = url.slice(BASE.length);
    const body = typeof init?.body === 'string' ? init.body : undefined;
    sent.push({ method, path, body });

    const reply = (status: number, json: unknown) =>
      ({
        status,
        type: 'basic',
        headers: { get: (n: string) => (n.toLowerCase() === 'content-type' ? 'application/json' : null) },
        text: async () => JSON.stringify(json),
      }) as unknown as Response;

    if (method === 'GET' && path === '/rest/api/user/current') {
      return reply(200, { displayName: 'Tester', username: 'tester' });
    }
    if (method === 'GET' && path === `/rest/api/content/${FOLDER_ID}?expand=space,ancestors`) {
      return reply(200, { id: FOLDER_ID, space: { key: 'MOA' } });
    }
    if (method === 'GET' && path === SEARCH_PATH) {
      const results = createTried && opts.searchResultsAfterCreate ? opts.searchResultsAfterCreate : opts.searchResults;
      return reply(opts.searchStatus ?? 200, { results: results ?? [] });
    }
    if (method === 'POST' && path === '/rest/api/content') {
      createTried = true;
      if (opts.createStatus !== undefined && opts.createStatus !== 200) {
        return reply(opts.createStatus, { message: opts.createMessage ?? 'gagal' });
      }
      const json = JSON.parse(body ?? '{}') as { title: string; body: { storage: { value: string } } };
      page = { title: json.title, version: 1, body: json.body.storage.value };
      return reply(200, { id: NEW_ID, _links: { base: BASE, webui: `/spaces/MOA/pages/${NEW_ID}/SC+-+Login` } });
    }
    if (page && method === 'GET' && path === `/rest/api/content/${NEW_ID}?expand=body.storage`) {
      return reply(200, { id: NEW_ID, body: { storage: { value: page.body, representation: 'storage' } } });
    }
    if (page && method === 'GET' && path === `/rest/api/content/${NEW_ID}?expand=version`) {
      return reply(200, { id: NEW_ID, title: page.title, version: { number: page.version } });
    }
    if (page && method === 'PUT' && path === `/rest/api/content/${NEW_ID}`) {
      const json = JSON.parse(body ?? '{}') as {
        version: { number: number };
        body: { storage: { value: string } };
      };
      if (opts.putStatus !== undefined && opts.putStatus !== 200) return reply(opts.putStatus, {});
      page = { title: page.title, version: json.version.number, body: json.body.storage.value };
      return reply(200, { id: NEW_ID });
    }
    return reply(404, {});
  };
  return { sent, fetchImpl, stored: () => page };
}

/** Unggah palsu: setiap berkas dicatat dan dianggap berhasil. */
function fakeUploads() {
  const uploads: UploadRequest[] = [];
  const upload: UploadLike = async (req) => {
    uploads.push(req);
    return { status: 200, headers: {}, body: '{}' };
  };
  return { uploads, upload };
}

function setup(opts: FakeOpts = {}) {
  const page = fakeConfluence(opts);
  const up = fakeUploads();
  const client = createConfluenceClient({ allowedHostSuffixes: ['.bri.co.id'] }, page.fetchImpl, undefined, up.upload);
  const deps: PublishDeps = {
    client,
    allowedHostSuffixes: ['.bri.co.id'],
    deviceLabels: LABELS,
    session: { tokenId: 'SESS' },
    loadToken: async () => ({ token: 'pat-test-token' }),
    fileExists: async () => true,
    fileSize: async () => 10,
    save: () => undefined,
    now: () => NOW,
  };
  return { deps, sent: page.sent, stored: page.stored, uploads: up.uploads };
}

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

/** Hasil satu TC dengan satu evidence pada `device`. `device` null berarti tanpa evidence. */
function res(n: number, result: RunTestCaseResult['result'], device: string | null): RunTestCaseResult {
  return {
    scenarioTestCaseId: `tc${n}`,
    result,
    evidence:
      device === null
        ? []
        : [
            {
              id: `E${n}`,
              testCaseId: `tc${n}`,
              type: 'image',
              uri: `file:///evidence/t${n}.jpg`,
              device,
              capturedAt: '2025-03-10T07:00:00.000Z',
            },
          ],
  };
}

function evidenceInput(over: Partial<TcEvidenceInput>): TcEvidenceInput {
  return {
    results: [],
    testCases: TCS,
    projectTitle: PROJECT_TITLE,
    folderUrl: FOLDER,
    pageId: NEW_ID,
    testCaseNos: [1, 2],
    ...over,
  };
}

/** Isi tabel tiap TC, berurutan: indeks 0 untuk TC01. */
function tables(storage: string): string[] {
  return storage.split('<table>').slice(1);
}

/** Body JSON dari request pertama yang cocok dengan metode dan path. */
function bodyOf(sent: Sent[], method: string, path: string): { [key: string]: unknown } {
  const hit = sent.find((s) => s.method === method && s.path === path);
  if (!hit?.body) throw new Error(`tidak ada ${method} ${path} dengan body`);
  return JSON.parse(hit.body) as { [key: string]: unknown };
}

describe('Phase 9 task 32.3: alur persetujuan SC lewat fetch palsu', () => {
  it('judul belum dipakai: cek lolos, lalu halaman SC dibuat dengan judul SC dan semua TC NOT RUN', async () => {
    const f = setup();

    const check = await checkScTitleFree({ projectTitle: PROJECT_TITLE, folderUrl: FOLDER }, f.deps);
    expect(check).toEqual({ ok: true });
    expect(f.sent.some((s) => s.method === 'GET' && s.path === SEARCH_PATH)).toBe(true);

    const out = await createScSkeleton({ projectTitle: PROJECT_TITLE, folderUrl: FOLDER, testCases: TCS }, f.deps);
    expect(out).toEqual({ ok: true, pageId: NEW_ID, pageUrl: NEW_URL });

    const post = bodyOf(f.sent, 'POST', '/rest/api/content') as {
      title: string;
      space: { key: string };
      ancestors: { id: string }[];
      body: { storage: { value: string } };
    };
    expect(post.title).toBe(SC_TITLE);
    expect(post.space.key).toBe('MOA');
    expect(post.ancestors).toEqual([{ id: FOLDER_ID }]);

    const storage = post.body.storage.value;
    expect(storage.split(resultCell(null)).length - 1).toBe(2);
    expect(f.uploads).toHaveLength(0);
  });

  it('judul sudah dipakai di folder: cek dan pembuatan mengembalikan existing, tanpa POST', async () => {
    const f = setup({ searchResults: [{ id: 'OLD9', type: 'page', space: { key: 'MOA' } }] });
    const existing = { ok: true, existing: true, pageId: 'OLD9', pageUrl: `${BASE}/pages/viewpage.action?pageId=OLD9` };

    const check = await checkScTitleFree({ projectTitle: PROJECT_TITLE, folderUrl: FOLDER }, f.deps);
    expect(check).toEqual(existing);

    const out = await createScSkeleton({ projectTitle: PROJECT_TITLE, folderUrl: FOLDER, testCases: TCS }, f.deps);
    expect(out).toEqual(existing);
    expect(f.sent.some((s) => s.method === 'POST')).toBe(false);
    expect(f.stored()).toBeNull();
  });

  it('Confluence menolak judul saat create lalu pencarian ulang menemukannya: existing', async () => {
    const f = setup({
      createStatus: 400,
      createMessage: 'A page with this title already exists in space MOA',
      searchResultsAfterCreate: [{ id: 'RACE7', type: 'page', space: { key: 'MOA' } }],
    });

    const out = await createScSkeleton({ projectTitle: PROJECT_TITLE, folderUrl: FOLDER, testCases: TCS }, f.deps);

    expect(out).toEqual({
      ok: true,
      existing: true,
      pageId: 'RACE7',
      pageUrl: `${BASE}/pages/viewpage.action?pageId=RACE7`,
    });
    expect(f.sent.filter((s) => s.method === 'POST')).toHaveLength(1);
    expect(f.stored()).toBeNull();
  });

  it('Confluence menolak judul saat create dan pencarian ulang tidak menemukan: duplicate, halaman tidak tersimpan', async () => {
    const f = setup({ createStatus: 400, createMessage: 'A page with this title already exists in space MOA' });

    const out = await createScSkeleton({ projectTitle: PROJECT_TITLE, folderUrl: FOLDER, testCases: TCS }, f.deps);

    expect(out).toMatchObject({ ok: false, reason: 'duplicate' });
    expect(out.ok ? '' : out.message).toContain(SC_TITLE);
    expect(f.sent.filter((s) => s.method === 'POST')).toHaveLength(1);
    expect(f.stored()).toBeNull();
  });

  it('pencarian judul gagal (HTTP 500): searchFailed, tanpa POST', async () => {
    const f = setup({ searchStatus: 500 });

    const check = await checkScTitleFree({ projectTitle: PROJECT_TITLE, folderUrl: FOLDER }, f.deps);
    expect(check).toMatchObject({ ok: false, reason: 'searchFailed' });

    const out = await createScSkeleton({ projectTitle: PROJECT_TITLE, folderUrl: FOLDER, testCases: TCS }, f.deps);
    expect(out).toMatchObject({ ok: false, reason: 'searchFailed' });
    expect(f.sent.some((s) => s.method === 'POST')).toBe(false);
  });

  it('link folder kosong: folderMissing tanpa satu pun request', async () => {
    const f = setup();

    const out = await createScSkeleton({ projectTitle: PROJECT_TITLE, folderUrl: '  ', testCases: TCS }, f.deps);

    expect(out).toMatchObject({ ok: false, reason: 'folderMissing' });
    expect(f.sent).toHaveLength(0);
  });
});

describe('Phase 9 task 32.3: kirim evidence per TC pada halaman yang baru dibuat', () => {
  it('evidence TC 1 terkirim, kolom Result TC 1 berubah dari NOT RUN, TC 2 tetap NOT RUN', async () => {
    const f = setup();
    const created = await createScSkeleton({ projectTitle: PROJECT_TITLE, folderUrl: FOLDER, testCases: TCS }, f.deps);
    expect(created.ok).toBe(true);

    const out = await sendTcEvidence(evidenceInput({ results: [res(1, 'Pass', 'Android')], testCaseNos: [1] }), f.deps);

    expect(out).toEqual({ ok: true, pageId: NEW_ID, items: [{ testCaseNo: 1, status: 'sent', failures: [] }] });
    expect(f.uploads.map((u) => u.filename)).toEqual(['TC01_Android_1.jpg']);
    expect(f.uploads[0].url).toBe(`${BASE}/rest/api/content/${NEW_ID}/child/attachment`);

    const put = bodyOf(f.sent, 'PUT', `/rest/api/content/${NEW_ID}`) as {
      version: { number: number };
      body: { storage: { value: string } };
    };
    expect(put.version.number).toBe(2);
    const parts = tables(put.body.storage.value);
    expect(parts[0]).toContain(resultCell('Pass'));
    expect(parts[0]).toContain('<strong>Screen Capture (Android)</strong>');
    expect(parts[0]).toContain('ri:filename="TC01_Android_1.jpg"');
    expect(parts[1]).toContain(resultCell(null));
    expect(f.stored()?.version).toBe(2);
  });

  it('kirim semua: TC tanpa evidence tetap tertulis Result-nya, dan halaman ditulis satu kali', async () => {
    const f = setup();
    await createScSkeleton({ projectTitle: PROJECT_TITLE, folderUrl: FOLDER, testCases: TCS }, f.deps);

    const out = await sendTcEvidence(
      evidenceInput({ results: [res(1, 'Pass', 'iOS'), res(2, 'Fail', null)], testCaseNos: [1, 2] }),
      f.deps,
    );

    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.items.map((i) => [i.testCaseNo, i.status])).toEqual([
      [1, 'sent'],
      [2, 'no_evidence'],
    ]);
    expect(f.sent.filter((s) => s.method === 'PUT')).toHaveLength(1);

    const parts = tables(
      (bodyOf(f.sent, 'PUT', `/rest/api/content/${NEW_ID}`) as { body: { storage: { value: string } } }).body.storage.value,
    );
    expect(parts[0]).toContain(resultCell('Pass'));
    expect(parts[1]).toContain(resultCell('Fail'));
    expect(parts[1]).not.toContain('ri:filename=');
  });

  it('halaman gagal ditulis (HTTP 403): evidence tetap terunggah dan pageError terisi', async () => {
    const f = setup({ putStatus: 403 });
    await createScSkeleton({ projectTitle: PROJECT_TITLE, folderUrl: FOLDER, testCases: TCS }, f.deps);

    const out = await sendTcEvidence(evidenceInput({ results: [res(1, 'Pass', 'Android')], testCaseNos: [1] }), f.deps);

    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.pageError).toBeDefined();
    expect(f.uploads).toHaveLength(1);
  });

  it('tanpa pageId: pageMissing dan tidak ada request sama sekali', async () => {
    const f = setup();

    const out = await sendTcEvidence(evidenceInput({ pageId: null, results: [res(1, 'Pass', 'Android')], testCaseNos: [1] }), f.deps);

    expect(out).toMatchObject({ ok: false, reason: 'pageMissing' });
    expect(f.sent).toHaveLength(0);
    expect(f.uploads).toHaveLength(0);
  });
});
