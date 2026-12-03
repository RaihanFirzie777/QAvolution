// Unggah lampiran Confluence lewat klien asli dengan fetch dan port unggah palsu. Menguji sukses, tiap jenis
// kegagalan (network, timeout, permission, file_missing, server_response), dan Kirim ulang.
import { CONFLUENCE_MESSAGES, createConfluenceClient } from '../confluence';
import type { FetchLike, UploadLike, UploadRequest, UploadResponse } from '../confluence';
import {
  ATTACH_LOG_PREFIX,
  PUBLISH_MESSAGES,
  attachmentFailureOf,
  describeAttachmentFailure,
  publishRun,
  retryPublish,
} from '../confluencePublish';
import type { PublishDeps, PublishInput } from '../confluencePublish';
import { attachmentPlan } from '../../utils/confluenceBody';
import type { ProjectRun, ScenarioTestCase } from '../../types/scenario';

const BASE = 'https://confluence.bri.co.id';
const FOLDER_ID = '2230651492';
const FOLDER = `${BASE}/spaces/MOA/pages/${FOLDER_ID}/SC+-+Folder`;
const TIMEOUTS = { requestMs: 20_000, videoUploadMs: 5_000, imageUploadMs: 5_000 };

type Step = { status: number; body?: unknown } | 'throw' | 'hang';

type Call = { method: string; path: string; headers: Record<string, string> };

function jsonReply(status: number, body: unknown): Response {
  const text = JSON.stringify(body);
  return {
    status,
    url: '',
    type: 'default',
    headers: { get: (k: string) => (k.toLowerCase() === 'content-type' ? 'application/json' : null) },
    text: async () => text,
  } as unknown as Response;
}

const OK: Step = { status: 200, body: { results: [{ id: 'ATT' }] } };

/** Fetch palsu: halaman folder, pencarian judul, pembuatan halaman, dan unggah lampiran sesuai skrip. */
function fakeConfluence(attachment: (n: number) => Step) {
  const calls: Call[] = [];
  let attachmentCalls = 0;
  const fetchImpl: FetchLike = async (url, init) => {
    const u = new URL(url);
    const method = init?.method ?? 'GET';
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ method, path: u.pathname, headers });
    if (u.pathname === '/rest/api/user/current') {
      return jsonReply(200, { username: 'tester', displayName: 'Tester' });
    }
    if (u.pathname === `/rest/api/content/${FOLDER_ID}`) {
      return jsonReply(200, { id: FOLDER_ID, space: { key: 'MOA' } });
    }
    if (u.pathname === '/rest/api/content' && method === 'GET') return jsonReply(200, { results: [] });
    if (u.pathname === '/rest/api/content' && method === 'POST') {
      return jsonReply(200, { id: 'P1', _links: { base: BASE, webui: '/x/P1' } });
    }
    throw new Error(`unexpected ${method} ${u.pathname}`);
  };
  const uploads: UploadRequest[] = [];
  const uploadImpl: UploadLike = async (req) => {
    const u = new URL(req.url);
    calls.push({ method: 'POST', path: u.pathname, headers: req.headers });
    uploads.push(req);
    attachmentCalls += 1;
    const step = attachment(attachmentCalls);
    if (step === 'throw') throw new Error('Network request failed');
    if (step === 'hang') return new Promise<UploadResponse>(() => undefined);
    return {
      status: step.status,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(step.body ?? { results: [{ id: 'ATT' }] }),
    };
  };
  return {
    fetchImpl,
    uploadImpl,
    uploads,
    calls,
    attachmentCount: () => attachmentCalls,
    creates: () => calls.filter((c) => c.method === 'POST' && c.path === '/rest/api/content').length,
  };
}

function makeRun(): { run: ProjectRun; testCases: ScenarioTestCase[] } {
  const testCases: ScenarioTestCase[] = [
    {
      id: 'tc0',
      projectId: 'PRJ1',
      functionName: 'Fungsi',
      name: 'Skenario 1',
      testData: '',
      steps: ['Langkah'],
      expectedResult: 'Berhasil',
      order: 1,
    },
  ];
  const run: ProjectRun = {
    id: 'RUN1',
    projectId: 'PRJ1',
    title: 'Judul',
    productId: 'brimo',
    finishedAt: '2025-03-04T05:00:00.000Z',
    confirmedAt: '2025-03-04T05:01:00.000Z',
    testerPersonalNumber: '12345',
    testerDisplayName: null,
    results: [
      {
        scenarioTestCaseId: 'tc0',
        result: 'Pass',
        evidence: [
          {
            id: 'E0',
            testCaseId: 'tc0',
            type: 'image',
            uri: 'file:///evidence/e0.jpg',
            device: 'Huawei',
            capturedAt: '2025-03-04T05:00:00.000Z',
          },
          {
            id: 'E1',
            testCaseId: 'tc0',
            type: 'video',
            uri: 'file:///evidence/e1.mp4',
            device: 'Android',
            capturedAt: '2025-03-04T05:00:30.000Z',
          },
        ],
      },
    ],
    pass: 1,
    fail: 0,
    blocked: 0,
    total: 1,
    confluence: { status: 'not_sent' },
  };
  return { run, testCases };
}

function makeInput(run: ProjectRun, testCases: ScenarioTestCase[]): PublishInput {
  return { run, testCases, projectTitle: 'Judul', folderUrl: FOLDER };
}

function makeDeps(
  fake: { fetchImpl: FetchLike; uploadImpl: UploadLike },
  extra: Partial<PublishDeps> = {},
  timeouts = TIMEOUTS,
): PublishDeps {
  return {
    client: createConfluenceClient({ allowedHostSuffixes: ['.bri.co.id'] }, fake.fetchImpl, timeouts, fake.uploadImpl),
    allowedHostSuffixes: ['.bri.co.id'],
    deviceLabels: ['Android', 'iOS', 'Huawei'],
    session: { tokenId: 'SESS' },
    loadToken: async () => ({ token: 'pat-fixture-token' }),
    fileExists: async () => true,
    save: () => undefined,
    now: () => new Date('2025-03-04T05:06:07.000Z'),
    ...extra,
  };
}

const names = (run: ProjectRun) => attachmentPlan(run).map((p) => p.filename);

describe('unggah lampiran Confluence dengan fetch palsu', () => {
  it('unggah sukses membuat satu halaman, mengunggah semua lampiran, dan berstatus sent', async () => {
    const { run, testCases } = makeRun();
    const f = fakeConfluence(() => OK);
    const out = await publishRun(makeInput(run, testCases), makeDeps(f));

    expect(out.confluence.status).toBe('sent');
    expect(out.confluence.pageId).toBe('P1');
    expect(out.confluence.publishedAt).toBe('2025-03-04T05:06:07.000Z');
    expect(out.confluence.failedAttachments).toBeUndefined();
    expect(out.confluence.lastError).toBeUndefined();
    expect(f.attachmentCount()).toBe(2);
    expect(f.creates()).toBe(1);

    const upload = f.calls.find((c) => c.path.endsWith('/child/attachment'));
    expect(upload?.path).toBe('/rest/api/content/P1/child/attachment');
    expect(upload?.headers['X-Atlassian-Token']).toBe('no-check');
    expect(upload?.headers['Content-Type']).toBeUndefined();
    expect(upload?.headers.Authorization).toBe('Bearer pat-fixture-token');
    expect(upload?.headers.Cookie).toBeUndefined();
    // Port unggah menerima nama berkas Confluence (bukan nama lokal), field 'file', dan URI lokal.
    expect(f.uploads.map((u) => [u.fieldName, u.filename, u.fileUri, u.mimeType])).toEqual([
      ['file', names(run)[0], 'file:///evidence/e0.jpg', 'image/jpeg'],
      ['file', names(run)[1], 'file:///evidence/e1.mp4', 'video/mp4'],
    ]);
  });

  it('exception transport dicatat di console.warn dengan nama dan pesan asli, tanpa token atau URI', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const { run, testCases } = makeRun();
      const f = fakeConfluence((n) => (n === 1 ? 'throw' : OK));
      await publishRun(makeInput(run, testCases), makeDeps(f));
      const line = warn.mock.calls.map((c) => String(c[0])).find((l) => l.includes('request error'));
      expect(line).toBeDefined();
      expect(line).toContain('[confluence-attach]');
      expect(line).toContain('name=Error');
      expect(line).toContain('Network request failed');
      expect(line).not.toContain('pat-fixture-token');
      expect(line).not.toContain('file:///');
    } finally {
      warn.mockRestore();
    }
  });

  it('401 pada unggah dengan token menjadi permission', async () => {
    const { run, testCases } = makeRun();
    const f = fakeConfluence((n) => (n === 1 ? { status: 401 } : OK));
    const out = await publishRun(makeInput(run, testCases), makeDeps(f));
    expect(out.attachmentFailures?.[0]).toMatchObject({ kind: 'permission', code: 'ATTACH_PERMISSION' });
  });

  it('kegagalan jaringan (fetch melempar) menjadi network dan pesan menyebut nama berkas', async () => {
    const { run, testCases } = makeRun();
    const f = fakeConfluence((n) => (n === 1 ? 'throw' : OK));
    const out = await publishRun(makeInput(run, testCases), makeDeps(f));
    const [first] = names(run);

    expect(out.confluence.status).toBe('partial');
    expect(out.confluence.pageId).toBe('P1');
    expect(out.confluence.failedAttachments).toEqual([first]);
    expect(out.confluence.lastError).toBe(
      `${PUBLISH_MESSAGES.attachmentsFailed(1)}: Lampiran ${first}: ${CONFLUENCE_MESSAGES.network}.`,
    );
  });

  it('timeout menjadi pesan timeout dengan nama berkas', async () => {
    const { run, testCases } = makeRun();
    const f = fakeConfluence((n) => (n === 1 ? 'hang' : OK));
    const out = await publishRun(
      makeInput(run, testCases),
      makeDeps(f, {}, { requestMs: 20_000, videoUploadMs: 10, imageUploadMs: 10 }),
    );
    const [first] = names(run);

    expect(out.confluence.status).toBe('partial');
    expect(out.confluence.lastError).toBe(
      `${PUBLISH_MESSAGES.attachmentsFailed(1)}: Lampiran ${first}: ${PUBLISH_MESSAGES.uploadTimeout}.`,
    );
  });

  it('403 menjadi permission dengan kode status dan pesan dari klien, tanpa pesan jaringan', async () => {
    const { run, testCases } = makeRun();
    const f = fakeConfluence((n) => (n === 1 ? { status: 403 } : OK));
    const out = await publishRun(makeInput(run, testCases), makeDeps(f));
    const [first] = names(run);

    expect(out.confluence.status).toBe('partial');
    expect(out.confluence.lastError).toBe(
      `${PUBLISH_MESSAGES.attachmentsFailed(1)}: Lampiran ${first}: Confluence menolak akses (HTTP 403). ${CONFLUENCE_MESSAGES.forbidden}`,
    );
    expect(out.confluence.lastError).not.toContain(CONFLUENCE_MESSAGES.network);
  });

  it('berkas yang tidak ada menjadi file_missing dan tidak memanggil unggah untuknya', async () => {
    const { run, testCases } = makeRun();
    const f = fakeConfluence(() => OK);
    const out = await publishRun(
      makeInput(run, testCases),
      makeDeps(f, { fileExists: async (uri) => uri !== 'file:///evidence/e0.jpg' }),
    );
    const [first] = names(run);

    expect(out.confluence.status).toBe('partial');
    expect(out.confluence.failedAttachments).toEqual([first]);
    expect(out.confluence.lastError).toBe(
      `${PUBLISH_MESSAGES.attachmentsFailed(1)}: Lampiran ${first}: berkas evidence tidak ditemukan. Tambahkan ulang evidence di layar run.`,
    );
    expect(f.attachmentCount()).toBe(1);
  });

  it('respons 413 dari server menjadi server_response dengan status', async () => {
    const { run, testCases } = makeRun();
    const f = fakeConfluence((n) => (n === 1 ? { status: 413 } : OK));
    const out = await publishRun(makeInput(run, testCases), makeDeps(f));
    const [first] = names(run);

    expect(out.confluence.status).toBe('partial');
    expect(out.confluence.lastError).toContain(`Lampiran ${first}: Confluence merespons HTTP 413.`);
    expect(out.confluence.lastError).not.toContain(CONFLUENCE_MESSAGES.network);
  });

  it('Kirim ulang memakai pageId yang ada dan hanya mengunggah lampiran yang gagal', async () => {
    const { run, testCases } = makeRun();
    const first = fakeConfluence((n) => (n === 2 ? 'throw' : OK));
    const firstOut = await publishRun(makeInput(run, testCases), makeDeps(first));
    expect(firstOut.confluence.status).toBe('partial');
    expect(first.creates()).toBe(1);

    const retryRun: ProjectRun = { ...run, confluence: firstOut.confluence };
    const second = fakeConfluence(() => OK);
    const out = await retryPublish(makeInput(retryRun, testCases), makeDeps(second));

    expect(out.confluence.status).toBe('sent');
    expect(out.confluence.pageId).toBe('P1');
    expect(out.confluence.failedAttachments).toBeUndefined();
    expect(second.attachmentCount()).toBe(1);
    expect(second.creates()).toBe(0);
    const upload = second.calls.find((c) => c.path.endsWith('/child/attachment'));
    expect(upload?.path).toBe('/rest/api/content/P1/child/attachment');
  });

  it('kesalahan tak terduga di tengah publikasi tidak disebut sebagai jaringan', async () => {
    const { run, testCases } = makeRun();
    const f = fakeConfluence(() => OK);
    const out = await publishRun(
      makeInput(run, testCases),
      makeDeps(f, {
        save: () => {
          throw new Error('penyimpanan gagal');
        },
      }),
    );

    expect(out.confluence.status).toBe('partial');
    expect(out.confluence.lastError).toBe(PUBLISH_MESSAGES.unexpected);
    expect(out.confluence.lastError).not.toContain(CONFLUENCE_MESSAGES.network);
  });
});

describe('describeAttachmentFailure dan attachmentFailureOf', () => {
  it('setiap jenis memakai kode tetap dan menyebut nama berkas', () => {
    const file = 'TC01_Huawei_1.jpg';
    expect(describeAttachmentFailure(file, { kind: 'network' })).toEqual({
      code: 'ATTACH_NETWORK',
      message: `Lampiran ${file}: ${CONFLUENCE_MESSAGES.network}.`,
    });
    expect(describeAttachmentFailure(file, { kind: 'timeout' }).code).toBe('ATTACH_TIMEOUT');
    expect(describeAttachmentFailure(file, { kind: 'permission', status: 401 }).code).toBe('ATTACH_PERMISSION');
    expect(describeAttachmentFailure(file, { kind: 'file_missing' }).code).toBe('ATTACH_FILE_MISSING');
    expect(describeAttachmentFailure(file, { kind: 'server_response', status: 500 }).code).toBe('ATTACH_SERVER');
    for (const kind of ['timeout', 'permission', 'file_missing', 'server_response'] as const) {
      const { message } = describeAttachmentFailure(file, { kind, status: 500 });
      expect(message).toContain(file);
      expect(message).not.toContain('Tidak dapat terhubung');
    }
  });

  it('memetakan error klien ke jenis yang benar', () => {
    expect(attachmentFailureOf({ kind: 'network' }, 'x').kind).toBe('network');
    expect(attachmentFailureOf({ kind: 'timeout' }, 'x').kind).toBe('timeout');
    expect(attachmentFailureOf({ kind: 'http', status: 401, duplicateTitle: false }, 'x').kind).toBe('permission');
    expect(attachmentFailureOf({ kind: 'sso_rejected' }, 'x').kind).toBe('permission');
    expect(attachmentFailureOf({ kind: 'http', status: 503, duplicateTitle: false }, 'x')).toEqual({
      kind: 'server_response',
      status: 503,
      serverMessage: 'x',
    });
    expect(attachmentFailureOf({ kind: 'bad_response' }, 'x').kind).toBe('server_response');
  });
});

describe('task 16.1: cek ukuran file, log [confluence-attach], dan rincian kegagalan', () => {
  let warn: jest.SpyInstance;
  beforeEach(() => {
    warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    warn.mockRestore();
  });

  const SIZES: Record<string, number | null> = {
    'file:///evidence/e0.jpg': 614_400,
    'file:///evidence/e1.mp4': 2_048_000,
  };
  const attachLines = () =>
    warn.mock.calls.map((c) => String(c[0])).filter((l) => l.startsWith(ATTACH_LOG_PREFIX));

  it('file 0 byte tidak diunggah, dicatat file_missing dengan pesan file kosong, dan dilog', async () => {
    const { run, testCases } = makeRun();
    const f = fakeConfluence(() => OK);
    const out = await publishRun(
      makeInput(run, testCases),
      makeDeps(f, {
        fileSize: async (uri) => (uri === 'file:///evidence/e0.jpg' ? 0 : SIZES[uri] ?? null),
      }),
    );
    const [first] = names(run);

    expect(f.attachmentCount()).toBe(1); // hanya video; foto 0 byte tidak dikirim
    expect(out.confluence.status).toBe('partial');
    expect(out.confluence.failedAttachments).toEqual([first]);
    expect(out.confluence.lastError).toBe(
      `${PUBLISH_MESSAGES.attachmentsFailed(1)}: File evidence kosong: ${first}`,
    );
    expect(out.attachmentFailures).toEqual([
      { filename: first, kind: 'file_missing', code: 'ATTACH_FILE_MISSING', empty: true },
    ]);
    expect(attachLines()).toEqual([
      `${ATTACH_LOG_PREFIX} upload failed file=${first} sizeBytes=0 contentType=image/jpeg kind=file_missing(empty) code=ATTACH_FILE_MISSING`,
    ]);
  });

  it('file normal diunggah, status sent, tanpa rincian kegagalan dan tanpa log', async () => {
    const { run, testCases } = makeRun();
    const f = fakeConfluence(() => OK);
    const out = await publishRun(
      makeInput(run, testCases),
      makeDeps(f, { fileSize: async (uri) => SIZES[uri] ?? null }),
    );

    expect(out.confluence.status).toBe('sent');
    expect(f.attachmentCount()).toBe(2);
    expect(out.attachmentFailures).toBeUndefined();
    expect(attachLines()).toEqual([]);
  });

  it('ukuran yang tidak bisa dibaca tetap diunggah; kegagalan dilog dengan sizeBytes=unknown', async () => {
    const { run, testCases } = makeRun();
    const f = fakeConfluence((n) => (n === 1 ? { status: 415 } : OK));
    const out = await publishRun(
      makeInput(run, testCases),
      makeDeps(f, {
        fileSize: async () => {
          throw new Error('getInfoAsync gagal');
        },
      }),
    );
    const [first] = names(run);

    expect(f.attachmentCount()).toBe(2);
    expect(out.confluence.status).toBe('partial');
    expect(attachLines()).toEqual([
      `${ATTACH_LOG_PREFIX} upload failed file=${first} sizeBytes=unknown contentType=image/jpeg kind=server_response code=ATTACH_SERVER status=415`,
    ]);
  });

  it('kegagalan server 400 dilog dengan status, ukuran, dan tipe konten; kartu mendapat rincian', async () => {
    const { run, testCases } = makeRun();
    const f = fakeConfluence((n) => (n === 2 ? { status: 400 } : OK));
    const out = await publishRun(
      makeInput(run, testCases),
      makeDeps(f, { fileSize: async (uri) => SIZES[uri] ?? null }),
    );
    const second = names(run)[1];

    expect(out.confluence.status).toBe('partial');
    expect(out.confluence.failedAttachments).toEqual([second]);
    expect(out.confluence.lastError).toContain(`Lampiran ${second}: Confluence merespons HTTP 400.`);
    expect(out.attachmentFailures).toEqual([
      { filename: second, kind: 'server_response', code: 'ATTACH_SERVER', status: 400 },
    ]);
    expect(warn).toHaveBeenCalledWith(
      `${ATTACH_LOG_PREFIX} upload failed file=${second} sizeBytes=2048000 contentType=video/mp4 kind=server_response code=ATTACH_SERVER status=400`,
    );
    // Log tidak membocorkan token atau URI berkas.
    for (const line of attachLines()) {
      expect(line).not.toContain('pat-fixture-token');
      expect(line).not.toContain('file:///');
    }
  });

  it('respons HTML pada unggah menjadi server_response dengan status di log', async () => {
    const { run, testCases } = makeRun();
    const base = fakeConfluence(() => OK);
    const html = {
      fetchImpl: base.fetchImpl,
      uploadImpl: (async () => ({
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
        body: '<html/>',
      })) as UploadLike,
    };
    const out = await publishRun(makeInput(run, testCases), makeDeps(html));
    const [first, second] = names(run);

    expect(out.attachmentFailures?.map((d) => [d.filename, d.kind, d.status])).toEqual([
      [first, 'server_response', 200],
      [second, 'server_response', 200],
    ]);
    expect(attachLines()[0]).toContain('kind=server_response code=ATTACH_SERVER status=200');
  });

  it('Kirim ulang juga mengecek ukuran dan melog kegagalan', async () => {
    const { run, testCases } = makeRun();
    const [first] = names(run);
    const retryRun: ProjectRun = {
      ...run,
      confluence: { status: 'partial', pageId: 'P1', pageUrl: `${BASE}/x/P1`, failedAttachments: [first] },
    };
    const f = fakeConfluence(() => OK);
    const out = await retryPublish(
      makeInput(retryRun, testCases),
      makeDeps(f, { fileSize: async () => 0 }),
    );

    expect(f.attachmentCount()).toBe(0);
    expect(f.creates()).toBe(0);
    expect(out.confluence.status).toBe('partial');
    expect(out.confluence.lastError).toBe(`${PUBLISH_MESSAGES.attachmentsFailed(1)}: File evidence kosong: ${first}`);
    expect(attachLines()).toHaveLength(1);
  });
});
