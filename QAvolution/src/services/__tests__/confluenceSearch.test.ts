import fc from 'fast-check';
import { buildConfluenceStorageBody } from '../../utils/confluenceBody';
import { CONFLUENCE_MESSAGES, createConfluenceClient } from '../confluence';
import type { FetchLike } from '../confluence';
import { findScPageInFolder, findTcSectionsOnPage } from '../confluenceSearch';
import type { ConfluenceAuth } from '../../types/confluence';
import type { EvidenceItem, ProjectRun, RunResult, ScenarioTestCase } from '../../types/scenario';

const BASE = 'https://confluence.bri.co.id';
const PAT: ConfluenceAuth = { kind: 'pat', token: 'pat-secret' };
const FOLDER_ID = '123';
const TC_NAME = 'Login Menggunakan Username dan Password Terdaftar';

type Reply = { status?: number; body?: unknown; throws?: boolean };
type Call = { method: string; url: string };

/** Fetch palsu: balasan ditentukan dari URL dan metode, setiap panggilan dicatat. */
function setup(route: (method: string, url: string) => Reply) {
  const calls: Call[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    const method = init?.method ?? 'GET';
    calls.push({ method, url });
    const reply = route(method, url);
    if (reply.throws) throw new TypeError('Network request failed');
    return {
      status: reply.status ?? 200,
      type: 'basic',
      headers: { get: (n: string) => (n.toLowerCase() === 'content-type' ? 'application/json' : null) },
      text: async () => JSON.stringify(reply.body ?? {}),
    } as unknown as Response;
  };
  const client = createConfluenceClient({ allowedHostSuffixes: ['.bri.co.id'] }, fetchImpl);
  return { client, calls };
}

/** Rute standar: folder 123 ada di space QA, pencarian judul memakai `search`. */
function folderRoute(search: Reply): (method: string, url: string) => Reply {
  return (_method, url) => {
    if (url.includes(`/rest/api/content/${FOLDER_ID}?`)) {
      return { body: { id: FOLDER_ID, space: { key: 'QA' } } };
    }
    if (url.includes('spaceKey=')) return search;
    return { status: 500 };
  };
}

const SEARCH_HIT: Reply = { body: { results: [{ id: '999', space: { key: 'QA' } }] } };
const SEARCH_MISS: Reply = { body: { results: [] } };

describe('findScPageInFolder', () => {
  it('returns found with pageId and url when the SC title exists in the folder space', async () => {
    const { client, calls } = setup(folderRoute(SEARCH_HIT));
    const r = await findScPageInFolder(client, BASE, PAT, FOLDER_ID, 'SC - Proyek');
    expect(r).toEqual({
      ok: true,
      value: { found: true, pageId: '999', url: `${BASE}/pages/viewpage.action?pageId=999` },
    });
    expect(calls.every((c) => c.method === 'GET')).toBe(true);
  });

  it('returns found false when no page has the SC title', async () => {
    const { client } = setup(folderRoute(SEARCH_MISS));
    const r = await findScPageInFolder(client, BASE, PAT, FOLDER_ID, 'SC - Proyek');
    expect(r).toEqual({ ok: true, value: { found: false } });
  });

  it('searches with the title collapsed and trimmed, so stray spaces do not change the query', async () => {
    const { client, calls } = setup(folderRoute(SEARCH_MISS));
    await findScPageInFolder(client, BASE, PAT, FOLDER_ID, '  SC   -  Proyek  ');
    const search = calls.find((c) => c.url.includes('spaceKey='));
    expect(search?.url).toContain(`title=${encodeURIComponent('SC - Proyek')}`);
  });

  it('returns a network error without throwing and makes no write request', async () => {
    const { client, calls } = setup((_m, url) =>
      url.includes(`/rest/api/content/${FOLDER_ID}?`)
        ? { body: { id: FOLDER_ID, space: { key: 'QA' } } }
        : { throws: true },
    );
    const r = await findScPageInFolder(client, BASE, PAT, FOLDER_ID, 'SC - Proyek');
    expect(r).toEqual({
      ok: false,
      error: { kind: 'network' },
      message: CONFLUENCE_MESSAGES.network,
    });
    expect(calls.some((c) => c.method !== 'GET')).toBe(false);
  });

  it('returns a 401 error from the title search and makes no write request', async () => {
    const { client, calls } = setup(folderRoute({ status: 401, body: {} }));
    const r = await findScPageInFolder(client, BASE, PAT, FOLDER_ID, 'SC - Proyek');
    expect(r).toEqual({
      ok: false,
      error: { kind: 'http', status: 401, duplicateTitle: false },
      message: CONFLUENCE_MESSAGES.tokenInvalid,
    });
    expect(calls.some((c) => c.method !== 'GET')).toBe(false);
  });

  it('returns a 404 error when the folder page does not exist', async () => {
    const { client, calls } = setup(() => ({ status: 404, body: {} }));
    const r = await findScPageInFolder(client, BASE, PAT, FOLDER_ID, 'SC - Proyek');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toBe(CONFLUENCE_MESSAGES.notFound);
    expect(calls).toHaveLength(1);
  });

  it('refuses an empty title without calling Confluence', async () => {
    const { client, calls } = setup(folderRoute(SEARCH_MISS));
    const r = await findScPageInFolder(client, BASE, PAT, FOLDER_ID, '   ');
    expect(r.ok).toBe(false);
    expect(calls).toHaveLength(0);
  });
});

// ---------- Pencocokan TC ----------

function tc(id: string, name: string): ScenarioTestCase {
  return {
    id,
    projectId: 'p1',
    functionName: 'Login',
    name,
    testData: 'Username',
    steps: ['Masukkan Username'],
    expectedResult: 'Login Sukses',
    order: 1,
  };
}

function evidence(): EvidenceItem {
  return {
    id: 'e1',
    testCaseId: 't1',
    type: 'image',
    uri: 'file:///evidence/a.jpg',
    device: 'Huawei',
    capturedAt: '2025-01-01T00:00:00.000Z',
  };
}

function runOf(results: { id: string; result: RunResult | null }[]): ProjectRun {
  return {
    id: 'r1',
    projectId: 'p1',
    title: 'Proyek',
    productId: 'brimo',
    finishedAt: '2025-01-01T00:00:00.000Z',
    confirmedAt: '2025-01-01T00:00:00.000Z',
    testerPersonalNumber: '12345',
    testerDisplayName: null,
    results: results.map((r) => ({ scenarioTestCaseId: r.id, result: r.result, evidence: [] })),
    pass: 0,
    fail: 0,
    blocked: 0,
    total: results.length,
    confluence: { status: 'none' } as unknown as ProjectRun['confluence'],
  };
}

/** Badan halaman SC yang dibangun oleh aplikasi sendiri, supaya format yang diuji sama dengan format kirim. */
function pageBodyFor(names: string[]): string {
  const cases = names.map((n, i) => tc(`t${i + 1}`, n));
  const run = runOf(names.map((_, i) => ({ id: `t${i + 1}`, result: 'Pass' as RunResult })));
  return buildConfluenceStorageBody({ run, testCases: cases, deviceLabels: ['Huawei'] });
}

/** Baris "No. Test Case" tulis tangan, untuk menguji toleransi spasi dan format judul. */
function handBody(noValues: string[]): string {
  const rows = noValues
    .map((v) => `<tr><td><strong>No. Test Case</strong></td><td>${v}</td></tr>`)
    .join('');
  return `<table><tbody>${rows}</tbody></table>`;
}

describe('findTcSectionsOnPage', () => {
  const body = pageBodyFor([TC_NAME, 'Logout dari Profil', 'Reset Password']);

  it('matches every TC by number and reports its position on the page', () => {
    const r = findTcSectionsOnPage(body, [
      { testCaseNo: 1, title: TC_NAME },
      { testCaseNo: 2, title: 'Logout dari Profil' },
      { testCaseNo: 3, title: 'Reset Password' },
    ]);
    expect(r.missing).toEqual([]);
    expect([...r.sections.keys()]).toEqual([1, 2, 3]);
    expect(r.sections.get(2)?.position).toBe(2);
    expect(r.sections.get(3)?.heading).toContain('TC03');
  });

  it('lists a TC that the page does not contain as missing and names it by number', () => {
    const r = findTcSectionsOnPage(body, [
      { testCaseNo: 2, title: 'Logout dari Profil' },
      { testCaseNo: 7, title: 'Tidak ada di halaman' },
    ]);
    expect(r.sections.has(2)).toBe(true);
    expect(r.missing).toEqual([7]);
  });

  it('falls back to the normalized title only for a hand-written row with no TC number (app-built rows keep only "TCxx - " in No. Test Case, Requirement 54.1)', () => {
    const page = handBody([TC_NAME]);
    const r = findTcSectionsOnPage(page, [{ testCaseNo: 9, title: '  login  menggunakan username   dan password terdaftar ' }]);
    expect(r.missing).toEqual([]);
    expect(r.sections.get(9)?.position).toBe(1);
  });

  it('does not match by title against an app-built row, whose No. Test Case cell has no title (Requirement 54.1)', () => {
    const r = findTcSectionsOnPage(body, [{ testCaseNo: 9, title: TC_NAME }]);
    expect(r.missing).toEqual([9]);
  });

  it('tolerates spacing, case, and Jira key variations in the page text', () => {
    const page = handBody([
      'tc 1 : QA-9 -   Nama   Pertama',
      'TC002 - Nama Kedua',
      'TC  3  -  Nama &amp; Ketiga',
    ]);
    const r = findTcSectionsOnPage(page, [
      { testCaseNo: 1, title: 'x' },
      { testCaseNo: 2, title: 'x' },
      { testCaseNo: 3, title: 'x' },
    ]);
    expect(r.missing).toEqual([]);
    expect(r.sections.get(3)?.position).toBe(3);
  });

  it('reports every TC missing for a page without test case rows', () => {
    const r = findTcSectionsOnPage('<p>Halaman kosong</p>', [
      { testCaseNo: 1, title: TC_NAME },
      { testCaseNo: 2, title: 'Lain' },
    ]);
    expect(r.sections.size).toBe(0);
    expect(r.missing).toEqual([1, 2]);
  });

  it('finds TC rows inside Confluence layout sections (Requirement 20.7)', () => {
    // Halaman yang dibuat aplikasi: setiap TC ada di dalam satu <ac:layout> section.
    expect(body.split('<ac:layout-cell>').length - 1).toBe(3);
    const r = findTcSectionsOnPage(body, [
      { testCaseNo: 1, title: TC_NAME },
      { testCaseNo: 2, title: 'Logout dari Profil' },
      { testCaseNo: 3, title: 'Reset Password' },
    ]);
    expect(r.missing).toEqual([]);
    expect(r.sections.get(1)?.position).toBe(1);
    expect(r.sections.get(3)?.position).toBe(3);

    // Tabel tulisan tangan yang dibungkus layout juga tetap dikenali, dengan nomor TC dari sel No. Test Case.
    const wrapped = `<ac:layout><ac:layout-section ac:type="single"><ac:layout-cell>${handBody([
      'TC05 - Nama Lima',
    ])}<p><em>--copy end--</em></p></ac:layout-cell></ac:layout-section></ac:layout>`;
    const w = findTcSectionsOnPage(wrapped, [{ testCaseNo: 5, title: 'x' }]);
    expect(w.missing).toEqual([]);
    expect(w.sections.get(5)?.position).toBe(1);
  });

  it('does not match a TC whose title is empty against a blank name', () => {
    const r = findTcSectionsOnPage(handBody(['TC01 - ']), [{ testCaseNo: 5, title: '   ' }]);
    expect(r.missing).toEqual([5]);
  });

  it('matches TC numbers at any count, with padding and spacing variants (Property)', () => {
    const formats: ((i: number) => string)[] = [
      (i) => `TC${String(i).padStart(2, '0')}`,
      (i) => `TC${i}`,
      (i) => `tc ${String(i).padStart(3, '0')}`,
      (i) => `TC  ${i}  -  Nama ${i}`,
    ];
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 8 }),
        fc.array(fc.integer({ min: 0, max: formats.length - 1 }), { minLength: 8, maxLength: 8 }),
        (n, styles) => {
          const page = handBody(Array.from({ length: n }, (_, k) => formats[styles[k]](k + 1)));
          const asked = Array.from({ length: n + 2 }, (_, k) => ({ testCaseNo: k + 1, title: 'zz' }));
          const r = findTcSectionsOnPage(page, asked);
          for (let i = 1; i <= n; i++) {
            if (r.sections.get(i)?.position !== i) return false;
          }
          return r.missing.length === 2 && r.missing[0] === n + 1 && r.missing[1] === n + 2;
        },
      ),
      { numRuns: 100 },
    );
  });
});
