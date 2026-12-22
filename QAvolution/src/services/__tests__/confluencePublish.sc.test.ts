// Phase 9 Requirement 15: judul SC di Confluence, penolakan duplikat, pengecekan saat persetujuan,
// dan pengiriman evidence per TC. Memakai ConfluenceClient palsu (port), tanpa jaringan.
import type { ClientResult, ConfluenceClient, PageRef } from '../confluence';
import { checkScTitleFree, createScSkeleton, publishRun, sendTcEvidence } from '../confluencePublish';
import type { PublishDeps, PublishInput, TcEvidenceInput } from '../confluencePublish';
import { buildConfluenceStorageBody, SCREEN_CAPTURE_HEADING } from '../../utils/confluenceBody';
import type { ProjectRun, RunTestCaseResult, ScenarioTestCase } from '../../types/scenario';

const LABELS = ['Android', 'iOS', 'Huawei'] as const;
const NOW = new Date('2025-03-04T05:06:07.000Z');
const FOLDER = 'https://confluence.bri.co.id/spaces/MOA/pages/2230651492/SC+-+Fast+Onboarding';
const TITLE = 'Fast Onboarding BRImo';
const SC_TITLE = 'SC - Fast Onboarding BRImo';
const DATE_SUFFIX = /\(\d{2} [A-Za-z]{3} \d{4} \d{2}:\d{2}\)/;

function okR<T>(value: T): ClientResult<T> {
  return { ok: true, value };
}
function netErr<T>(): ClientResult<T> {
  return { ok: false, error: { kind: 'network' }, message: 'Tidak dapat terhubung ke Confluence' };
}
function unauthorized<T>(): ClientResult<T> {
  return { ok: false, error: { kind: 'http', status: 401, duplicateTitle: false }, message: 'Token ditolak' };
}

type Call = { method: string; args: unknown[] };

type FakeOpts = {
  /** Hasil findPageByTitle. Bawaan: judul belum ada. */
  search?: ClientResult<PageRef | null>;
  create?: ClientResult<{ id: string; url: string }>;
  body?: ClientResult<string>;
  /** Hasil findPageByTitle per panggilan (terakhir diulang). Menimpa `search`. */
  searchSeq?: ClientResult<PageRef | null>[];
  /** Hasil getPageBody per panggilan (terakhir diulang). Menimpa `body`. */
  bodySeq?: ClientResult<string>[];
  /** Hasil updatePageBody per panggilan (terakhir diulang). Bawaan: berhasil. */
  updateSeq?: ClientResult<null>[];
};

const CONFLICT: ClientResult<null> = {
  ok: false,
  error: { kind: 'http', status: 409, duplicateTitle: false },
  message: 'Versi halaman bentrok',
};

function nth<T>(seq: T[], n: number): T {
  return seq[Math.min(n, seq.length - 1)];
}

/** ConfluenceClient palsu. Setiap panggilan dicatat agar tes bisa menghitung endpoint tulis. */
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
    async getPageBody(_b, _a, id) {
      const n = calls.filter((c) => c.method === 'getPageBody').length;
      calls.push({ method: 'getPageBody', args: [id] });
      if (opts.bodySeq) return nth(opts.bodySeq, n);
      return opts.body ?? okR('');
    },
    async findPageByTitle(_b, _a, spaceKey, title) {
      const n = calls.filter((c) => c.method === 'findPageByTitle').length;
      calls.push({ method: 'findPageByTitle', args: [spaceKey, title] });
      if (opts.searchSeq) return nth(opts.searchSeq, n);
      return opts.search ?? okR(null);
    },
    async createPage(_b, _a, page) {
      calls.push({ method: 'createPage', args: [page] });
      return opts.create ?? okR({ id: 'NEW1', url: 'https://confluence.bri.co.id/x/NEW1' });
    },
    async findAttachment() {
      return okR(null);
    },
    async deleteAttachment() {
      return okR(null);
    },
    async updatePageBody(_b, _a, pageId, storageBody) {
      const n = calls.filter((c) => c.method === 'updatePageBody').length;
      calls.push({ method: 'updatePageBody', args: [pageId, storageBody] });
      return opts.updateSeq ? nth(opts.updateSeq, n) : okR(null);
    },
    async uploadAttachment(_b, _a, pageId, file) {
      calls.push({ method: 'uploadAttachment', args: [pageId, file.filename] });
      return okR(null);
    },
  };
  const count = (m: string) => calls.filter((c) => c.method === m).length;
  const uploads = () =>
    calls.filter((c) => c.method === 'uploadAttachment').map((c) => c.args as [string, string]);
  return { client, calls, count, uploads };
}

function depsFor(client: ConfluenceClient): PublishDeps {
  return {
    client,
    allowedHostSuffixes: ['.bri.co.id'],
    deviceLabels: LABELS,
    session: { tokenId: 'SESS' },
    loadToken: async () => ({ token: 'pat-token' }),
    fileExists: async () => true,
    fileSize: async () => 10,
    save: () => undefined,
    now: () => NOW,
  };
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

/** Hasil satu TC dengan `evidenceCount` berkas gambar di device Huawei. */
function result(n: number, evidenceCount: number): RunTestCaseResult {
  return {
    scenarioTestCaseId: `tc${n}`,
    result: 'Pass',
    evidence: Array.from({ length: evidenceCount }, (_, k) => ({
      id: `E${n}${k}`,
      testCaseId: `tc${n}`,
      type: 'image' as const,
      uri: `file:///evidence/t${n}_${k}.jpg`,
      device: 'Huawei',
      capturedAt: '2025-03-04T05:00:00.000Z',
    })),
  };
}

function runOf(results: RunTestCaseResult[]): ProjectRun {
  return {
    id: 'RUN1',
    projectId: 'PRJ1',
    title: TITLE,
    productId: 'brimo',
    finishedAt: '2025-03-04T05:00:00.000Z',
    confirmedAt: '2025-03-04T05:01:00.000Z',
    testerPersonalNumber: '12345',
    testerDisplayName: null,
    results,
    pass: results.length,
    fail: 0,
    blocked: 0,
    total: results.length,
    confluence: { status: 'not_sent' },
  };
}

function publishInput(results: RunTestCaseResult[]): PublishInput {
  return {
    run: runOf(results),
    testCases: results.map((_, i) => tc(i + 1)),
    projectTitle: TITLE,
    folderUrl: FOLDER,
  };
}

describe('Phase 9 Requirement 15: judul SC dan publikasi', () => {
  it('judul SC sudah ada di folder: tidak membuat halaman, hasil duplicate, pesan tanpa tanggal', async () => {
    const f = fakeClient({ search: okR({ id: 'OLD9', spaceKey: 'MOA' }) });
    const out = await publishRun(publishInput([result(1, 1)]), depsFor(f.client));

    expect(out.reason).toBe('duplicate');
    expect(out.confluence.status).toBe('not_sent');
    expect(out.message).toContain(SC_TITLE);
    expect(out.message).not.toMatch(DATE_SUFFIX);
    expect(f.count('createPage')).toBe(0);
    expect(f.count('uploadAttachment')).toBe(0);
    expect(f.calls.find((c) => c.method === 'findPageByTitle')?.args).toEqual(['MOA', SC_TITLE]);
  });

  it('pencarian judul gagal karena jaringan: tidak membuat SC, status failed dengan alasan searchFailed', async () => {
    const f = fakeClient({ search: netErr() });
    const out = await publishRun(publishInput([result(1, 1)]), depsFor(f.client));

    expect(out.reason).toBe('searchFailed');
    expect(out.confluence.status).toBe('failed');
    expect(f.count('createPage')).toBe(0);
    expect(f.count('uploadAttachment')).toBe(0);
  });

  it('pencarian judul gagal dengan 401: tidak membuat SC', async () => {
    const f = fakeClient({ search: unauthorized() });
    const out = await publishRun(publishInput([result(1, 1)]), depsFor(f.client));

    expect(out.reason).toBe('searchFailed');
    expect(f.count('createPage')).toBe(0);
  });

  it('judul belum ada: halaman dibuat dengan judul SC tanpa tanggal dan jam', async () => {
    const f = fakeClient();
    const out = await publishRun(publishInput([result(1, 0)]), depsFor(f.client));

    expect(out.reason).toBeUndefined();
    expect(out.confluence.status).toBe('sent');
    const page = f.calls.find((c) => c.method === 'createPage')!.args[0] as { title: string };
    expect(page.title).toBe(SC_TITLE);
    expect(page.title).not.toMatch(DATE_SUFFIX);
  });

  it('publikasi project manual membuat halaman dengan heading SC tepat satu kali di atas TC 01', async () => {
    // Requirement 48.1 dan 48.2: jalur publikasi penuh memakai heading yang sama dengan Requirement 27.
    const f = fakeClient();
    const out = await publishRun(publishInput([result(1, 0), result(2, 0)]), depsFor(f.client));

    expect(out.confluence.status).toBe('sent');
    const body = (f.calls.find((c) => c.method === 'createPage')!.args[0] as { storageBody: string }).storageBody;
    expect(body.split(SCREEN_CAPTURE_HEADING)).toHaveLength(2);
    expect(body.startsWith(SCREEN_CAPTURE_HEADING + '<ac:layout>')).toBe(true);
    expect(body.indexOf(SCREEN_CAPTURE_HEADING)).toBeLessThan(body.indexOf('TC01'));
  });

  it('create menolak judul yang sama: satu kali create, tanpa percobaan judul bertanggal', async () => {
    const f = fakeClient({
      create: { ok: false, error: { kind: 'http', status: 400, duplicateTitle: true }, message: 'duplikat' },
    });
    const out = await publishRun(publishInput([result(1, 1)]), depsFor(f.client));

    expect(out.reason).toBe('duplicate');
    expect(f.count('createPage')).toBe(1);
    expect(f.count('uploadAttachment')).toBe(0);
  });
});

describe('Phase 9 Requirement 15.4: cek judul sebelum persetujuan', () => {
  it('judul sudah ada: existing dengan pageId dan pageUrl, tanpa membuat halaman', async () => {
    const f = fakeClient({ search: okR({ id: 'OLD9', spaceKey: 'MOA' }) });
    const r = await checkScTitleFree({ projectTitle: TITLE, folderUrl: FOLDER }, depsFor(f.client));
    expect(r).toEqual({
      ok: true,
      existing: true,
      pageId: 'OLD9',
      pageUrl: 'https://confluence.bri.co.id/pages/viewpage.action?pageId=OLD9',
    });
    expect(f.count('createPage')).toBe(0);
  });

  it('createScSkeleton: judul ada menghasilkan existing, bentrok create lalu ketemu menghasilkan existing, tidak ketemu duplicate', async () => {
    const taken = { ok: false, error: { kind: 'http', status: 400, duplicateTitle: true }, message: 'duplikat' } as const;
    const input = { projectTitle: TITLE, folderUrl: FOLDER, testCases: [tc(1)] };

    const present = fakeClient({ search: okR({ id: 'OLD9', spaceKey: 'MOA' }) });
    expect(await createScSkeleton(input, depsFor(present.client))).toMatchObject({
      ok: true,
      existing: true,
      pageId: 'OLD9',
    });
    expect(present.count('createPage')).toBe(0);

    const race = fakeClient({ searchSeq: [okR(null), okR({ id: 'RACE7', spaceKey: 'MOA' })], create: taken });
    expect(await createScSkeleton(input, depsFor(race.client))).toMatchObject({
      ok: true,
      existing: true,
      pageId: 'RACE7',
    });
    expect(race.count('createPage')).toBe(1);
    expect(race.count('findPageByTitle')).toBe(2);

    const gone = fakeClient({ search: okR(null), create: taken });
    expect(await createScSkeleton(input, depsFor(gone.client))).toMatchObject({ ok: false, reason: 'duplicate' });
    expect(gone.count('createPage')).toBe(1);
    expect(gone.count('findPageByTitle')).toBe(2);
  });

  it('judul belum ada: ok true', async () => {
    const f = fakeClient();
    const r = await checkScTitleFree({ projectTitle: TITLE, folderUrl: FOLDER }, depsFor(f.client));
    expect(r).toEqual({ ok: true });
  });

  it('pencarian gagal: ok false dengan alasan searchFailed, tanpa membuat halaman', async () => {
    const f = fakeClient({ search: netErr() });
    const r = await checkScTitleFree({ projectTitle: TITLE, folderUrl: FOLDER }, depsFor(f.client));
    expect(r).toMatchObject({ ok: false, reason: 'searchFailed' });
    expect(f.count('createPage')).toBe(0);
  });

  it('tanpa link folder tidak ada tujuan SC: ok true tanpa panggilan ke Confluence', async () => {
    const f = fakeClient();
    const r = await checkScTitleFree({ projectTitle: TITLE, folderUrl: null }, depsFor(f.client));
    expect(r).toEqual({ ok: true });
    expect(f.calls).toHaveLength(0);
  });
});

describe('Phase 9 Requirement 15.7 dan 15.10: kirim evidence per TC', () => {
  /** Halaman SC hanya memuat TC 1 dan 2. Kiriman memuat TC 1 sampai 3 sehingga TC 3 tidak ditemukan. */
  function pageWithTc1And2(): string {
    return buildConfluenceStorageBody({
      run: runOf([result(1, 0), result(2, 0)]),
      testCases: [tc(1), tc(2)],
      deviceLabels: LABELS,
    });
  }

  // Sejak task 32.2 halaman tujuan selalu project.scPage.pageId. Pencarian judul tidak lagi dipakai
  // oleh sendTcEvidence, sehingga default tes memakai PAGE9 dan fake tidak menjawab pencarian judul.
  function sendInput(overrides: Partial<TcEvidenceInput> = {}): TcEvidenceInput {
    return {
      results: [result(1, 1), result(2, 1), result(3, 1)],
      testCases: [tc(1), tc(2), tc(3)],
      projectTitle: TITLE,
      folderUrl: FOLDER,
      pageId: 'PAGE9',
      testCaseNos: [1, 2, 3],
      ...overrides,
    };
  }

  it('mengirim hanya TC yang cocok ke halaman pageId, tanpa pencarian judul', async () => {
    const f = fakeClient({ body: okR(pageWithTc1And2()) });
    const out = await sendTcEvidence(sendInput(), depsFor(f.client));

    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.pageId).toBe('PAGE9');
    expect(out.items.map((i) => [i.testCaseNo, i.status])).toEqual([
      [1, 'sent'],
      [2, 'sent'],
      [3, 'not_found'],
    ]);
    // Evidence hanya untuk TC 1 dan 2, semuanya ke halaman PAGE9.
    const uploaded = f.uploads();
    expect(uploaded.map(([, name]) => name)).toEqual(['TC01_Huawei_1.jpg', 'TC02_Huawei_1.jpg']);
    expect(uploaded.every(([pageId]) => pageId === 'PAGE9')).toBe(true);
    expect(f.calls.find((c) => c.method === 'getPageBody')?.args).toEqual(['PAGE9']);
    expect(f.count('findPageByTitle')).toBe(0);
    expect(f.count('createPage')).toBe(0);
  });

  it('pageId yang sudah diketahui dipakai langsung tanpa pencarian judul', async () => {
    const f = fakeClient({ body: okR(pageWithTc1And2()) });
    const out = await sendTcEvidence(sendInput({ pageId: 'KNOWN7', testCaseNos: [1] }), depsFor(f.client));

    expect(out.ok).toBe(true);
    expect(f.count('findPageByTitle')).toBe(0);
    expect(f.calls.find((c) => c.method === 'getPageBody')?.args).toEqual(['KNOWN7']);
    expect(f.uploads()).toEqual([['KNOWN7', 'TC01_Huawei_1.jpg']]);
  });

  it('TC yang tidak cocok dilaporkan dan tidak diunggah, TC lain tetap terkirim', async () => {
    const f = fakeClient({ body: okR(pageWithTc1And2()) });
    const out = await sendTcEvidence(sendInput({ testCaseNos: [3, 2] }), depsFor(f.client));

    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.items).toEqual([
      { testCaseNo: 2, status: 'sent', failures: [] },
      { testCaseNo: 3, status: 'not_found', failures: [] },
    ]);
    expect(f.uploads().map(([, name]) => name)).toEqual(['TC02_Huawei_1.jpg']);
  });

  // Perilaku berubah (task 32.2): tanpa pageId, sendTcEvidence berhenti sebelum memanggil Confluence.
  // Sebelumnya halaman dicari lewat judul, dan halaman yang tidak ada dilaporkan sebagai pageMissing.
  it('project tanpa pageId (belum disetujui atau data lama): pageMissing tanpa panggilan apa pun, tidak membuat halaman', async () => {
    const f = fakeClient({ body: okR(pageWithTc1And2()) });
    const out = await sendTcEvidence(sendInput({ pageId: undefined }), depsFor(f.client));
    expect(out).toMatchObject({ ok: false, reason: 'pageMissing' });
    expect(f.calls).toHaveLength(0);
    expect(f.count('createPage')).toBe(0);
    expect(f.count('uploadAttachment')).toBe(0);
  });

  // Perilaku berubah (task 32.2): pencarian judul sudah tidak dipakai. Kegagalan yang diuji sekarang
  // adalah gagal membaca halaman tujuan.
  it('gagal membaca halaman tujuan karena jaringan: searchFailed dan tidak ada unggahan', async () => {
    const f = fakeClient({ body: netErr() });
    const out = await sendTcEvidence(sendInput(), depsFor(f.client));
    expect(out).toMatchObject({ ok: false, reason: 'searchFailed' });
    expect(f.count('uploadAttachment')).toBe(0);
    expect(f.count('updatePageBody')).toBe(0);
  });

  it('tanpa konflik versi: satu kali tulis dan body tidak dibaca ulang', async () => {
    const f = fakeClient({ body: okR(pageWithTc1And2()) });
    const out = await sendTcEvidence(sendInput({ testCaseNos: [1] }), depsFor(f.client));
    expect(out).toMatchObject({ ok: true });
    expect(out.ok && out.pageError).toBeUndefined();
    expect(f.count('updatePageBody')).toBe(1);
    expect(f.count('getPageBody')).toBe(1);
  });

  it('konflik versi sekali: body dibaca ulang, update diterapkan pada body terbaru, lampiran tidak diunggah ulang', async () => {
    const fresh = pageWithTc1And2() + '<p>EDIT-ORANG-LAIN</p>';
    const f = fakeClient({
      bodySeq: [okR(pageWithTc1And2()), okR(fresh)],
      updateSeq: [CONFLICT, okR(null)],
    });
    const out = await sendTcEvidence(sendInput({ testCaseNos: [1] }), depsFor(f.client));

    expect(out).toMatchObject({ ok: true });
    expect(out.ok && out.pageError).toBeUndefined();
    expect(f.count('getPageBody')).toBe(2);
    expect(f.count('updatePageBody')).toBe(2);
    const writes = f.calls.filter((c) => c.method === 'updatePageBody').map((c) => c.args[1] as string);
    expect(writes[0]).not.toContain('EDIT-ORANG-LAIN');
    expect(writes[1]).toContain('EDIT-ORANG-LAIN');
    expect(f.uploads()).toEqual([['PAGE9', 'TC01_Huawei_1.jpg']]);
  });

  it('konflik versi tiga kali: pageError setelah 3 kali tulis, evidence tetap terunggah satu kali', async () => {
    const f = fakeClient({ body: okR(pageWithTc1And2()), updateSeq: [CONFLICT] });
    const out = await sendTcEvidence(sendInput({ testCaseNos: [1] }), depsFor(f.client));

    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.pageError).toBe(CONFLICT.ok ? '' : CONFLICT.message);
    expect(out.items).toEqual([{ testCaseNo: 1, status: 'sent', failures: [] }]);
    expect(f.count('updatePageBody')).toBe(3);
    expect(f.count('getPageBody')).toBe(3);
    expect(f.count('uploadAttachment')).toBe(1);
  });

  it('galat selain konflik versi tidak diulang', async () => {
    const f = fakeClient({ body: okR(pageWithTc1And2()), updateSeq: [netErr()] });
    const out = await sendTcEvidence(sendInput({ testCaseNos: [1] }), depsFor(f.client));
    expect(out.ok && out.pageError).toBeTruthy();
    expect(f.count('updatePageBody')).toBe(1);
    expect(f.count('getPageBody')).toBe(1);
  });

  it('TC tanpa evidence dilaporkan no_evidence dan tidak memicu unggahan', async () => {
    const f = fakeClient({ body: okR(pageWithTc1And2()) });
    const out = await sendTcEvidence(sendInput({ results: [result(1, 0), result(2, 1)], testCaseNos: [1] }), depsFor(f.client));
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.items).toEqual([{ testCaseNo: 1, status: 'no_evidence', failures: [] }]);
    expect(f.count('uploadAttachment')).toBe(0);
  });
});
