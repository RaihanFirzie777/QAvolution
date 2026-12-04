import fc from 'fast-check';
import { CONFLUENCE_ALLOWED_HOST_SUFFIXES, DEVICE_LABELS } from '../../constants/config';
import type { ConfluenceAuth, ConfluenceState } from '../../types/confluence';
import type { ProjectRun } from '../../types/scenario';
import type { AppState } from '../../types/workspace';
import { createConfluenceCredentials, type SecureStoreLike } from '../../utils/confluenceCredentials';
import { createConfluenceClient, type ConfluenceClient, type FetchLike, type UploadLike } from '../confluence';
import { publishRun, retryPublish, type PublishDeps, type PublishInput } from '../confluencePublish';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const BASE = 'https://confluence.bri.co.id';
const FOLDER_URL = `${BASE}/pages/viewpage.action?pageId=100`;

// Safe token strings (no whitespace, ';', ',' or control chars) so requests are really sent.
// Distinct prefixes keep the session id and the token from being substrings of each other.
const tokenIdArb = fc.stringMatching(/^[A-Za-z0-9]{4,24}$/).map((s) => `SESS${s}`);
const patArb = fc.stringMatching(/^[A-Za-z0-9]{4,24}$/).map((s) => `PATK${s}`);

type Kind =
  | '302'
  | '400'
  | '401'
  | '403'
  | '404'
  | '500'
  | 'html200'
  | 'echo500'
  | 'echo200'
  | 'reject'
  | 'timeout';
const kindArb = fc.constantFrom<Kind>(
  '302', '400', '401', '403', '404', '500', 'html200', 'echo500', 'echo200', 'reject', 'timeout',
);

type Behavior = { kind: Kind; failFrom: number };
const behaviorArb: fc.Arbitrary<Behavior> = fc.record({
  kind: kindArb,
  failFrom: fc.integer({ min: 0, max: 5 }),
});

type Req = { url: string; headers: Record<string, string> };

function resp(status: number, text: string, contentType = 'application/json') {
  return {
    status,
    headers: { get: (n: string) => (n.toLowerCase() === 'content-type' ? contentType : null) },
    text: async () => text,
  } as unknown as Response;
}

function happy(url: string, method: string): Response {
  if (url.includes('/rest/api/user/current')) return resp(200, JSON.stringify({ displayName: 'Tester' }));
  if (url.includes('/child/attachment')) return resp(200, '{}');
  if (method === 'POST') {
    return resp(200, JSON.stringify({ id: '999', _links: { base: BASE, webui: '/x/999' } }));
  }
  if (url.includes('spaceKey=')) return resp(200, JSON.stringify({ results: [] }));
  return resp(200, JSON.stringify({ id: '100', space: { key: 'QA' } }));
}

function makeFetch(behavior: Behavior, secrets: string[], requests: Req[]): FetchLike {
  let n = 0;
  return (url, init) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    requests.push({ url, headers: { ...headers } });
    const idx = n++;
    const method = init?.method ?? 'GET';
    if (idx < behavior.failFrom) return Promise.resolve(happy(url, method));
    const echo = JSON.stringify({ headers, url });
    switch (behavior.kind) {
      case '302':
        return Promise.resolve(resp(302, '', 'text/plain'));
      case '400':
        return Promise.resolve(resp(400, `bad ${echo}`));
      case '401':
        return Promise.resolve(resp(401, ''));
      case '403':
        return Promise.resolve(resp(403, ''));
      case '404':
        return Promise.resolve(resp(404, ''));
      case '500':
        return Promise.resolve(resp(500, 'boom'));
      case 'html200':
        return Promise.resolve(resp(200, `<html>${echo}</html>`, 'text/html; charset=utf-8'));
      case 'echo500':
        return Promise.resolve(resp(500, echo));
      case 'echo200':
        return Promise.resolve(resp(200, echo));
      case 'reject':
        return Promise.reject(new Error(`connect failed with ${secrets.join(' and ')} ${echo}`));
      case 'timeout':
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new Error(`aborted ${secrets.join(' ')}`));
          });
        });
    }
  };
}

/** Port unggah yang mengikuti skrip fetch yang sama (hitungan dan catatan request dibagi). */
function uploadFrom(fetchImpl: FetchLike, secrets: string[]): UploadLike {
  return async (req) => {
    let res: Response;
    try {
      res = await fetchImpl(req.url, { method: 'POST', headers: req.headers });
    } catch (e) {
      // Transport nyata hanya bisa menggaungkan kredensial yang ia terima di header request ini.
      const given = JSON.stringify(req.headers);
      let message = e instanceof Error ? e.message : String(e);
      for (const s of secrets) if (!given.includes(s)) message = message.split(s).join('x');
      throw new Error(message);
    }
    return {
      status: res.status,
      headers: { 'content-type': res.headers.get('content-type') ?? '' },
      body: await res.text(),
    };
  };
}

function expectOneCredentialPerRequest(requests: Req[]): void {
  for (const r of requests) {
    const keys = Object.keys(r.headers).map((k) => k.toLowerCase());
    expect(keys.includes('cookie') && keys.includes('authorization')).toBe(false);
  }
}

function dump(value: unknown): string {
  if (typeof value === 'string') return value;
  try {
    return String(value) + JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function expectNoSecret(value: unknown, secrets: string[]): void {
  const s = dump(value);
  for (const secret of secrets) expect(s).not.toContain(secret);
}

function makeRun(confluence: ConfluenceState): ProjectRun {
  return {
    id: 'run1',
    projectId: 'p1',
    title: 'Proyek',
    productId: 'prod',
    finishedAt: '2024-01-01T00:00:00.000Z',
    confirmedAt: '2024-01-01T00:01:00.000Z',
    testerPersonalNumber: '90187245',
    testerDisplayName: null,
    results: [
      {
        scenarioTestCaseId: 'tc1',
        result: 'Pass',
        evidence: [
          { id: 'e1', testCaseId: 'tc1', type: 'image', uri: 'file:///e/a.jpg', device: 'Huawei', capturedAt: '2024-01-01T00:00:30.000Z' },
          { id: 'e2', testCaseId: 'tc1', type: 'image', uri: 'file:///e/b.png', device: 'iOS', capturedAt: '2024-01-01T00:00:40.000Z' },
        ],
      },
    ],
    pass: 1,
    fail: 0,
    blocked: 0,
    total: 1,
    confluence,
  };
}

function makeAppState(run: ProjectRun): AppState {
  return {
    version: 2,
    activeProductId: null,
    requirements: [],
    testCases: [],
    evidence: [],
    activities: [],
    projects: [],
    scenarioTestCases: [],
    projectRuns: [run],
    lastFolderUrlByProduct: {},
  };
}

function memorySecureStore(): SecureStoreLike {
  const m = new Map<string, string>();
  return {
    getItemAsync: async (k: string) => m.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => {
      m.set(k, v);
    },
    deleteItemAsync: async (k: string) => {
      m.delete(k);
    },
  } as SecureStoreLike;
}

type SessionMode = 'both' | 'sessionOnly' | 'tokenOnly';
const modeArb = fc.constantFrom<SessionMode>('both', 'sessionOnly', 'tokenOnly');

const FAKE_FILE_EXISTS = async () => true;

describe('Property 26: credentials never leak', () => {
  const methods = ['log', 'warn', 'error', 'info', 'debug'] as const;
  const spies: jest.SpyInstance[] = [];

  beforeAll(() => {
    if (typeof (globalThis as { FormData?: unknown }).FormData === 'undefined') {
      class FakeFormData {
        append(): void {}
      }
      (globalThis as { FormData?: unknown }).FormData = FakeFormData;
    }
  });

  beforeEach(() => {
    for (const m of methods) spies.push(jest.spyOn(console, m).mockImplementation(() => undefined));
  });

  afterEach(() => {
    for (const s of spies.splice(0)) s.mockRestore();
  });

  function expectConsoleClean(secrets: string[]): void {
    for (const s of spies) {
      for (const call of s.mock.calls) {
        for (const arg of call) expectNoSecret(arg, secrets);
      }
    }
  }

  // Feature: phase4-scenario-testing, Property 26: Credentials never leak
  // **Validates: Requirements 8.8, 8.13, 8.20, 9.19, 11.10**
  it('client: no ClientResult message, console output or request mixes or leaks credentials', async () => {
    await fc.assert(
      fc.asyncProperty(tokenIdArb, patArb, behaviorArb, async (tokenId, token, behavior) => {
        const secrets = [tokenId, token];
        const requests: Req[] = [];
        const fetchImpl = makeFetch(behavior, secrets, requests);
        const client = createConfluenceClient(
          { allowedHostSuffixes: CONFLUENCE_ALLOWED_HOST_SUFFIXES },
          fetchImpl,
          { requestMs: 1, videoUploadMs: 1 },
          uploadFrom(fetchImpl, secrets),
        );
        const auths: ConfluenceAuth[] = [
          { kind: 'sso', tokenId },
          { kind: 'pat', token },
        ];
        for (const auth of auths) {
          const results = [
            await client.testConnection(BASE, auth),
            await client.getPage(BASE, auth, '100'),
            await client.findPageByTitle(BASE, auth, 'QA', 'Judul'),
            await client.createPage(BASE, auth, { spaceKey: 'QA', parentPageId: '100', title: 'Judul', storageBody: '<p/>' }),
            await client.uploadAttachment(BASE, auth, '999', { uri: 'file:///e/a.jpg', filename: 'a.jpg', contentType: 'image/jpeg', kind: 'image' }),
          ];
          for (const r of results) {
            if (!r.ok) expectNoSecret(r.message, secrets);
            expectNoSecret(r, secrets);
          }
        }
        expect(requests.length).toBeGreaterThan(0);
        expectOneCredentialPerRequest(requests);
        expectConsoleClean(secrets);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase4-scenario-testing, Property 26: Credentials never leak
  // **Validates: Requirements 8.8, 8.13, 8.20, 9.19, 11.10**
  it('publishRun / retryPublish: no outcome, saved state, AppState or console output leaks', async () => {
    await fc.assert(
      fc.asyncProperty(tokenIdArb, patArb, behaviorArb, modeArb, fc.boolean(), async (tokenId, token, behavior, mode, retry) => {
        const secrets = [tokenId, token];
        const requests: Req[] = [];
        const fetchImpl = makeFetch(behavior, secrets, requests);
        const realClient = createConfluenceClient(
          { allowedHostSuffixes: CONFLUENCE_ALLOWED_HOST_SUFFIXES },
          fetchImpl,
          { requestMs: 1, videoUploadMs: 1 },
          uploadFrom(fetchImpl, secrets),
        );
        const client: ConfluenceClient = realClient;

        const creds = createConfluenceCredentials(memorySecureStore());
        if (mode !== 'sessionOnly') await creds.save('90187245', { token });

        const saved: ConfluenceState[] = [];
        const deps: PublishDeps = {
          client,
          allowedHostSuffixes: CONFLUENCE_ALLOWED_HOST_SUFFIXES,
          deviceLabels: DEVICE_LABELS,
          session: mode === 'tokenOnly' ? null : { tokenId },
          loadToken: () => creds.load('90187245'),
          fileExists: FAKE_FILE_EXISTS,
          save: (next) => {
            saved.push(next);
          },
          now: () => new Date('2024-01-02T00:00:00.000Z'),
        };

        const initial: ConfluenceState = retry
          ? {
              status: 'partial',
              pageId: '999',
              pageUrl: `${BASE}/x/999`,
              failedAttachments: ['TC01_Huawei_1.jpg', 'TC01_iOS_1.png'],
            }
          : { status: 'not_sent' };
        const run = makeRun(initial);
        const input: PublishInput = { run, testCases: [], projectTitle: 'Proyek', folderUrl: FOLDER_URL };

        const outcome = retry ? await retryPublish(input, deps) : await publishRun(input, deps);

        expectNoSecret(outcome.message, secrets);
        expectNoSecret(outcome.confluence, secrets);
        for (const s of saved) expectNoSecret(s, secrets);
        const app = makeAppState({ ...run, confluence: outcome.confluence });
        expectNoSecret(JSON.stringify(app), secrets);
        expectConsoleClean(secrets);
        expectOneCredentialPerRequest(requests);
      }),
      { numRuns: 100 },
    );
  });
});
