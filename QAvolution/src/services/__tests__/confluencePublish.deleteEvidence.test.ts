// Phase 11 task 14.1 (Requirement 10.3, 10.4, 10.6): hapus evidence terkirim dari halaman SC.
// Memakai ConfluenceClient palsu berstatus (isi halaman dan lampiran), tanpa jaringan.
import type { ClientResult, ConfluenceClient, ConfluenceError } from '../confluence';
import { deleteScEvidence, MAX_PAGE_WRITE_ATTEMPTS } from '../confluencePublish';
import type { PublishDeps, ScEvidenceDeleteInput } from '../confluencePublish';
import { buildConfluenceStorageBody } from '../../utils/confluenceBody';
import type { AttachmentPlanItem } from '../../utils/confluenceBody';
import { applyTcUpdates } from '../../utils/confluenceTcUpdate';
import type { ScenarioTestCase } from '../../types/scenario';

const FOLDER = 'https://confluence.bri.co.id/spaces/MOA/pages/2230651492/SC+-+Fast+Onboarding';
const PAGE = 'PAGE11';
const LABELS = ['Android', 'iOS', 'Huawei'] as const;
const MINE = 'TC02_Android_1_90187245.jpg';
const MINE_2 = 'TC02_Android_2_90187245.jpg';
const MINE_3 = 'TC02_iOS_1_90187245.jpg';
const OTHER = 'TC02_Android_1_22223333.jpg';

function okR<T>(value: T): ClientResult<T> {
  return { ok: true, value };
}
function errR<T>(error: ConfluenceError, message: string): ClientResult<T> {
  return { ok: false, error, message };
}
const NET = <T>() => errR<T>({ kind: 'network' }, 'Tidak dapat terhubung ke Confluence');
const FORBIDDEN = <T>() =>
  errR<T>({ kind: 'http', status: 403, duplicateTitle: false }, 'Tidak punya izin menulis di space Confluence ini');
const CONFLICT = (): ClientResult<null> =>
  errR<null>({ kind: 'http', status: 409, duplicateTitle: false }, 'Versi halaman bentrok');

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
const TCS = [tc(1), tc(2), tc(3)];

function item(no: number, device: string, filename: string): AttachmentPlanItem {
  return { testCaseNo: no, evidenceId: filename, uri: 'file:///x', device, kind: 'image', filename, contentType: 'image/jpeg' };
}

function pageWith(position: number, names: [string, string][], testCases = TCS): string {
  const skeleton = buildConfluenceStorageBody({
    run: { results: testCases.map((t) => ({ scenarioTestCaseId: t.id, result: 'Pass', evidence: [] })) },
    testCases,
    deviceLabels: LABELS,
  });
  return applyTcUpdates(skeleton, [
    { position, result: null, attachments: names.map(([device, name]) => item(position, device, name)) },
  ]);
}

type Opts = {
  body: string;
  /** nama berkas -> id lampiran di halaman. */
  attachments?: Record<string, string>;
  bodyReadError?: boolean;
  findError?: (filename: string) => boolean;
  deleteError?: (id: string) => boolean;
  /** Hasil updatePageBody per panggilan (terakhir diulang). Bawaan: berhasil. */
  updateSeq?: ClientResult<null>[];
  /** Gagal findAttachment dengan hasil ini (menimpa findError). */
  findErrorResult?: ClientResult<{ id: string } | null>;
  deleteErrorResult?: ClientResult<null>;
};

function fake(opts: Opts) {
  let body = opts.body;
  const attachments = new Map(Object.entries(opts.attachments ?? {}));
  const log: string[] = [];
  const count = (m: string) => log.filter((l) => l.startsWith(m)).length;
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
      return okR({ id, spaceKey: 'MOA' });
    },
    async getPageBody() {
      log.push('getPageBody');
      return opts.bodyReadError ? NET<string>() : okR(body);
    },
    async findPageByTitle() {
      return okR(null);
    },
    async createPage() {
      log.push('createPage');
      return okR({ id: 'NEW', url: 'u' });
    },
    async uploadAttachment() {
      log.push('uploadAttachment');
      return okR(null);
    },
    async findAttachment(_b, _a, pageId, filename) {
      log.push(`findAttachment ${pageId} ${filename}`);
      if (opts.findError?.(filename)) return opts.findErrorResult ?? NET<{ id: string } | null>();
      const id = attachments.get(filename);
      return okR(id === undefined ? null : { id });
    },
    async deleteAttachment(_b, _a, id) {
      log.push(`deleteAttachment ${id}`);
      if (opts.deleteError?.(id)) return opts.deleteErrorResult ?? FORBIDDEN<null>();
      for (const [name, att] of attachments) if (att === id) attachments.delete(name);
      return okR(null);
    },
    async updatePageBody(_b, _a, _pageId, storageBody) {
      const n = count('updatePageBody');
      log.push('updatePageBody');
      const seq = opts.updateSeq ?? [okR(null)];
      const r = seq[Math.min(n, seq.length - 1)];
      if (r.ok) body = storageBody;
      return r;
    },
  };
  return { client, log, count, body: () => body, attachments };
}

function depsFor(client: ConfluenceClient, over: Partial<PublishDeps> = {}): PublishDeps {
  return {
    client,
    allowedHostSuffixes: ['.bri.co.id'],
    deviceLabels: LABELS,
    session: { tokenId: 'SESS' },
    loadToken: async () => ({ token: 'pat-token' }),
    fileExists: async () => true,
    save: () => undefined,
    now: () => new Date('2025-03-04T05:06:07.000Z'),
    ...over,
  };
}

function inputOf(over: Partial<ScEvidenceDeleteInput> = {}): ScEvidenceDeleteInput {
  return { pageId: PAGE, folderUrl: FOLDER, testCaseNo: 2, testCases: TCS, filenames: [MINE], ...over };
}

const ref = (name: string) => `ri:filename="${name}"`;

describe('deleteScEvidence', () => {
  it('menghapus lampiran dan membuang referensinya; evidence user lain di halaman tidak terpengaruh', async () => {
    const f = fake({
      body: pageWith(2, [['Android', MINE], ['Android', OTHER]]),
      attachments: { [MINE]: 'att1', [OTHER]: 'att2' },
    });
    const out = await deleteScEvidence(inputOf(), depsFor(f.client));

    expect(out).toEqual({ ok: true, items: [{ filename: MINE, status: 'deleted' }] });
    expect(f.log).toContain('deleteAttachment att1');
    expect(f.log).not.toContain('deleteAttachment att2');
    expect(f.attachments.has(OTHER)).toBe(true);
    expect(f.body()).not.toContain(ref(MINE));
    expect(f.body()).toContain(ref(OTHER));
    expect(f.count('updatePageBody')).toBe(1);
  });

  it('referensi terakhir dibuang: baris Screen Capture kembali ke placeholder "-"', async () => {
    const f = fake({ body: pageWith(2, [['Android', MINE]]), attachments: { [MINE]: 'att1' } });
    const out = await deleteScEvidence(inputOf(), depsFor(f.client));
    expect(out.ok).toBe(true);
    expect(f.body()).toContain('<p>-</p>');
    expect(f.body()).not.toContain('<ac:image');
  });

  it('lampiran sudah tidak ada: dianggap berhasil (notFound), referensi tetap dibuang, tanpa deleteAttachment', async () => {
    const f = fake({ body: pageWith(2, [['Android', MINE]]), attachments: {} });
    const out = await deleteScEvidence(inputOf(), depsFor(f.client));

    expect(out).toEqual({ ok: true, items: [{ filename: MINE, status: 'notFound' }] });
    expect(f.count('deleteAttachment')).toBe(0);
    expect(f.body()).not.toContain(ref(MINE));
  });

  it('beberapa berkas sekaligus: status per berkas, satu kali tulis halaman', async () => {
    const f = fake({
      body: pageWith(2, [['Android', MINE], ['Android', MINE_2], ['iOS', MINE_3], ['Android', OTHER]]),
      attachments: { [MINE]: 'a1', [MINE_3]: 'a3', [OTHER]: 'a9' },
    });
    const out = await deleteScEvidence(inputOf({ filenames: [MINE, MINE_2, MINE_3, MINE] }), depsFor(f.client));

    expect(out).toEqual({
      ok: true,
      items: [
        { filename: MINE, status: 'deleted' },
        { filename: MINE_2, status: 'notFound' },
        { filename: MINE_3, status: 'deleted' },
      ],
    });
    expect(f.count('updatePageBody')).toBe(1);
    for (const n of [MINE, MINE_2, MINE_3]) expect(f.body()).not.toContain(ref(n));
    expect(f.body()).toContain(ref(OTHER));
  });

  it('gagal jaringan saat mencari lampiran: ok:false, halaman tidak diubah, tidak ada yang dihapus', async () => {
    const original = pageWith(2, [['Android', MINE]]);
    const f = fake({ body: original, attachments: { [MINE]: 'att1' }, findError: () => true });
    const out = await deleteScEvidence(inputOf(), depsFor(f.client));

    expect(out).toMatchObject({ ok: false, reason: 'failed', message: expect.stringContaining('Confluence') });
    expect(f.count('deleteAttachment')).toBe(0);
    expect(f.count('updatePageBody')).toBe(0);
    expect(f.body()).toBe(original);
  });

  it('gagal izin (403) saat menghapus: ok:false dan halaman tidak diubah', async () => {
    const original = pageWith(2, [['Android', MINE]]);
    const f = fake({ body: original, attachments: { [MINE]: 'att1' }, deleteError: () => true });
    const out = await deleteScEvidence(inputOf(), depsFor(f.client));

    expect(out).toMatchObject({ ok: false, reason: 'failed', message: 'Tidak punya izin menulis di space Confluence ini' });
    expect(f.count('updatePageBody')).toBe(0);
    expect(f.body()).toBe(original);
    expect(f.attachments.has(MINE)).toBe(true);
  });

  it('berkas kedua gagal: ok:false, referensi hanya dibuang untuk berkas yang sudah terhapus', async () => {
    const f = fake({
      body: pageWith(2, [['Android', MINE], ['Android', MINE_2]]),
      attachments: { [MINE]: 'a1', [MINE_2]: 'a2' },
      deleteError: (id) => id === 'a2',
    });
    const out = await deleteScEvidence(inputOf({ filenames: [MINE, MINE_2] }), depsFor(f.client));

    expect(out).toMatchObject({ ok: false, reason: 'failed', items: [{ filename: MINE, status: 'deleted' }] });
    expect(f.body()).not.toContain(ref(MINE));
    expect(f.body()).toContain(ref(MINE_2));
  });

  it('konflik versi sekali: baca ulang body, terapkan ulang, lalu sukses', async () => {
    const f = fake({
      body: pageWith(2, [['Android', MINE]]),
      attachments: { [MINE]: 'att1' },
      updateSeq: [CONFLICT(), okR(null)],
    });
    const out = await deleteScEvidence(inputOf(), depsFor(f.client));

    expect(out).toEqual({ ok: true, items: [{ filename: MINE, status: 'deleted' }] });
    expect(f.count('updatePageBody')).toBe(2);
    expect(f.count('getPageBody')).toBe(2);
    expect(f.body()).not.toContain(ref(MINE));
  });

  it(`konflik versi ${MAX_PAGE_WRITE_ATTEMPTS} kali: berhenti dan melapor pageError; lampiran tetap terhapus`, async () => {
    const f = fake({
      body: pageWith(2, [['Android', MINE]]),
      attachments: { [MINE]: 'att1' },
      updateSeq: [CONFLICT()],
    });
    const out = await deleteScEvidence(inputOf(), depsFor(f.client));

    expect(out).toMatchObject({ ok: true, items: [{ filename: MINE, status: 'deleted' }], pageError: 'Versi halaman bentrok' });
    expect(f.count('updatePageBody')).toBe(MAX_PAGE_WRITE_ATTEMPTS);
    expect(f.attachments.has(MINE)).toBe(false);
  });

  it('gagal menulis halaman (403): pageError terisi, bukan throw', async () => {
    const f = fake({
      body: pageWith(2, [['Android', MINE]]),
      attachments: { [MINE]: 'att1' },
      updateSeq: [FORBIDDEN<null>()],
    });
    const out = await deleteScEvidence(inputOf(), depsFor(f.client));
    expect(out).toMatchObject({ ok: true, pageError: 'Tidak punya izin menulis di space Confluence ini' });
    expect(f.count('updatePageBody')).toBe(1);
  });

  it('TC tidak ditemukan di halaman: lampiran tetap dihapus, tanpa edit body, dilaporkan sectionNotFound', async () => {
    const original = pageWith(1, [['Android', 'TC01_Android_1_90187245.jpg']], [tc(1)]);
    const f = fake({ body: original, attachments: { [MINE]: 'att1' } });
    const out = await deleteScEvidence(inputOf(), depsFor(f.client));

    expect(out).toEqual({ ok: true, items: [{ filename: MINE, status: 'deleted' }], sectionNotFound: true });
    expect(f.count('updatePageBody')).toBe(0);
    expect(f.body()).toBe(original);
  });

  it('body halaman tidak terbaca: searchFailed dan tidak ada yang dihapus', async () => {
    const f = fake({ body: '', attachments: { [MINE]: 'att1' }, bodyReadError: true });
    const out = await deleteScEvidence(inputOf(), depsFor(f.client));
    expect(out).toMatchObject({ ok: false, reason: 'searchFailed' });
    expect(f.count('findAttachment')).toBe(0);
    expect(f.count('deleteAttachment')).toBe(0);
  });

  it('tanpa pageId: pageMissing tanpa panggilan; tanpa folder atau PAT: config', async () => {
    const f = fake({ body: pageWith(2, [['Android', MINE]]), attachments: { [MINE]: 'att1' } });
    expect(await deleteScEvidence(inputOf({ pageId: null }), depsFor(f.client))).toMatchObject({
      ok: false,
      reason: 'pageMissing',
    });
    expect(await deleteScEvidence(inputOf({ folderUrl: null }), depsFor(f.client))).toMatchObject({
      ok: false,
      reason: 'config',
    });
    expect(
      await deleteScEvidence(inputOf(), depsFor(f.client, { loadToken: async () => null })),
    ).toMatchObject({ ok: false, reason: 'config' });
    expect(f.log).toEqual([]);
  });

  it('daftar berkas kosong: berhasil tanpa panggilan jaringan', async () => {
    const f = fake({ body: pageWith(2, [['Android', MINE]]) });
    expect(await deleteScEvidence(inputOf({ filenames: [] }), depsFor(f.client))).toEqual({ ok: true, items: [] });
    expect(f.log).toEqual([]);
  });

  it('tidak pernah throw saat klien melempar', async () => {
    const f = fake({ body: pageWith(2, [['Android', MINE]]), attachments: { [MINE]: 'att1' } });
    const throwing: ConfluenceClient = {
      ...f.client,
      async findAttachment() {
        throw new Error('boom');
      },
    };
    expect(await deleteScEvidence(inputOf(), depsFor(throwing))).toMatchObject({ ok: false, reason: 'failed' });
  });
});
