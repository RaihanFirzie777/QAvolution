// Requirement 22: Send dan Resend memperbarui halaman SC yang sudah ada dan tidak membuat halaman ganda.
// Memakai ConfluenceClient palsu yang mencatat setiap panggilan tulis dan pencarian.
import type { ClientResult, ConfluenceClient, ConfluenceError } from '../confluence';
import { PUBLISH_MESSAGES, publishRun, retryPublish } from '../confluencePublish';
import type { PublishDeps, PublishInput } from '../confluencePublish';
import type { ConfluenceState } from '../../types/confluence';
import type { ProjectRun, ScenarioTestCase, ScPageRef } from '../../types/scenario';

const FOLDER = 'https://confluence.bri.co.id/spaces/MOA/pages/2230651492/SC+-+Folder';
const SC_PAGE: ScPageRef = { pageId: 'SC1', pageUrl: 'https://confluence.bri.co.id/x/SC1' };
const NEW_PAGE_ID = 'NEW1';

function ok<T>(value: T): ClientResult<T> {
  return { ok: true, value };
}

const NETWORK: ClientResult<null> = {
  ok: false,
  error: { kind: 'network' } as ConfluenceError,
  message: 'jaringan',
};

type Fake = {
  client: ConfluenceClient;
  creates: () => number;
  searches: () => number;
  uploadPageIds: () => string[];
  /** Upload berikutnya gagal dengan jaringan bila true. */
  failUploads: { value: boolean };
};

function makeFake(opts: { titleExists?: boolean } = {}): Fake {
  let creates = 0;
  let searches = 0;
  const uploadPageIds: string[] = [];
  const failUploads = { value: false };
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
    async findPageByTitle(_b, _a, _space, title) {
      searches += 1;
      return ok(opts.titleExists ? { id: 'OLD', spaceKey: 'MOA' } : null);
    },
    async createPage() {
      creates += 1;
      return ok({ id: NEW_PAGE_ID, url: `https://confluence.bri.co.id/x/${NEW_PAGE_ID}` });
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
    async uploadAttachment(_b, _a, pageId) {
      uploadPageIds.push(pageId);
      return failUploads.value ? NETWORK : ok(null);
    },
  };
  return {
    client,
    creates: () => creates,
    searches: () => searches,
    uploadPageIds: () => uploadPageIds,
    failUploads,
  };
}

function makeRun(confluence: ConfluenceState = { status: 'not_sent' }): { run: ProjectRun; testCases: ScenarioTestCase[] } {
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
    confluence,
  };
  return { run, testCases };
}

function makeDeps(client: ConfluenceClient): PublishDeps {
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
  };
}

function input(run: ProjectRun, testCases: ScenarioTestCase[], scPage: ScPageRef | null): PublishInput {
  return { run, testCases, projectTitle: 'Judul', folderUrl: FOLDER, scPage };
}

describe('Requirement 22: Send dan Resend tanpa halaman SC ganda', () => {
  it('updates the project SC page when the run has none, without searching or creating', async () => {
    const f = makeFake({ titleExists: true });
    const { run, testCases } = makeRun();
    const out = await publishRun(input(run, testCases, SC_PAGE), makeDeps(f.client));

    expect(out.confluence).toMatchObject({ status: 'sent', pageId: 'SC1' });
    expect(out.message).toBe(PUBLISH_MESSAGES.sent);
    expect(f.creates()).toBe(0);
    expect(f.searches()).toBe(0);
    expect(f.uploadPageIds()).toEqual(['SC1']);
  });

  it('Resend after a failure without a page updates the project SC page, not a new one', async () => {
    const f = makeFake({ titleExists: true });
    const { run, testCases } = makeRun({ status: 'failed', lastError: 'jaringan' });
    const out = await retryPublish(input(run, testCases, SC_PAGE), makeDeps(f.client));

    expect(out.confluence).toMatchObject({ status: 'sent', pageId: 'SC1' });
    expect(f.creates()).toBe(0);
    expect(f.searches()).toBe(0);
    expect(f.uploadPageIds()).toEqual(['SC1']);
  });

  it('creates the page once when neither the run nor the project has one, and the next send only updates it', async () => {
    const f = makeFake();
    const { run, testCases } = makeRun();

    f.failUploads.value = true;
    const first = await publishRun(input(run, testCases, null), makeDeps(f.client));
    expect(first.confluence).toMatchObject({ status: 'partial', pageId: NEW_PAGE_ID });
    expect(f.creates()).toBe(1);

    f.failUploads.value = false;
    const retryRun: ProjectRun = { ...run, confluence: first.confluence };
    const second = await publishRun(input(retryRun, testCases, null), makeDeps(f.client));

    expect(second.confluence).toMatchObject({ status: 'sent', pageId: NEW_PAGE_ID });
    expect(f.creates()).toBe(1);
    expect(f.uploadPageIds()).toEqual([NEW_PAGE_ID, NEW_PAGE_ID]);
  });

  it('a second send after the project page was used does not create a page', async () => {
    const f = makeFake({ titleExists: true });
    const { run, testCases } = makeRun();

    const first = await publishRun(input(run, testCases, SC_PAGE), makeDeps(f.client));
    const again: ProjectRun = { ...run, confluence: first.confluence };
    const second = await publishRun(input(again, testCases, SC_PAGE), makeDeps(f.client));

    expect(second.confluence.status).toBe('sent');
    expect(second.message).toBe(PUBLISH_MESSAGES.alreadySent);
    expect(f.creates()).toBe(0);
    expect(f.searches()).toBe(0);
  });
});
