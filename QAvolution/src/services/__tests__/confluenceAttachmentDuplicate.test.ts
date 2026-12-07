// Lampiran dengan nama yang sudah ada di halaman Confluence (Requirement 53). Memakai klien asli dengan
// fetch dan port unggah palsu. Nama yang sudah ada dianggap terunggah; kegagalan sungguhan tetap error
// dan menyebut nama berkas.
import { createConfluenceClient } from '../confluence';
import type { FetchLike, UploadLike, UploadRequest } from '../confluence';
import { PUBLISH_MESSAGES, retryPublish } from '../confluencePublish';
import type { PublishDeps, PublishInput } from '../confluencePublish';
import { attachmentPlan } from '../../utils/confluenceBody';
import type { ProjectRun, ScenarioTestCase } from '../../types/scenario';

const BASE = 'https://confluence.bri.co.id';
const FOLDER = `${BASE}/spaces/MOA/pages/2230651492/SC+-+Folder`;
const TIMEOUTS = { requestMs: 5_000, videoUploadMs: 5_000, imageUploadMs: 5_000 };
const DUPLICATE_BODY = JSON.stringify({
  statusCode: 400,
  message: 'Cannot add a new attachment with same file name as an existing attachment: TC01_Android_1.jpg',
  reason: 'Bad Request',
});

/** Fetch palsu hanya untuk cek koneksi. Kirim ulang tidak memanggil endpoint lain. */
const fetchImpl: FetchLike = async (url) => {
  if (new URL(url).pathname !== '/rest/api/user/current') throw new Error(`unexpected fetch ${url}`);
  const text = JSON.stringify({ username: 'tester', displayName: 'Tester' });
  return {
    status: 200,
    url: '',
    type: 'default',
    headers: { get: () => 'application/json' },
    text: async () => text,
  } as unknown as Response;
};

/** Port unggah palsu. Setiap unggahan dicatat dengan nama berkasnya dan dibalas dengan respons yang sama. */
function uploadPort(reply: { status: number; body?: string; throws?: boolean }) {
  const requests: UploadRequest[] = [];
  const impl: UploadLike = async (req) => {
    requests.push(req);
    if (reply.throws) throw new Error('Network request failed');
    return {
      status: reply.status,
      headers: { 'content-type': 'application/json' },
      body: reply.body ?? '{"results":[{"id":"ATT"}]}',
    };
  };
  return { impl, requests };
}

const TEST_CASES: ScenarioTestCase[] = [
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

/** Run dengan satu foto Android. Halaman sudah dibuat (P1) dan foto itu tercatat gagal, jadi Kirim ulang mengunggahnya lagi. */
function partialRun(): { run: ProjectRun; filename: string } {
  const base: ProjectRun = {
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
            device: 'Android',
            capturedAt: '2025-03-04T05:00:00.000Z',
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
  const [{ filename }] = attachmentPlan(base);
  return {
    filename,
    run: {
      ...base,
      confluence: {
        status: 'partial',
        pageId: 'P1',
        pageUrl: `${BASE}/x/P1`,
        failedAttachments: [filename],
      },
    },
  };
}

function depsWith(upload: UploadLike): PublishDeps {
  return {
    client: createConfluenceClient({ allowedHostSuffixes: ['.bri.co.id'] }, fetchImpl, TIMEOUTS, upload),
    allowedHostSuffixes: ['.bri.co.id'],
    deviceLabels: ['Android', 'iOS', 'Huawei'],
    session: null,
    loadToken: async () => ({ token: 'pat-fixture-token' }),
    fileExists: async () => true,
    save: () => undefined,
    now: () => new Date('2025-03-04T05:06:07.000Z'),
  };
}

function retry(run: ProjectRun, upload: UploadLike) {
  const input: PublishInput = { run, testCases: TEST_CASES, projectTitle: 'Judul', folderUrl: FOLDER };
  return retryPublish(input, depsWith(upload));
}

describe('lampiran dengan nama yang sudah ada di halaman (Requirement 53)', () => {
  it('unggah baru yang berhasil (HTTP 200) membuat status sent tanpa kegagalan', async () => {
    const { run, filename } = partialRun();
    const port = uploadPort({ status: 200 });
    const out = await retry(run, port.impl);

    expect(port.requests.map((r) => r.filename)).toEqual([filename]);
    expect(out.confluence.status).toBe('sent');
    expect(out.confluence.failedAttachments).toBeUndefined();
    expect(out.attachmentFailures).toBeUndefined();
  });

  it('nama yang sudah ada (HTTP 400 dengan pesan "same file name") dianggap terunggah, tanpa error', async () => {
    const { run } = partialRun();
    const port = uploadPort({ status: 400, body: DUPLICATE_BODY });
    const out = await retry(run, port.impl);

    expect(port.requests).toHaveLength(1);
    expect(out.confluence.status).toBe('sent');
    expect(out.confluence.lastError).toBeUndefined();
    expect(out.confluence.failedAttachments).toBeUndefined();
    expect(out.attachmentFailures).toBeUndefined();
    expect(out.message).toBe(PUBLISH_MESSAGES.sent);
  });

  it('nama yang sudah ada dengan HTTP 409 juga dianggap terunggah', async () => {
    const { run } = partialRun();
    const out = await retry(run, uploadPort({ status: 409, body: DUPLICATE_BODY }).impl);

    expect(out.confluence.status).toBe('sent');
    expect(out.attachmentFailures).toBeUndefined();
  });

  it('HTTP 400 lain (bukan soal nama duplikat) tetap error dan menyebut nama berkas', async () => {
    const { run, filename } = partialRun();
    const out = await retry(run, uploadPort({ status: 400, body: '{"message":"Invalid file type"}' }).impl);

    expect(out.confluence.status).toBe('partial');
    expect(out.confluence.failedAttachments).toEqual([filename]);
    expect(out.confluence.lastError).toContain(`Lampiran ${filename}: Confluence merespons HTTP 400.`);
    expect(out.attachmentFailures).toEqual([
      { filename, kind: 'server_response', code: 'ATTACH_SERVER', status: 400 },
    ]);
  });

  it('HTTP 403 tetap error permission dan menyebut nama berkas, meskipun pesan body berisi kata "already exists"', async () => {
    const { run, filename } = partialRun();
    const out = await retry(run, uploadPort({ status: 403, body: '{"message":"already exists"}' }).impl);

    expect(out.confluence.status).toBe('partial');
    expect(out.confluence.lastError).toContain(`Lampiran ${filename}: Confluence menolak akses (HTTP 403).`);
    expect(out.attachmentFailures?.[0]).toMatchObject({ filename, kind: 'permission', code: 'ATTACH_PERMISSION', status: 403 });
  });

  it('HTTP 500 tetap error server_response dan menyebut nama berkas', async () => {
    const { run, filename } = partialRun();
    const out = await retry(run, uploadPort({ status: 500 }).impl);

    expect(out.confluence.status).toBe('partial');
    expect(out.confluence.failedAttachments).toEqual([filename]);
    expect(out.attachmentFailures?.[0]).toMatchObject({ filename, kind: 'server_response', status: 500 });
  });

  it('jaringan putus tetap error network dan menyebut nama berkas', async () => {
    const { run, filename } = partialRun();
    const out = await retry(run, uploadPort({ status: 0, throws: true }).impl);

    expect(out.confluence.status).toBe('partial');
    expect(out.confluence.lastError).toContain(`Lampiran ${filename}:`);
    expect(out.attachmentFailures?.[0]).toMatchObject({ filename, kind: 'network', code: 'ATTACH_NETWORK' });
  });
});
