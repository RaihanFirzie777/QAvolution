// Percobaan ulang unggah lampiran dan alasan kegagalan di orkestrator publikasi (ConfluenceClient palsu).
import type { ClientResult, ConfluenceClient, ConfluenceError } from '../confluence';
import { PUBLISH_MESSAGES, publishRun, retryPublish } from '../confluencePublish';
import type { PublishDeps, PublishInput } from '../confluencePublish';
import type { ProjectRun, ScenarioTestCase } from '../../types/scenario';

const FOLDER = 'https://confluence.bri.co.id/spaces/MOA/pages/2230651492/SC+-+Folder';

function ok<T>(value: T): ClientResult<T> {
  return { ok: true, value };
}

function fail(error: ConfluenceError, message: string): ClientResult<null> {
  return { ok: false, error, message };
}

const NETWORK = fail({ kind: 'network' }, 'jaringan');
const TIMEOUT = fail({ kind: 'timeout' }, 'jaringan');
const HTTP_503 = fail({ kind: 'http', status: 503, duplicateTitle: false }, 'HTTP 503');
const HTTP_429 = fail({ kind: 'http', status: 429, duplicateTitle: false }, 'HTTP 429');
const HTTP_403 = fail({ kind: 'http', status: 403, duplicateTitle: false }, 'Tidak punya izin');

function makeFake(uploadResults: ClientResult<null>[]) {
  let uploadCalls = 0;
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
      return ok({ displayName: 'Tester' });
    },
    async getPage(_b, _a, id) {
      return ok({ id, spaceKey: 'MOA' });
    },
    async getPageBody() {
      return ok('');
    },
    async findPageByTitle() {
      return ok(null);
    },
    async createPage() {
      return ok({ id: 'P1', url: 'https://confluence.bri.co.id/x/P1' });
    },
    async findAttachment() {
      return { ok: true, value: null };
    },
    async deleteAttachment() {
      return { ok: true, value: null };
    },
    async updatePageBody() {
      return ok(null);
    },
    async uploadAttachment() {
      const next = uploadResults[uploadCalls];
      uploadCalls += 1;
      return next ?? ok(null);
    },
  };
  return { client, uploads: () => uploadCalls };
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

function makeDeps(client: ConfluenceClient, extra: Partial<PublishDeps> = {}): PublishDeps {
  return {
    client,
    allowedHostSuffixes: ['.bri.co.id'],
    deviceLabels: ['Android', 'iOS', 'Huawei'],
    session: { tokenId: 'SESS' },
    async loadToken() {
      return { token: 'pat-fixture-token' };
    },
    async fileExists() {
      return true;
    },
    save: () => undefined,
    now: () => new Date('2025-03-04T05:06:07.000Z'),
    ...extra,
  };
}

function input(): PublishInput {
  const { run, testCases } = makeRun();
  return { run, testCases, projectTitle: 'Judul', folderUrl: FOLDER };
}

describe('upload retries in publishRun', () => {
  it('retries a transient network failure and ends sent', async () => {
    const f = makeFake([NETWORK, ok(null)]);
    const out = await publishRun(input(), makeDeps(f.client, { uploadRetries: 2, retryDelayMs: 0 }));
    expect(out.confluence.status).toBe('sent');
    expect(f.uploads()).toBe(2);
  });

  it('retries HTTP 503 and 429', async () => {
    const f = makeFake([HTTP_503, HTTP_429, ok(null)]);
    const out = await publishRun(input(), makeDeps(f.client, { uploadRetries: 2, retryDelayMs: 0 }));
    expect(out.confluence.status).toBe('sent');
    expect(f.uploads()).toBe(3);
  });

  it('gives partial when the retries run out and names the timeout and the count', async () => {
    const f = makeFake([TIMEOUT, TIMEOUT, TIMEOUT]);
    const out = await publishRun(input(), makeDeps(f.client, { uploadRetries: 2, retryDelayMs: 0 }));
    expect(f.uploads()).toBe(3);
    expect(out.confluence.status).toBe('partial');
    expect(out.confluence.failedAttachments).toHaveLength(1);
    expect(out.confluence.lastError).toContain(PUBLISH_MESSAGES.attachmentsFailed(1));
    expect(out.confluence.lastError).toContain(PUBLISH_MESSAGES.uploadTimeout);
  });

  it('does not retry a 403 and keeps the server message', async () => {
    const f = makeFake([HTTP_403]);
    const out = await publishRun(input(), makeDeps(f.client, { uploadRetries: 2, retryDelayMs: 0 }));
    expect(f.uploads()).toBe(1);
    expect(out.confluence.status).toBe('partial');
    expect(out.confluence.lastError).toContain('Tidak punya izin');
  });

  it('does not retry by default', async () => {
    const f = makeFake([NETWORK]);
    const out = await publishRun(input(), makeDeps(f.client));
    expect(f.uploads()).toBe(1);
    expect(out.confluence.status).toBe('partial');
  });
});

describe('Phase 11 task 9.1: nama lampiran dengan PN di publish dan retry', () => {
  function withNames(f: ReturnType<typeof makeFake>) {
    const names: string[] = [];
    const client: ConfluenceClient = {
      ...f.client,
      async uploadAttachment(b, a, p, file) {
        names.push(file.filename);
        return f.client.uploadAttachment(b, a, p, file);
      },
    };
    return { client, names };
  }

  it('publish dengan PN: nama berkas dan failedAttachments memakai sufiks PN', async () => {
    const w = withNames(makeFake([NETWORK]));
    const out = await publishRun({ ...input(), testerPn: '9018-7245' }, makeDeps(w.client));
    expect(w.names).toEqual(['TC01_Huawei_1_90187245.jpg']);
    expect(out.confluence.status).toBe('partial');
    expect(out.confluence.failedAttachments).toEqual(['TC01_Huawei_1_90187245.jpg']);
  });

  it('retry dengan PN mengunggah ulang nama yang sama dengan yang gagal', async () => {
    const w = withNames(makeFake([]));
    const base = input();
    const run: ProjectRun = {
      ...base.run,
      confluence: {
        status: 'partial',
        pageId: 'P1',
        pageUrl: 'https://confluence.bri.co.id/x/P1',
        failedAttachments: ['TC01_Huawei_1_90187245.jpg'],
      },
    };
    const out = await retryPublish({ ...base, run, testerPn: '90187245' }, makeDeps(w.client));
    expect(w.names).toEqual(['TC01_Huawei_1_90187245.jpg']);
    expect(out.confluence.status).toBe('sent');
  });

  it('retry untuk kegagalan lama (nama tanpa PN) tetap mengunggah dengan nama lama', async () => {
    const w = withNames(makeFake([]));
    const base = input();
    const run: ProjectRun = {
      ...base.run,
      confluence: {
        status: 'partial',
        pageId: 'P1',
        pageUrl: 'https://confluence.bri.co.id/x/P1',
        failedAttachments: ['TC01_Huawei_1.jpg'],
      },
    };
    const out = await retryPublish({ ...base, run, testerPn: '90187245' }, makeDeps(w.client));
    expect(w.names).toEqual(['TC01_Huawei_1.jpg']);
    expect(out.confluence.status).toBe('sent');
  });
});