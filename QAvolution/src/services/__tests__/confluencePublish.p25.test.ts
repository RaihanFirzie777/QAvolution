// Phase 4, task 4.8: property test untuk orkestrator publikasi (klien palsu, tanpa jaringan).
import * as fc from 'fast-check';
import type { ClientResult, ConfluenceClient, ConfluenceError } from '../confluence';
import { publishRun, retryPublish } from '../confluencePublish';
import type { PublishDeps, PublishInput } from '../confluencePublish';
import type { ConfluenceState } from '../../types/confluence';
import type { ProjectRun, ScenarioTestCase } from '../../types/scenario';
import { attachmentPlan } from '../../utils/confluenceBody';

const LABELS = ['Android', 'iOS', 'Huawei'] as const;
const FOLDER = 'https://confluence.bri.co.id/spaces/MOA/pages/2230651492/Folder';
const TITLE = 'Proyek Uji';

function okR<T>(value: T): ClientResult<T> {
  return { ok: true, value };
}
function errR<T>(error: ConfluenceError, message = 'gagal'): ClientResult<T> {
  return { ok: false, error, message };
}

type Spec = { tc: number; device: number; fail: boolean };

function buildRun(specs: Spec[], tcCount: number, confluence: ConfluenceState): {
  run: ProjectRun;
  testCases: ScenarioTestCase[];
} {
  const testCases: ScenarioTestCase[] = [];
  for (let i = 0; i < tcCount; i++) {
    testCases.push({
      id: `tc${i}`,
      projectId: 'PRJ1',
      functionName: 'Fungsi',
      name: `Skenario ${i}`,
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
      evidence: specs
        .map((s, k) => ({ s, k }))
        .filter(({ s }) => s.tc % tcCount === i)
        .map(({ s, k }) => ({
          id: `E${k}`,
          testCaseId: tc.id,
          type: 'image' as const,
          uri: `file:///evidence/e${k}.jpg`,
          device: LABELS[s.device],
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

type Rec = { creates: number; uploads: string[]; events: string[] };

function fakeClient(opts: {
  titleExists: boolean;
  dup400: boolean;
  createFails: boolean;
  failUris: Set<string>;
  uriByFilename: Map<string, string>;
}): { client: ConfluenceClient; rec: Rec } {
  const rec: Rec = { creates: 0, uploads: [], events: [] };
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
      return okR({ displayName: null });
    },
    async getPage(_b, _a, id) {
      return okR({ id, spaceKey: 'MOA' });
    },
    async getPageBody() {
      return okR('');
    },
    async findPageByTitle(_b, _a, spaceKey) {
      return okR(opts.titleExists ? { id: 'OLD', spaceKey } : null);
    },
    async createPage() {
      rec.creates += 1;
      rec.events.push('create');
      if (opts.createFails) return errR({ kind: 'network' }, 'jaringan');
      if (opts.dup400 && rec.creates === 1) {
        return errR({ kind: 'http', status: 400, duplicateTitle: true }, 'duplikat');
      }
      return okR({ id: 'PAGE1', url: 'https://confluence.bri.co.id/x/PAGE1' });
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
    async uploadAttachment(_b, _a, _pageId, file) {
      rec.uploads.push(file.filename);
      rec.events.push('upload');
      const uri = opts.uriByFilename.get(file.filename);
      if (uri !== undefined && opts.failUris.has(uri)) return errR({ kind: 'network' }, 'unggah gagal');
      return okR(null);
    },
  };
  return { client, rec };
}

function depsFor(client: ConfluenceClient, rec: Rec, saved: ConfluenceState[]): PublishDeps {
  return {
    client,
    allowedHostSuffixes: ['.bri.co.id'],
    deviceLabels: LABELS,
    session: { tokenId: 'SESS' },
    // PAT tersimpan (Phase 5): publish memakai PAT, tanpa PAT resolveAuth mengembalikan pat_missing.
    async loadToken() {
      return { token: 'pat-fixture-token' };
    },
    async fileExists() {
      return true;
    },
    save(next) {
      rec.events.push('save');
      saved.push(next);
    },
    now: () => new Date('2025-03-04T05:06:07.000Z'),
  };
}

function inp(run: ProjectRun, testCases: ScenarioTestCase[]): PublishInput {
  return { run, testCases, projectTitle: TITLE, folderUrl: FOLDER };
}

const specArb = fc.tuple(fc.nat(5), fc.integer({ min: 0, max: 2 }), fc.boolean());
const casesArb = fc.tuple(
  fc.array(specArb, { minLength: 0, maxLength: 6 }),
  fc.integer({ min: 1, max: 3 }),
  fc.constantFrom('plain', 'titleExists', 'dup400'),
);

describe('Property 25: Partial retry uploads only the failed set', () => {
  it('publishRun then retryPublish uploads exactly the failed set and never recreates the page', async () => {
    // Feature: phase4-scenario-testing, Property 25: Partial retry uploads only the failed set
    // **Validates: Requirements 9.3, 9.14, 9.15, 9.16, 9.17, 9.18, 9.27, 11.6**
    await fc.assert(
      fc.asyncProperty(casesArb, async ([tuples, tcCount, mode]) => {
        const specs: Spec[] = tuples.map(([tc, device, fail]) => ({ tc, device, fail }));
        const { run, testCases } = buildRun(specs, tcCount, { status: 'not_sent' });
        const plan = attachmentPlan(run);
        const uriByFilename = new Map(plan.map((p) => [p.filename, p.uri] as const));
        // Evidence id "E<k>" kunci ke spec k.
        const failUris = new Set(
          plan.filter((p) => specs[Number(p.evidenceId.slice(1))].fail).map((p) => p.uri),
        );
        const expectedFailed = plan.filter((p) => failUris.has(p.uri)).map((p) => p.filename);

        const f1 = fakeClient({
          titleExists: mode === 'titleExists',
          dup400: mode === 'dup400',
          createFails: false,
          failUris,
          uriByFilename,
        });
        const saved: ConfluenceState[] = [];
        const first = await publishRun(inp(run, testCases), depsFor(f1.client, f1.rec, saved));

        if (mode !== 'plain') {
          // Judul SC sudah ada (dicari, atau ditolak saat create): tidak ada unggahan dan tidak ada
          // judul bertanggal. Requirement 15.2.
          expect(first.reason).toBe('duplicate');
          expect(first.confluence.status).toBe('not_sent');
          expect(first.confluence.pageId).toBeUndefined();
          expect(f1.rec.uploads).toEqual([]);
          expect(f1.rec.creates).toBe(mode === 'dup400' ? 1 : 0);
          return;
        }

        expect(f1.rec.creates).toBe(1);
        if (plan.length > 0) {
          // save dengan pageId sebelum unggahan pertama
          expect(saved[0].pageId).toBe('PAGE1');
          expect(f1.rec.events.indexOf('save')).toBeLessThan(f1.rec.events.indexOf('upload'));
        }
        if (expectedFailed.length === 0) {
          expect(first.confluence.status).toBe('sent');
          expect(first.confluence.failedAttachments).toBeUndefined();
        } else {
          expect(first.confluence.status).toBe('partial');
          expect(first.confluence.failedAttachments).toEqual(expectedFailed);
        }
        expect(first.confluence.pageId).toBe('PAGE1');

        // Percobaan ulang: semua unggahan berhasil.
        const { run: run2, testCases: tcs2 } = buildRun(specs, tcCount, first.confluence);
        const f2 = fakeClient({
          titleExists: false,
          dup400: false,
          createFails: false,
          failUris: new Set(),
          uriByFilename,
        });
        const second = await retryPublish(inp(run2, tcs2), depsFor(f2.client, f2.rec, []));
        expect(f2.rec.creates).toBe(0);
        expect(second.confluence.status).toBe('sent');
        expect(second.confluence.pageId).toBe('PAGE1');
        expect(f2.rec.uploads).toEqual(first.confluence.status === 'sent' ? [] : expectedFailed);
      }),
      { numRuns: 100 },
    );
  });

  it('create failure gives failed without pageId, and a retry calls createPage exactly once', async () => {
    // Feature: phase4-scenario-testing, Property 25: Partial retry uploads only the failed set
    // **Validates: Requirements 9.3, 9.14, 9.15, 9.16, 9.17, 9.18, 9.27, 11.6**
    await fc.assert(
      fc.asyncProperty(fc.array(specArb, { minLength: 0, maxLength: 6 }), fc.integer({ min: 1, max: 3 }), async (tuples, tcCount) => {
        const specs: Spec[] = tuples.map(([tc, device, fail]) => ({ tc, device, fail }));
        const { run, testCases } = buildRun(specs, tcCount, { status: 'not_sent' });
        const f1 = fakeClient({
          titleExists: false,
          dup400: false,
          createFails: true,
          failUris: new Set(),
          uriByFilename: new Map(),
        });
        const first = await publishRun(inp(run, testCases), depsFor(f1.client, f1.rec, []));
        expect(first.confluence.status).toBe('failed');
        expect(first.confluence.pageId).toBeUndefined();
        expect(f1.rec.uploads).toEqual([]);

        const { run: run2, testCases: tcs2 } = buildRun(specs, tcCount, first.confluence);
        const f2 = fakeClient({
          titleExists: false,
          dup400: false,
          createFails: false,
          failUris: new Set(),
          uriByFilename: new Map(),
        });
        const second = await retryPublish(inp(run2, tcs2), depsFor(f2.client, f2.rec, []));
        expect(f2.rec.creates).toBe(1);
        expect(second.confluence.status).toBe('sent');
      }),
      { numRuns: 100 },
    );
  });
});
