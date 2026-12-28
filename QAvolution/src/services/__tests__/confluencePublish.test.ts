// Phase 4, task 4.8: orkestrator publikasi dengan ConfluenceClient palsu (tanpa jaringan).
import type {
  ClientResult,
  ConfluenceClient,
  ConfluenceError,
  PageRef,
} from '../confluence';
import {
  PUBLISH_MESSAGES,
  publishRun,
  resolveAuth,
  retryPublish,
} from '../confluencePublish';
import type { PublishDeps, PublishInput } from '../confluencePublish';
import type { ConfluenceAuth, ConfluenceState } from '../../types/confluence';
import type { ProjectRun, ScenarioTestCase } from '../../types/scenario';
import { attachmentPlan } from '../../utils/confluenceBody';

const LABELS = ['Android', 'iOS', 'Huawei'] as const;
const NOW = new Date('2025-03-04T05:06:07.000Z');
const FOLDER = 'https://confluence.bri.co.id/spaces/MOA/pages/2230651492/SC+-+Fast+Onboarding+Qita+dari+Feature+QRIS+BRImo';
const TITLE = 'Fast Onboarding BRImo';
// PAT tersimpan (Phase 5). Default makeDeps memakainya; token: null berarti belum ada PAT.
const PAT_FIXTURE = 'pat-fixture-token';

type Call = { method: string; auth: ConfluenceAuth; args: unknown[] };

function okR<T>(value: T): ClientResult<T> {
  return { ok: true, value };
}
function errR<T>(error: ConfluenceError, message = 'gagal'): ClientResult<T> {
  return { ok: false, error, message };
}

type FakeOpts = {
  ssoOk?: boolean;
  patOk?: boolean;
  getPage?: (id: string) => ClientResult<PageRef>;
  find?: (spaceKey: string, title: string) => ClientResult<PageRef | null>;
  create?: (n: number) => ClientResult<{ id: string; url: string }>;
  upload?: (filename: string) => ClientResult<null>;
};

function makeClient(opts: FakeOpts = {}) {
  const calls: Call[] = [];
  const events: string[] = [];
  let createN = 0;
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
    async testConnection(_b, auth) {
      calls.push({ method: 'testConnection', auth, args: [] });
      const ok = auth.kind === 'sso' ? opts.ssoOk !== false : opts.patOk !== false;
      if (ok) return okR({ displayName: 'Tester' });
      return auth.kind === 'sso'
        ? errR({ kind: 'sso_rejected' }, 'sso ditolak')
        : errR({ kind: 'http', status: 401, duplicateTitle: false }, 'token salah');
    },
    async getPage(_b, auth, id) {
      calls.push({ method: 'getPage', auth, args: [id] });
      return opts.getPage ? opts.getPage(id) : okR({ id, spaceKey: 'MOA' });
    },
    async getPageBody() {
      return okR('');
    },
    async findPageByTitle(_b, auth, spaceKey, title) {
      calls.push({ method: 'findPageByTitle', auth, args: [spaceKey, title] });
      return opts.find ? opts.find(spaceKey, title) : okR(null);
    },
    async createPage(_b, auth, page) {
      createN += 1;
      events.push('create');
      calls.push({ method: 'createPage', auth, args: [page] });
      return opts.create ? opts.create(createN) : okR({ id: 'P1', url: 'https://confluence.bri.co.id/x/P1' });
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
    async uploadAttachment(_b, auth, pageId, file) {
      events.push(`upload:${file.filename}`);
      calls.push({ method: 'uploadAttachment', auth, args: [pageId, file] });
      return opts.upload ? opts.upload(file.filename) : okR(null);
    },
  };
  const count = (m: string) => calls.filter((c) => c.method === m).length;
  return { client, calls, events, count };
}

function makeRun(
  evidence: { tc: number; device: string }[],
  tcCount = 1,
  confluence: ConfluenceState = { status: 'not_sent' },
): { run: ProjectRun; testCases: ScenarioTestCase[] } {
  const testCases: ScenarioTestCase[] = [];
  for (let i = 0; i < tcCount; i++) {
    testCases.push({
      id: `tc${i}`,
      projectId: 'PRJ1',
      functionName: 'Fungsi',
      name: `Skenario ${i + 1}`,
      testData: '',
      steps: ['Langkah'],
      expectedResult: 'Berhasil',
      order: i + 1,
    });
  }
  const run: ProjectRun = {
    id: 'RUN1',
    projectId: 'PRJ1',
    title: TITLE,
    productId: 'brimo',
    finishedAt: '2025-03-04T05:00:00.000Z',
    confirmedAt: '2025-03-04T05:01:00.000Z',
    testerPersonalNumber: '12345',
    testerDisplayName: null,
    results: testCases.map((tc, i) => ({
      scenarioTestCaseId: tc.id,
      result: 'Pass' as const,
      evidence: evidence
        .map((e, k) => ({ e, k }))
        .filter(({ e }) => e.tc === i)
        .map(({ e, k }) => ({
          id: `E${k}`,
          testCaseId: tc.id,
          type: 'image' as const,
          uri: `file:///evidence/e${k}.jpg`,
          device: e.device,
          capturedAt: '2025-03-04T05:00:00.000Z',
        })),
    })),
    pass: tcCount,
    fail: 0,
    blocked: 0,
    total: tcCount,
    confluence,
  };
  return { run, testCases };
}

function makeDeps(
  client: ConfluenceClient,
  extra: {
    events?: string[];
    session?: { tokenId: string } | null;
    token?: string | null;
    missing?: Set<string>;
  } = {},
) {
  const saved: ConfluenceState[] = [];
  const session = extra.session === undefined ? { tokenId: 'SESS' } : extra.session;
  const deps: PublishDeps = {
    client,
    allowedHostSuffixes: ['.bri.co.id'],
    deviceLabels: LABELS,
    session,
    async loadToken() {
      const token = extra.token === undefined ? PAT_FIXTURE : extra.token;
      return token ? { token } : null;
    },
    async fileExists(uri) {
      return !(extra.missing && extra.missing.has(uri));
    },
    save(next) {
      extra.events?.push('save');
      saved.push(next);
    },
    now: () => NOW,
  };
  return { deps, saved };
}

function input(
  run: ProjectRun,
  testCases: ScenarioTestCase[],
  folderUrl: string | null = FOLDER,
): PublishInput {
  return { run, testCases, projectTitle: TITLE, folderUrl };
}

const TWO_EVIDENCE = [
  { tc: 0, device: 'Huawei' },
  { tc: 0, device: 'iOS' },
];

describe('publishRun', () => {
  it('happy path: pageId from the real folder link form, ancestor, space and title, sent with publishedAt', async () => {
    const f = makeClient();
    const { run, testCases } = makeRun(TWO_EVIDENCE);
    const { deps, saved } = makeDeps(f.client, { events: f.events });
    const out = await publishRun(input(run, testCases), deps);

    expect(out.confluence.status).toBe('sent');
    expect(out.confluence.publishedAt).toBe(NOW.toISOString());
    expect(out.confluence.pageId).toBe('P1');
    expect(out.message).toBe(PUBLISH_MESSAGES.sent);

    expect(f.count('createPage')).toBe(1);
    const page = f.calls.find((c) => c.method === 'createPage')!.args[0] as {
      spaceKey: string;
      parentPageId: string;
      title: string;
    };
    expect(page.parentPageId).toBe('2230651492');
    expect(page.spaceKey).toBe('MOA');
    expect(page.title).toBe(`SC - ${TITLE}`);
    expect(f.count('uploadAttachment')).toBe(2);

    // Halaman disimpan (partial, semua nama berkas) sebelum unggahan pertama.
    const names = attachmentPlan(run).map((p) => p.filename);
    expect(saved[0]).toMatchObject({ status: 'partial', pageId: 'P1', failedAttachments: names });
    expect(f.events.indexOf('save')).toBeLessThan(f.events.findIndex((e) => e.startsWith('upload:')));
  });

  it.each([
    ['blank', ''],
    ['null', null],
    ['malformed', 'bukan link'],
    ['non-allowlisted', 'https://evil.example.com/spaces/MOA/pages/123/T'],
  ])('a %s folder link gives not_sent and no create or upload call', async (_n, link) => {
    const f = makeClient();
    const { run, testCases } = makeRun(TWO_EVIDENCE);
    const { deps } = makeDeps(f.client);
    const out = await publishRun(input(run, testCases, link as string | null), deps);
    expect(out.confluence.status).toBe('not_sent');
    expect(out.confluence.pageId).toBeUndefined();
    expect(f.count('createPage')).toBe(0);
    expect(f.count('uploadAttachment')).toBe(0);
    expect(f.calls).toHaveLength(0);
  });

  it('no stored PAT gives not_sent with the PAT-missing message and makes no Confluence request', async () => {
    const f = makeClient();
    const { run, testCases } = makeRun(TWO_EVIDENCE);
    const { deps } = makeDeps(f.client, { token: null });
    const out = await publishRun(input(run, testCases), deps);
    expect(out.confluence.status).toBe('not_sent');
    expect(out.confluence.lastError).toBe(PUBLISH_MESSAGES.patMissing);
    expect(out.message).toBe(PUBLISH_MESSAGES.patMissing);
    expect(f.calls).toHaveLength(0);
    expect(f.count('createPage')).toBe(0);
    expect(f.count('uploadAttachment')).toBe(0);
  });

  it('publishes with the stored PAT only and never runs the SSO check', async () => {
    const f = makeClient({ ssoOk: false });
    const { run, testCases } = makeRun(TWO_EVIDENCE);
    const { deps } = makeDeps(f.client, { token: 'PATVALUE' });
    const out = await publishRun(input(run, testCases), deps);
    expect(out.confluence.status).toBe('sent');
    expect(f.calls[0]).toMatchObject({ method: 'testConnection', auth: { kind: 'pat', token: 'PATVALUE' } });
    expect(f.calls.some((c) => c.auth.kind === 'sso')).toBe(false);
    expect(f.calls.every((c) => c.auth.kind === 'pat' && c.auth.token === 'PATVALUE')).toBe(true);
    expect(JSON.stringify(out)).not.toContain('PATVALUE');
    expect(JSON.stringify(out)).not.toContain('SESS');
  });

  it('a stored PAT rejected with 401 gives not_sent, calls onPatRejected once and creates no page', async () => {
    const f = makeClient({ patOk: false });
    const { run, testCases } = makeRun(TWO_EVIDENCE);
    const { deps } = makeDeps(f.client);
    let marks = 0;
    deps.onPatRejected = async () => {
      marks += 1;
    };
    const out = await publishRun(input(run, testCases), deps);
    expect(out.confluence.status).toBe('not_sent');
    expect(out.message).toBe(PUBLISH_MESSAGES.patRejected);
    expect(marks).toBe(1);
    expect(f.count('createPage')).toBe(0);
    expect(f.calls.every((c) => c.auth.kind === 'pat')).toBe(true);
  });

  it('resolves the display form through findPageByTitle then getPage', async () => {
    const f = makeClient({
      find: (space, title) =>
        title === 'Folder Induk' ? okR({ id: '777', spaceKey: space }) : okR(null),
    });
    const { run, testCases } = makeRun([]);
    const { deps } = makeDeps(f.client);
    const out = await publishRun(
      input(run, testCases, 'https://confluence.bri.co.id/display/MOA/Folder+Induk'),
      deps,
    );
    expect(out.confluence.status).toBe('sent');
    const first = f.calls.find((c) => c.method === 'findPageByTitle')!;
    expect(first.args).toEqual(['MOA', 'Folder Induk']);
    expect(f.calls.find((c) => c.method === 'getPage')!.args).toEqual(['777']);
    const page = f.calls.find((c) => c.method === 'createPage')!.args[0] as { parentPageId: string };
    expect(page.parentPageId).toBe('777');
  });

  it('a display-form folder page that cannot be found gives failed without create', async () => {
    const f = makeClient({ find: () => okR(null) });
    const { run, testCases } = makeRun([]);
    const { deps } = makeDeps(f.client);
    const out = await publishRun(
      input(run, testCases, 'https://confluence.bri.co.id/display/MOA/Hilang'),
      deps,
    );
    expect(out.confluence.status).toBe('failed');
    expect(out.confluence.pageId).toBeUndefined();
    expect(f.count('createPage')).toBe(0);
  });

  it('a folder page getPage failure gives failed without create', async () => {
    const f = makeClient({ getPage: () => errR({ kind: 'http', status: 404, duplicateTitle: false }, 'tidak ada') });
    const { run, testCases } = makeRun([]);
    const { deps } = makeDeps(f.client);
    const out = await publishRun(input(run, testCases), deps);
    expect(out.confluence.status).toBe('failed');
    expect(f.count('createPage')).toBe(0);
  });

  it('title already in the space: no page is created and the outcome is duplicate', async () => {
    const f = makeClient({
      find: (space, title) => (title === `SC - ${TITLE}` ? okR({ id: 'OLD', spaceKey: space }) : okR(null)),
    });
    const { run, testCases } = makeRun(TWO_EVIDENCE);
    const { deps } = makeDeps(f.client);
    const out = await publishRun(input(run, testCases), deps);
    expect(out.reason).toBe('duplicate');
    expect(out.confluence).toMatchObject({ status: 'not_sent' });
    expect(out.message).toContain(`SC - ${TITLE}`);
    expect(f.count('createPage')).toBe(0);
    expect(f.count('uploadAttachment')).toBe(0);
  });

  it('create reports the title as taken: one create call, no dated retry, outcome duplicate', async () => {
    const f = makeClient({
      create: () => errR({ kind: 'http', status: 400, duplicateTitle: true }, 'duplikat'),
    });
    const { run, testCases } = makeRun(TWO_EVIDENCE);
    const { deps } = makeDeps(f.client);
    const out = await publishRun(input(run, testCases), deps);
    expect(out.reason).toBe('duplicate');
    expect(out.confluence.pageId).toBeUndefined();
    const creates = f.calls.filter((c) => c.method === 'createPage');
    expect(creates).toHaveLength(1);
    expect((creates[0].args[0] as { title: string }).title).toBe(`SC - ${TITLE}`);
    expect(f.count('uploadAttachment')).toBe(0);
  });

  it('create failure gives failed without pageId and without upload', async () => {
    const f = makeClient({ create: () => errR({ kind: 'network' }, 'jaringan') });
    const { run, testCases } = makeRun(TWO_EVIDENCE);
    const { deps, saved } = makeDeps(f.client);
    const out = await publishRun(input(run, testCases), deps);
    expect(out.confluence.status).toBe('failed');
    expect(out.confluence.pageId).toBeUndefined();
    expect(out.confluence.lastError).toBe('jaringan');
    expect(f.count('uploadAttachment')).toBe(0);
    expect(saved).toHaveLength(0);
  });

  it('a missing evidence file gives partial and no upload request for it', async () => {
    const f = makeClient();
    const { run, testCases } = makeRun(TWO_EVIDENCE);
    const plan = attachmentPlan(run);
    const { deps } = makeDeps(f.client, { missing: new Set([plan[1].uri]) });
    const out = await publishRun(input(run, testCases), deps);
    expect(out.confluence.status).toBe('partial');
    expect(out.confluence.failedAttachments).toEqual([plan[1].filename]);
    expect(out.confluence.pageId).toBe('P1');
    const uploaded = f.calls
      .filter((c) => c.method === 'uploadAttachment')
      .map((c) => (c.args[1] as { filename: string }).filename);
    expect(uploaded).toEqual([plan[0].filename]);
  });

  it('a run without evidence goes straight to sent without save or upload', async () => {
    const f = makeClient();
    const { run, testCases } = makeRun([]);
    const { deps, saved } = makeDeps(f.client);
    const out = await publishRun(input(run, testCases), deps);
    expect(out.confluence.status).toBe('sent');
    expect(saved).toHaveLength(0);
    expect(f.count('uploadAttachment')).toBe(0);
  });

  it('publishRun on a run that already has a pageId does not create a page', async () => {
    const f = makeClient();
    const base = makeRun(TWO_EVIDENCE);
    const names = attachmentPlan(base.run).map((p) => p.filename);
    const { run, testCases } = makeRun(TWO_EVIDENCE, 1, {
      status: 'partial',
      pageId: 'EXIST',
      pageUrl: 'https://confluence.bri.co.id/x/EXIST',
      failedAttachments: [names[1]],
    });
    const { deps } = makeDeps(f.client);
    const out = await publishRun(input(run, testCases), deps);
    expect(f.count('createPage')).toBe(0);
    expect(out.confluence).toMatchObject({ status: 'sent', pageId: 'EXIST' });
    const uploaded = f.calls
      .filter((c) => c.method === 'uploadAttachment')
      .map((c) => (c.args[1] as { filename: string }).filename);
    expect(uploaded).toEqual([names[1]]);
  });
});

describe('retryPublish', () => {
  it("'sent' makes no client call and keeps the state", async () => {
    const f = makeClient();
    const sent: ConfluenceState = {
      status: 'sent',
      pageId: 'P9',
      pageUrl: 'https://confluence.bri.co.id/x/P9',
      publishedAt: NOW.toISOString(),
    };
    const { run, testCases } = makeRun(TWO_EVIDENCE, 1, sent);
    const { deps } = makeDeps(f.client);
    const out = await retryPublish(input(run, testCases), deps);
    expect(f.calls).toHaveLength(0);
    expect(out.confluence).toEqual(sent);
    expect(out.message).toBe(PUBLISH_MESSAGES.alreadySent);
  });

  it("'failed' without pageId runs the full publish with one createPage", async () => {
    const f = makeClient();
    const { run, testCases } = makeRun([], 1, { status: 'failed', lastError: 'x' });
    const { deps } = makeDeps(f.client);
    const out = await retryPublish(input(run, testCases), deps);
    expect(out.confluence.status).toBe('sent');
    expect(f.count('createPage')).toBe(1);
  });
});

describe('resolveAuth (PAT first, Phase 5)', () => {
  const BASE = 'https://confluence.bri.co.id';

  it('uses the stored PAT first and never calls the SSO path', async () => {
    const f = makeClient();
    let tokenLoads = 0;
    const r = await resolveAuth(f.client, BASE, { tokenId: 'S' }, async () => {
      tokenLoads += 1;
      return { token: 'T' };
    });
    expect(r).toEqual({ ok: true, auth: { kind: 'pat', token: 'T' }, displayName: 'Tester' });
    expect(tokenLoads).toBe(1);
    expect(f.calls).toHaveLength(1);
    expect(f.calls.every((c) => c.auth.kind === 'pat')).toBe(true);
  });

  it('no stored PAT gives pat_missing and makes no request', async () => {
    const f = makeClient();
    const r = await resolveAuth(f.client, BASE, { tokenId: 'S' }, async () => null);
    expect(r).toEqual({ ok: false, reason: 'pat_missing', message: PUBLISH_MESSAGES.patMissing });
    expect(f.calls).toHaveLength(0);
  });

  it('a blank stored PAT gives pat_missing and makes no request', async () => {
    const f = makeClient();
    const r = await resolveAuth(f.client, BASE, null, async () => ({ token: '   ' }));
    expect(r).toEqual({ ok: false, reason: 'pat_missing', message: PUBLISH_MESSAGES.patMissing });
    expect(f.calls).toHaveLength(0);
  });

  it.each([401, 403])('PAT rejected with HTTP %i gives pat_rejected and calls onPatRejected once', async (status) => {
    const f = makeClient();
    f.client.testConnection = async () => errR({ kind: 'http', status, duplicateTitle: false }, 'ditolak');
    let marks = 0;
    const r = await resolveAuth(f.client, BASE, { tokenId: 'S' }, async () => ({ token: 'T' }), async () => {
      marks += 1;
    });
    expect(r).toEqual({ ok: false, reason: 'pat_rejected', message: PUBLISH_MESSAGES.patRejected, status });
    expect(marks).toBe(1);
  });

  it('a network error gives reason error and does not mark the PAT expired', async () => {
    const f = makeClient();
    f.client.testConnection = async () => errR({ kind: 'network' }, 'jaringan');
    let marks = 0;
    const r = await resolveAuth(f.client, BASE, { tokenId: 'S' }, async () => ({ token: 'T' }), async () => {
      marks += 1;
    });
    expect(r).toEqual({ ok: false, reason: 'error', message: 'jaringan', error: { kind: 'network' } });
    expect(marks).toBe(0);
  });
});
