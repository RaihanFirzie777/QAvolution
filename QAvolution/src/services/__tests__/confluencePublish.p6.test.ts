// Phase 5, task 6.2: Property 6. Publish memakai PAT dan tidak pernah meminta password.
// Klien Confluence nyata dengan fetch palsu, sehingga header yang benar-benar dikirim diperiksa.
// Tanpa jaringan sungguhan dan tanpa konstanta BRIAM.
import * as fc from 'fast-check';
import { createConfluenceClient } from '../confluence';
import type { FetchLike } from '../confluence';
import { PUBLISH_MESSAGES, publishRun } from '../confluencePublish';
import type { PublishDeps, PublishInput } from '../confluencePublish';
import type { ProjectRun, ScenarioTestCase } from '../../types/scenario';

const BASE = 'https://confluence.bri.co.id';
const FOLDER = `${BASE}/spaces/MOA/pages/2230651492/Folder`;
const PARENT_ID = '2230651492';
const SESSION = { tokenId: 'SESSIONCOOKIE' };
const ALLOWED = ['.bri.co.id'];
const PAT_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._-'.split('');
const patArb = fc
  .array(fc.constantFrom(...PAT_CHARS), { minLength: 8, maxLength: 40 })
  .map((cs) => cs.join(''));

function sampleRun(): { run: ProjectRun; testCases: ScenarioTestCase[] } {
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
    title: 'Proyek Uji',
    productId: 'brimo',
    finishedAt: '2025-03-04T05:00:00.000Z',
    confirmedAt: '2025-03-04T05:01:00.000Z',
    testerPersonalNumber: '12345',
    testerDisplayName: null,
    results: [{ scenarioTestCaseId: 'tc0', result: 'Pass', evidence: [] }],
    pass: 1,
    fail: 0,
    blocked: 0,
    total: 1,
    confluence: { status: 'not_sent' },
  };
  return { run, testCases };
}

function input(): PublishInput {
  const { run, testCases } = sampleRun();
  return { run, testCases, projectTitle: 'Proyek Uji', folderUrl: FOLDER };
}

type Req = {
  method: string;
  path: string;
  headers: Record<string, string>;
  credentials: unknown;
};

function jsonRes(body: unknown, status = 200): Response {
  return {
    status,
    type: 'basic',
    headers: { get: (n: string) => (n.toLowerCase() === 'content-type' ? 'application/json' : null) },
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

/** Fetch palsu yang mencatat setiap request. Tidak pernah menyentuh jaringan. */
function recordingFetch(answer: (method: string, path: string) => Response) {
  const reqs: Req[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    const method = init?.method ?? 'GET';
    const path = url.slice(BASE.length);
    reqs.push({
      method,
      path,
      headers: { ...((init?.headers ?? {}) as Record<string, string>) },
      credentials: init?.credentials,
    });
    return answer(method, path);
  };
  return { reqs, fetchImpl };
}

/** Semua endpoint sukses untuk alur folder bernomor halaman lalu buat halaman. */
function happyAnswer(method: string, path: string): Response {
  if (method === 'GET' && path === '/rest/api/user/current') return jsonRes({ displayName: 'Tester' });
  if (method === 'GET' && path.startsWith(`/rest/api/content/${PARENT_ID}?`)) {
    return jsonRes({ id: PARENT_ID, space: { key: 'MOA' } });
  }
  if (method === 'GET' && path.startsWith('/rest/api/content?')) return jsonRes({ results: [] });
  if (method === 'POST' && path === '/rest/api/content') {
    return jsonRes({ id: 'P1', _links: { base: BASE, webui: '/x/P1' } });
  }
  return jsonRes({}, 404);
}

function depsWith(
  fetchImpl: FetchLike,
  token: () => Promise<string | null>,
  extra: Partial<PublishDeps> = {},
  spies: Record<string, unknown> = {},
): PublishDeps {
  const client = createConfluenceClient({ allowedHostSuffixes: ALLOWED }, fetchImpl);
  return {
    client,
    allowedHostSuffixes: ALLOWED,
    deviceLabels: ['Huawei'],
    session: SESSION,
    async loadToken() {
      const t = await token();
      return t === null ? null : { token: t };
    },
    async fileExists() {
      return true;
    },
    save() {},
    now: () => new Date('2025-03-04T05:06:07.000Z'),
    ...spies,
    ...extra,
  };
}

describe('Property 6: Publish uses the PAT and never prompts for a password', () => {
  it('a stored PAT authenticates every request, no Cookie is sent, and no password prompt runs', async () => {
    // Feature: phase5-pat-lock, Property 6: Publish uses the PAT and never prompts for a password
    // **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5, 6.1, 6.2**
    await fc.assert(
      fc.asyncProperty(patArb, async (token) => {
        const { reqs, fetchImpl } = recordingFetch(happyAnswer);
        const spies = { promptPassword: jest.fn(), verifyPassword: jest.fn() };
        const deps = depsWith(fetchImpl, async () => token, {}, spies);

        const out = await publishRun(input(), deps);

        expect(out.confluence.status).toBe('sent');
        expect(reqs.length).toBeGreaterThan(0);
        expect(reqs.some((q) => q.method === 'POST')).toBe(true);
        for (const q of reqs) {
          expect(q.headers.Authorization).toBe(`Bearer ${token}`);
          expect(q.headers).not.toHaveProperty('Cookie');
          expect(Object.values(q.headers).some((v) => v.includes(SESSION.tokenId))).toBe(false);
          expect(q.credentials).toBe('omit');
        }
        expect(spies.promptPassword).not.toHaveBeenCalled();
        expect(spies.verifyPassword).not.toHaveBeenCalled();
      }),
      { numRuns: 100 },
    );
  });

  it('a 401 or 403 on the first call marks the PAT expired once, keeps the PAT and creates no page', async () => {
    // Feature: phase5-pat-lock, Property 6: Publish uses the PAT and never prompts for a password
    // **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5, 6.1, 6.2**
    await fc.assert(
      fc.asyncProperty(patArb, fc.constantFrom(401, 403), async (token, status) => {
        const { reqs, fetchImpl } = recordingFetch(() => jsonRes({}, status));
        const vault = { token };
        const meta = { expired: false };
        let marks = 0;
        const deps = depsWith(fetchImpl, async () => vault.token, {
          async onPatRejected() {
            marks += 1;
            meta.expired = true;
          },
        });

        const out = await publishRun(input(), deps);

        expect(out.confluence.status).toBe('not_sent');
        expect(out.message).toBe(PUBLISH_MESSAGES.patRejected);
        expect(marks).toBe(1);
        expect(meta.expired).toBe(true);
        expect(vault.token).toBe(token);
        expect(reqs).toHaveLength(1);
        expect(reqs[0].method).toBe('GET');
        expect(reqs.some((q) => q.method === 'POST')).toBe(false);
      }),
      { numRuns: 100 },
    );
  });
});
