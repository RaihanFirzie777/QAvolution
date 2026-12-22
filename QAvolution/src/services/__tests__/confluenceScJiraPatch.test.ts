// Phase 9 task 134.1 (Requirement 100): updateScPageJiraMacros dengan klien Confluence asli dan fetch palsu.
import { createConfluenceClient } from '../confluence';
import type { FetchLike } from '../confluence';
import { updateScPageJiraMacros } from '../confluencePublish';
import type { PublishDeps } from '../confluencePublish';
import { buildConfluenceStorageBody } from '../../utils/confluenceBody';
import type { ScenarioTestCase } from '../../types/scenario';

const BASE = 'https://confluence.bri.co.id';
const PAGE = 'PAGE9';
const FOLDER = `${BASE}/spaces/MOA/pages/1000/Folder`;
const LABELS = ['Android', 'iOS', 'Huawei'] as const;

type Sent = { method: string; url: string; body?: string };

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
const TCS = [tc(1), tc(2)];
const IDS = TCS.map((t) => t.id);
const KEYS = { tc1: 'SQA-1', tc2: 'SQA-2' };

function build(jiraTestKeys?: Record<string, string>): string {
  return buildConfluenceStorageBody({
    run: { results: TCS.map((t) => ({ scenarioTestCaseId: t.id, result: null, evidence: [] })) },
    testCases: TCS,
    deviceLabels: LABELS,
    jiraTestKeys,
  });
}

function setup(body: string, putStatus = 200) {
  const sent: Sent[] = [];
  const routes: Record<string, { status: number; json: unknown }> = {
    'GET /rest/api/user/current': { status: 200, json: { displayName: 'Tester', username: 'tester' } },
    [`GET /rest/api/content/${PAGE}?expand=body.storage`]: {
      status: 200,
      json: { id: PAGE, body: { storage: { value: body, representation: 'storage' } } },
    },
    [`GET /rest/api/content/${PAGE}?expand=version`]: {
      status: 200,
      json: { id: PAGE, title: 'SC - X', version: { number: 3 } },
    },
    [`PUT /rest/api/content/${PAGE}`]: { status: putStatus, json: { id: PAGE } },
  };
  const fetchImpl: FetchLike = async (url, init) => {
    const method = init?.method ?? 'GET';
    sent.push({ method, url, body: typeof init?.body === 'string' ? init.body : undefined });
    const route = routes[`${method} ${url.slice(BASE.length)}`];
    return {
      status: route ? route.status : 404,
      type: 'basic',
      headers: { get: (n: string) => (n.toLowerCase() === 'content-type' ? 'application/json' : null) },
      text: async () => JSON.stringify(route ? route.json : {}),
    } as unknown as Response;
  };
  const client = createConfluenceClient({ allowedHostSuffixes: ['.bri.co.id'] }, fetchImpl);
  const deps: PublishDeps = {
    client,
    allowedHostSuffixes: ['.bri.co.id'],
    deviceLabels: LABELS,
    session: null,
    loadToken: async () => ({ token: 'pat-test-token' }),
    fileExists: async () => true,
    save: () => undefined,
    now: () => new Date('2025-03-04T05:06:07.000Z'),
  };
  return { deps, sent };
}

const input = { folderUrl: FOLDER, pageId: PAGE, testCaseIds: IDS, jiraTestKeys: KEYS };
const puts = (sent: Sent[]) => sent.filter((s) => s.method === 'PUT');

describe('updateScPageJiraMacros', () => {
  it('menulis halaman sekali dengan versi dinaikkan dan body berisi macro', async () => {
    const f = setup(build());
    const out = await updateScPageJiraMacros(input, f.deps);

    expect(out).toEqual({ ok: true, pageId: PAGE, changed: true, missing: [] });
    expect(puts(f.sent)).toHaveLength(1);
    const json = JSON.parse(puts(f.sent)[0].body as string);
    expect(json.version.number).toBe(4);
    expect(json.body.storage.value).toBe(build(KEYS));
  });

  it('tidak mengirim PUT bila body sudah memuat macro yang sama', async () => {
    const f = setup(build(KEYS));
    const out = await updateScPageJiraMacros(input, f.deps);

    expect(out).toEqual({ ok: true, pageId: PAGE, changed: false, missing: [] });
    expect(puts(f.sent)).toHaveLength(0);
  });

  it('gagal menulis (403): pageError terisi, changed false', async () => {
    const f = setup(build(), 403);
    const out = await updateScPageJiraMacros(input, f.deps);

    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.changed).toBe(false);
    expect(typeof out.pageError).toBe('string');
  });

  it('tanpa pageId: pageMissing tanpa panggilan jaringan', async () => {
    const f = setup(build());
    const out = await updateScPageJiraMacros({ ...input, pageId: null }, f.deps);

    expect(out).toMatchObject({ ok: false, reason: 'pageMissing' });
    expect(f.sent).toHaveLength(0);
  });

  it('halaman 404 saat dibaca: searchFailed tanpa PUT', async () => {
    const f = setup(build());
    const out = await updateScPageJiraMacros({ ...input, pageId: 'NOPE' }, f.deps);

    expect(out).toMatchObject({ ok: false, reason: 'searchFailed' });
    expect(puts(f.sent)).toHaveLength(0);
  });

  it('jaringan putus: searchFailed dan tidak melempar', async () => {
    const f = setup(build());
    const failing = createConfluenceClient({ allowedHostSuffixes: ['.bri.co.id'] }, async (url) => {
      if (url.includes('/rest/api/user/current')) {
        return {
          status: 200,
          type: 'basic',
          headers: { get: () => 'application/json' },
          text: async () => JSON.stringify({ displayName: 'T', username: 't' }),
        } as unknown as Response;
      }
      throw new Error('network down');
    });
    const out = await updateScPageJiraMacros(input, { ...f.deps, client: failing });

    expect(out).toMatchObject({ ok: false, reason: 'searchFailed' });
  });
});
