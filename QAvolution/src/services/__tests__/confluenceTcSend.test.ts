// Phase 9 task 32.2: kirim evidence dan status per TC ke halaman SC yang sudah ada.
// Memakai klien Confluence asli dengan fetch palsu dan unggah palsu, tanpa jaringan.
import { createConfluenceClient } from '../confluence';
import type { FetchLike, UploadLike, UploadRequest } from '../confluence';
import { sendTcEvidence } from '../confluencePublish';
import type { PublishDeps, TcEvidenceInput } from '../confluencePublish';
import { buildConfluenceStorageBody, resultCell } from '../../utils/confluenceBody';
import type { AttachmentPlanItem } from '../../utils/confluenceBody';
import { applyTcUpdates } from '../../utils/confluenceTcUpdate';
import type { RunTestCaseResult, ScenarioTestCase } from '../../types/scenario';

const BASE = 'https://confluence.bri.co.id';
const PAGE = 'PAGE9';
const FOLDER = `${BASE}/spaces/MOA/pages/1000/Folder`;
const TITLE = 'Fast Onboarding BRImo';
const SC_TITLE = 'SC - Fast Onboarding BRImo';
const LABELS = ['Android', 'iOS', 'Huawei'] as const;
const NOW = new Date('2025-03-04T05:06:07.000Z');

type Sent = { method: string; url: string; body?: string };

/**
 * Fetch palsu untuk halaman SC `PAGE9`. Rute dicocokkan dengan "METODE path" (tanpa host).
 * Setiap panggilan dicatat agar tes bisa memeriksa tulisan yang dikirim.
 */
function fakeConfluence(body: string, putStatus = 200) {
  const sent: Sent[] = [];
  const routes: Record<string, { status: number; json: unknown }> = {
    'GET /rest/api/user/current': { status: 200, json: { displayName: 'Tester', username: 'tester' } },
    [`GET /rest/api/content/${PAGE}?expand=body.storage`]: {
      status: 200,
      json: { id: PAGE, body: { storage: { value: body, representation: 'storage' } } },
    },
    [`GET /rest/api/content/${PAGE}?expand=version`]: {
      status: 200,
      json: { id: PAGE, title: SC_TITLE, version: { number: 3 } },
    },
    [`PUT /rest/api/content/${PAGE}`]: { status: putStatus, json: { id: PAGE } },
  };
  const fetchImpl: FetchLike = async (url, init) => {
    const method = init?.method ?? 'GET';
    sent.push({ method, url, body: typeof init?.body === 'string' ? init.body : undefined });
    const route = routes[`${method} ${url.slice(BASE.length)}`];
    const status = route ? route.status : 404;
    const json = route ? route.json : {};
    return {
      status,
      type: 'basic',
      headers: { get: (n: string) => (n.toLowerCase() === 'content-type' ? 'application/json' : null) },
      text: async () => JSON.stringify(json),
    } as unknown as Response;
  };
  return { sent, fetchImpl };
}

/** Unggah palsu: setiap berkas dicatat dan dianggap berhasil (HTTP 200). */
function fakeUploads() {
  const uploads: UploadRequest[] = [];
  const upload: UploadLike = async (req) => {
    uploads.push(req);
    return { status: 200, headers: {}, body: '{}' };
  };
  return { uploads, upload };
}

function setup(body: string, putStatus = 200) {
  const page = fakeConfluence(body, putStatus);
  const up = fakeUploads();
  const client = createConfluenceClient({ allowedHostSuffixes: ['.bri.co.id'] }, page.fetchImpl, undefined, up.upload);
  const deps: PublishDeps = {
    client,
    allowedHostSuffixes: ['.bri.co.id'],
    deviceLabels: LABELS,
    session: { tokenId: 'SESS' },
    loadToken: async () => ({ token: 'pat-test-token' }),
    fileExists: async () => true,
    fileSize: async () => 10,
    save: () => undefined,
    now: () => NOW,
  };
  return { deps, sent: page.sent, uploads: up.uploads };
}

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

const TCS = [tc(1), tc(2), tc(3)];

/** Hasil satu TC. `device` null berarti tanpa evidence. */
function res(n: number, result: RunTestCaseResult['result'], device: string | null): RunTestCaseResult {
  return {
    scenarioTestCaseId: `tc${n}`,
    result,
    evidence:
      device === null
        ? []
        : [
            {
              id: `E${n}`,
              testCaseId: `tc${n}`,
              type: 'image',
              uri: `file:///evidence/t${n}.jpg`,
              device,
              capturedAt: '2025-03-04T05:00:00.000Z',
            },
          ],
  };
}

/** Halaman SC awal: semua TC NOT RUN, tanpa baris Screen Capture. */
function skeletonBody(testCases: ScenarioTestCase[] = TCS): string {
  return buildConfluenceStorageBody({
    run: { results: testCases.map((t) => ({ scenarioTestCaseId: t.id, result: null, evidence: [] })) },
    testCases,
    deviceLabels: LABELS,
  });
}

function inputOf(over: Partial<TcEvidenceInput>): TcEvidenceInput {
  return {
    results: [],
    testCases: TCS,
    projectTitle: TITLE,
    folderUrl: FOLDER,
    pageId: PAGE,
    testCaseNos: [1, 2, 3],
    ...over,
  };
}

/** Nilai `storage` pada PUT pertama. Melempar bila tidak ada PUT. */
function putJson(sent: Sent[]): { title: string; version: { number: number }; value: string } {
  const put = sent.find((s) => s.method === 'PUT');
  if (!put?.body) throw new Error('tidak ada PUT halaman');
  const json = JSON.parse(put.body) as {
    title: string;
    version: { number: number };
    body: { storage: { value: string } };
  };
  return { title: json.title, version: json.version, value: json.body.storage.value };
}

/** Isi tabel tiap TC, berurutan: indeks 0 untuk TC01. */
function tables(storage: string): string[] {
  return storage.split('<table>').slice(1);
}

function countOf(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

function planItem(n: number, device: string, idx: number): AttachmentPlanItem {
  return {
    testCaseNo: n,
    evidenceId: `E${n}${idx}`,
    uri: `file:///evidence/x${n}${idx}.jpg`,
    device,
    kind: 'image',
    filename: `TC${String(n).padStart(2, '0')}_${device}_${idx}.jpg`,
    contentType: 'image/jpeg',
  };
}

describe('Phase 9 task 32.2: kirim per TC', () => {
  it('mengunggah evidence TC itu dan mengubah kolom Result TC itu saja, lalu menaikkan versi halaman', async () => {
    const f = setup(skeletonBody());
    const out = await sendTcEvidence(
      inputOf({ results: [res(1, 'Pass', 'Android'), res(2, 'Fail', 'Huawei'), res(3, 'Blocked', null)], testCaseNos: [1] }),
      f.deps,
    );

    expect(out.ok).toBe(true);
    expect(f.uploads.map((u) => u.filename)).toEqual(['TC01_Android_1.jpg']);
    expect(f.uploads.every((u) => u.url === `${BASE}/rest/api/content/${PAGE}/child/attachment`)).toBe(true);

    const put = putJson(f.sent);
    expect(put.title).toBe(SC_TITLE);
    expect(put.version.number).toBe(4);
    const parts = tables(put.value);
    expect(parts[0]).toContain(resultCell('Pass'));
    expect(parts[1]).toContain(resultCell(null));
    expect(parts[2]).toContain(resultCell(null));
  });

  it('tidak membuat halaman baru (tidak ada POST ke /rest/api/content)', async () => {
    const f = setup(skeletonBody());
    await sendTcEvidence(inputOf({ results: [res(1, 'Pass', 'Android')], testCaseNos: [1] }), f.deps);
    expect(f.sent.some((s) => s.method === 'POST' && s.url === `${BASE}/rest/api/content`)).toBe(false);
  });
});

describe('Phase 9 task 32.2: kirim semua', () => {
  it('memproses semua TC yang cocok dan menulis halaman satu kali', async () => {
    const f = setup(skeletonBody());
    const out = await sendTcEvidence(
      inputOf({
        results: [res(1, 'Pass', 'Android'), res(2, 'Fail', 'Huawei'), res(3, 'Blocked', null)],
        testCaseNos: [1, 2, 3],
      }),
      f.deps,
    );

    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.items.map((i) => [i.testCaseNo, i.status])).toEqual([
      [1, 'sent'],
      [2, 'sent'],
      [3, 'no_evidence'],
    ]);
    expect(f.uploads.map((u) => u.filename)).toEqual(['TC01_Android_1.jpg', 'TC02_Huawei_1.jpg']);
    expect(f.sent.filter((s) => s.method === 'PUT')).toHaveLength(1);

    const parts = tables(putJson(f.sent).value);
    expect(parts[0]).toContain(resultCell('Pass'));
    expect(parts[1]).toContain(resultCell('Fail'));
    expect(parts[2]).toContain(resultCell('Blocked'));
  });

  it('TC yang tidak cocok di halaman tidak dikirim dan tidak mengubah halaman', async () => {
    // Halaman hanya memuat TC 1 dan 2. TC 3 punya evidence, tetapi tidak boleh terkirim.
    const f = setup(skeletonBody([tc(1), tc(2)]));
    const out = await sendTcEvidence(
      inputOf({
        results: [res(1, 'Pass', 'Android'), res(2, 'Fail', 'Huawei'), res(3, 'Pass', 'iOS')],
        testCaseNos: [1, 2, 3],
      }),
      f.deps,
    );

    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.items.map((i) => [i.testCaseNo, i.status])).toEqual([
      [1, 'sent'],
      [2, 'sent'],
      [3, 'not_found'],
    ]);
    expect(f.uploads.map((u) => u.filename)).toEqual(['TC01_Android_1.jpg', 'TC02_Huawei_1.jpg']);
    expect(putJson(f.sent).value).not.toContain('TC03');
  });
});

describe('Phase 9 task 32.2: project tanpa halaman SC', () => {
  it('tanpa pageId: pageMissing tanpa satu pun panggilan jaringan, dan tidak ada halaman dibuat', async () => {
    const f = setup(skeletonBody());
    const out = await sendTcEvidence(
      inputOf({ pageId: undefined, results: [res(1, 'Pass', 'Android')], testCaseNos: [1] }),
      f.deps,
    );

    expect(out).toMatchObject({ ok: false, reason: 'pageMissing' });
    expect(f.sent).toHaveLength(0);
    expect(f.uploads).toHaveLength(0);
  });
});

describe('Phase 9 task 32.2: Screen Capture dan kegagalan tulis', () => {
  it('menambah baris Screen Capture (device) bila evidence device itu baru di section TC', async () => {
    const f = setup(skeletonBody());
    await sendTcEvidence(inputOf({ results: [res(1, 'Pass', 'Android')], testCaseNos: [1] }), f.deps);

    const first = tables(putJson(f.sent).value)[0];
    expect(first).toContain('<strong>Screen Capture (Android)</strong>');
    expect(first).toContain('ri:filename="TC01_Android_1.jpg"');
    expect(first).not.toContain('Screen Capture (iOS)');
  });

  it('gagal menulis halaman: evidence tetap terkirim dan pageError terisi', async () => {
    const f = setup(skeletonBody(), 403);
    const out = await sendTcEvidence(inputOf({ results: [res(1, 'Pass', 'Android')], testCaseNos: [1] }), f.deps);

    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.items).toEqual([{ testCaseNo: 1, status: 'sent', failures: [] }]);
    expect(f.uploads).toHaveLength(1);
    expect(out.pageError).toBeDefined();
  });

  it('Result null tidak menimpa hasil lama di halaman', async () => {
    const body = buildConfluenceStorageBody({
      run: { results: [{ scenarioTestCaseId: 'tc1', result: 'Pass', evidence: [] }] },
      testCases: [tc(1)],
      deviceLabels: LABELS,
    });
    const f = setup(body);
    await sendTcEvidence(
      inputOf({ testCases: [tc(1)], results: [res(1, null, 'Android')], testCaseNos: [1] }),
      f.deps,
    );

    const first = tables(putJson(f.sent).value)[0];
    expect(first).toContain(resultCell('Pass'));
    expect(first).toContain('ri:filename="TC01_Android_1.jpg"');
  });
});

describe('Phase 11 task 9.1: nama lampiran unik per PN', () => {
  it('dua user mengirim TC01 Android: keduanya terunggah dan tampil di halaman tanpa saling melewati', async () => {
    const a = setup(skeletonBody());
    const outA = await sendTcEvidence(
      inputOf({ results: [res(1, 'Pass', 'Android')], testCaseNos: [1], testerPn: '9018-7245' }),
      a.deps,
    );
    expect(outA.ok).toBe(true);
    expect(a.uploads.map((u) => u.filename)).toEqual(['TC01_Android_1_90187245.jpg']);
    const afterA = putJson(a.sent).value;

    // User kedua membaca halaman yang sudah memuat evidence user pertama.
    const b = setup(afterA);
    const outB = await sendTcEvidence(
      inputOf({ results: [res(1, 'Pass', 'Android')], testCaseNos: [1], testerPn: '22223333' }),
      b.deps,
    );
    expect(outB.ok).toBe(true);
    if (!outB.ok) return;
    expect(outB.items).toEqual([{ testCaseNo: 1, status: 'sent', failures: [] }]);
    expect(b.uploads.map((u) => u.filename)).toEqual(['TC01_Android_1_22223333.jpg']);
    const first = tables(putJson(b.sent).value)[0];
    expect(first).toContain('ri:filename="TC01_Android_1_90187245.jpg"');
    expect(first).toContain('ri:filename="TC01_Android_1_22223333.jpg"');
  });
});

describe('Phase 11 task 15.1: kirim hanya status tanpa unggah ulang', () => {
  /** Dua evidence Android milik TC 1: E1 sudah terkirim, E1b baru. */
  function twoEvidence(result: RunTestCaseResult['result']): RunTestCaseResult {
    const base = res(1, result, 'Android');
    return {
      ...base,
      evidence: [
        base.evidence[0],
        { ...base.evidence[0], id: 'E1b', uri: 'file:///evidence/t1b.jpg' },
      ],
    };
  }

  it('TC yang semua evidence-nya sudah terkirim: Result ditulis (Pass ke Fail) tanpa satu pun unggahan', async () => {
    const passed = buildConfluenceStorageBody({
      run: { results: [{ scenarioTestCaseId: 'tc1', result: 'Pass', evidence: [] }] },
      testCases: [tc(1)],
      deviceLabels: LABELS,
    });
    const f = setup(passed);
    const out = await sendTcEvidence(
      inputOf({ testCases: [tc(1)], results: [res(1, 'Fail', 'Android')], testCaseNos: [1], sentEvidenceIds: ['E1'] }),
      f.deps,
    );

    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.pageError).toBeUndefined();
    expect(out.items).toEqual([{ testCaseNo: 1, status: 'no_evidence', failures: [] }]);
    expect(f.uploads).toHaveLength(0);
    const first = tables(putJson(f.sent).value)[0];
    expect(first).toContain(resultCell('Fail'));
    expect(first).not.toContain(resultCell('Pass'));
  });

  it('evidence baru di TC yang sudah punya evidence terkirim: hanya yang baru diunggah, nama mengikuti nomor urut semula', async () => {
    const f = setup(skeletonBody([tc(1)]));
    const out = await sendTcEvidence(
      inputOf({ testCases: [tc(1)], results: [twoEvidence('Pass')], testCaseNos: [1], sentEvidenceIds: ['E1'] }),
      f.deps,
    );

    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.items).toEqual([{ testCaseNo: 1, status: 'sent', failures: [] }]);
    expect(f.uploads.map((u) => u.filename)).toEqual(['TC01_Android_2.jpg']);
  });

  it('tanpa sentEvidenceIds semua evidence diunggah seperti sebelumnya', async () => {
    const f = setup(skeletonBody([tc(1)]));
    await sendTcEvidence(inputOf({ testCases: [tc(1)], results: [twoEvidence('Pass')], testCaseNos: [1] }), f.deps);
    expect(f.uploads.map((u) => u.filename)).toEqual(['TC01_Android_1.jpg', 'TC01_Android_2.jpg']);
  });

  it('status NOT RUN dengan semua evidence terkirim: tidak ada unggahan dan halaman tidak ditulis', async () => {
    const f = setup(skeletonBody([tc(1)]));
    const out = await sendTcEvidence(
      inputOf({ testCases: [tc(1)], results: [res(1, null, 'Android')], testCaseNos: [1], sentEvidenceIds: ['E1'] }),
      f.deps,
    );
    expect(out.ok).toBe(true);
    expect(f.uploads).toHaveLength(0);
    expect(f.sent.filter((s) => s.method === 'PUT')).toHaveLength(0);
  });
});

describe('applyTcUpdates (pembaruan section TC, murni)', () => {
  it('menambah berkas ke baris device yang sudah ada dan menghapus placeholder "-"', () => {
    // TC 1 punya evidence Android. TC 2 tidak, sehingga baris Android TC 2 berisi placeholder.
    const body = buildConfluenceStorageBody({
      run: {
        results: [
          { scenarioTestCaseId: 'tc1', result: null, evidence: [{ id: 'E1', testCaseId: 'tc1', type: 'image', uri: 'file:///a.jpg', device: 'Android', capturedAt: 'x' }] },
          { scenarioTestCaseId: 'tc2', result: null, evidence: [] },
        ],
      },
      testCases: [tc(1), tc(2)],
      deviceLabels: LABELS,
    });
    expect(tables(body)[1]).toContain('<p>-</p>');

    const next = applyTcUpdates(body, [{ position: 2, result: null, attachments: [planItem(2, 'Android', 1)] }]);
    const parts = tables(next);
    expect(parts[1]).toContain('ri:filename="TC02_Android_1.jpg"');
    expect(parts[1]).not.toContain('<p>-</p>');
    expect(parts[0]).toBe(tables(body)[0]);
    // Pembungkus section layout tidak berubah: jumlahnya tetap dan tiap TC tetap satu section.
    expect(next.split('<ac:layout-cell>').length - 1).toBe(2);
    expect(next.split('</ac:layout-cell></ac:layout-section></ac:layout>').length - 1).toBe(2);
  });

  it('capture yang ditambahkan kemudian masuk paragraf yang sama dengan capture lama, sehingga tetap berderet (Requirement 51)', () => {
    const body = skeletonBody([tc(1)]);
    const once = applyTcUpdates(body, [{ position: 1, result: null, attachments: [planItem(1, 'iOS', 1)] }]);
    const next = applyTcUpdates(once, [{ position: 1, result: null, attachments: [planItem(1, 'iOS', 2)] }]);
    const paragraphs = next.match(/<p><ac:image[\s\S]*?<\/p>/g) ?? [];
    expect(paragraphs).toHaveLength(1);
    expect(paragraphs[0]).toContain(
      'TC01_iOS_1.jpg"/></ac:image> <ac:image ac:width="225"><ri:attachment ri:filename="TC01_iOS_2.jpg"/></ac:image></p>',
    );
  });

  it('menemukan sel Result di dalam layout dan mengubahnya tanpa merusak pembungkus', () => {
    const body = skeletonBody([tc(1)]);
    const next = applyTcUpdates(body, [{ position: 1, result: 'Fail', attachments: [] }]);
    expect(next).toContain(resultCell('Fail'));
    expect(next).not.toContain(resultCell(null));
    // Heading halaman SC ada sekali di depan TC 01 (Requirement 27), lalu pembungkus layout TC tetap.
    expect(
      next.startsWith(
        '<p><strong>TEST SCENARIO DETAIL &amp; SCREEN CAPTURE</strong></p><ac:layout><ac:layout-section ac:type="single"><ac:layout-cell>',
      ),
    ).toBe(true);
    expect(next.endsWith('</ac:layout-cell></ac:layout-section></ac:layout>')).toBe(true);
  });

  it('kirim ulang berkas yang sama tidak menambah paragraf kedua', () => {
    const body = skeletonBody([tc(1)]);
    const once = applyTcUpdates(body, [{ position: 1, result: 'Pass', attachments: [planItem(1, 'iOS', 1)] }]);
    const twice = applyTcUpdates(once, [{ position: 1, result: 'Pass', attachments: [planItem(1, 'iOS', 1)] }]);
    expect(countOf(twice, 'ri:filename="TC01_iOS_1.jpg"')).toBe(1);
    expect(twice).toBe(once);
  });

  it('tanpa pembaruan mengembalikan body yang sama', () => {
    const body = skeletonBody();
    expect(applyTcUpdates(body, [])).toBe(body);
  });
});
