import fc from 'fast-check';
import { buildConfluenceStorageBody, existingNamesOf } from '../confluenceBody';
import { parseScEvidence, parseScPage } from '../confluenceTcParse';
import {
  scDocumentFromPage,
  scDocumentFromProject,
  type ScDocument,
  type ScDocumentFromProjectInput,
  type ScDocumentMeta,
  type ScResult,
} from '../scDocument';
import { DEVICE_LABELS } from '../../constants/config';
import type { RunTestCaseResult, ScenarioTestCase } from '../../types/scenario';

const NUM_RUNS = 100;

const PAGE_META: ScDocumentMeta = {
  title: 'Halaman',
  productName: null,
  status: null,
  testerPn: null,
  exportedAt: '2025-01-01T00:00:00.000Z',
};

// ---------- Generator ----------

// Karakter khusus XML, teks berbentuk entitas, dan unicode (termasuk pasangan surrogate).
// Tanpa tab, CR, dan spasi unicode: parser memperlakukannya sebagai pemformatan sumber atau spasi tepi.
const UNITS = [
  ...'abcXYZ019 -_.,:;/()',
  '&',
  '<',
  '>',
  '"',
  "'",
  'é',
  'ß',
  '漢',
  '字',
  '😀',
  '&amp;',
  '&lt;',
  '&#65;',
  '&nbsp;',
];
const unitArb = fc.constantFrom(...UNITS);

// Satu baris tanpa spasi tepi dan tidak kosong.
const lineArb = fc
  .string({ unit: unitArb, minLength: 1, maxLength: 12 })
  .map((s) => s.trim())
  .filter((s) => s !== '');
// Teks multi-baris tanpa baris kosong; boleh kosong seluruhnya.
const textArb = fc.array(lineArb, { maxLength: 3 }).map((ls) => ls.join('\n'));
const nonEmptyTextArb = fc.array(lineArb, { minLength: 1, maxLength: 3 }).map((ls) => ls.join('\n'));

const tcTextArb = fc.record({
  functionName: textArb,
  name: textArb,
  testData: textArb,
  steps: fc.array(nonEmptyTextArb, { maxLength: 3 }),
  expectedResult: textArb,
});

const resultArb = fc.constantFrom<ScResult>('Pass', 'Fail', 'Blocked', null);

// Device katalog dan di luar katalog (satu baris, tanpa spasi tepi).
const foreignDeviceArb = fc
  .oneof(
    fc.constantFrom('Fold', 'Tablet', 'Fold & Flip', 'Tab <S9> "Pro"'),
    fc.string({ unit: unitArb, maxLength: 8 }).map((s) => s.trim()),
  )
  .filter((s) => !DEVICE_LABELS.includes(s));
const deviceArb = fc.oneof(fc.constantFrom(...DEVICE_LABELS), foreignDeviceArb);
const extArb = fc.constantFrom('jpg', 'png', 'heic', 'JPEG', 'mp4', 'mov', '');

type EvSpec = { device: string; type: 'image' | 'video'; ext: string };
type RowSpec = { result: ScResult; evidence: EvSpec[] };

const rowArb: fc.Arbitrary<RowSpec> = fc.record({
  result: resultArb,
  evidence: fc.array(
    fc.record({ device: deviceArb, type: fc.constantFrom<'image' | 'video'>('image', 'video'), ext: extArb }),
    { maxLength: 4 },
  ),
});

// Nilai jiraTestKeys: kosong, key, link browse, dan string acak (satu baris).
const jiraUnitArb = fc.constantFrom(...UNITS, '?', '#', '/', '-');
const jiraValueArb = fc.oneof(
  fc.constantFrom('', '   ', 'SQA-1', 'https://jira.bri.co.id/browse/SQABRIMO26-77?focusedId=1'),
  fc
    .tuple(fc.constantFrom('SQABRIMO26', 'ABC', 'QA'), fc.integer({ min: 1, max: 99999 }))
    .map(([p, n]) => `${p}-${n}`),
  fc.string({ unit: jiraUnitArb, maxLength: 10 }),
);

const testerPnArb = fc.oneof(
  fc.constantFrom<string | null>(null, '', '9018-7245', '90187245'),
  fc.string({ maxLength: 10 }),
);

// Nama terkirim: bentuk evidence sah (bisa bentrok dengan rencana), kosong, atau string acak tanpa spasi tepi.
const sentNameArb = fc.oneof(
  fc.constant(''),
  fc
    .tuple(
      fc.integer({ min: 1, max: 5 }),
      fc.constantFrom('Android', 'iOS', 'Fold'),
      fc.integer({ min: 1, max: 4 }),
      fc.constantFrom('', '_90187245'),
    )
    .map(([tc, d, n, pn]) => `TC${String(tc).padStart(2, '0')}_${d}_${n}${pn}.jpg`),
  lineArb,
);

const deviceLabelsArb = fc.constantFrom<readonly string[] | undefined>(undefined, DEVICE_LABELS, ['Huawei', 'iOS'], []);

type Case = { input: ScDocumentFromProjectInput; results: RunTestCaseResult[] };

const caseArb: fc.Arbitrary<Case> = fc.array(rowArb, { maxLength: 5 }).chain((rows) => {
  const evidenceIds = rows.flatMap((row, i) => row.evidence.map((_, j) => `e${i}-${j}`));
  return fc
    .record({
      texts: fc.array(tcTextArb, { minLength: rows.length, maxLength: rows.length }),
      jiraValues: fc.array(fc.option(jiraValueArb), { minLength: rows.length, maxLength: rows.length }),
      sentNames: fc.option(
        fc.array(fc.option(sentNameArb), { minLength: evidenceIds.length, maxLength: evidenceIds.length }),
      ),
      sentIds: fc.option(fc.subarray(evidenceIds)),
      testerPn: testerPnArb,
      deviceLabels: deviceLabelsArb,
    })
    .map((g): Case => {
      const results: RunTestCaseResult[] = rows.map((row, i) => ({
        scenarioTestCaseId: `tc${i}`,
        result: row.result,
        evidence: row.evidence.map((e, j) => ({
          id: `e${i}-${j}`,
          testCaseId: `tc${i}`,
          type: e.type,
          uri: e.ext === '' ? `file:///evidence/e${i}-${j}` : `file:///evidence/e${i}-${j}.${e.ext}`,
          device: e.device,
          capturedAt: '2025-01-01T00:00:00.000Z',
        })),
      }));
      // Hanya TC yang ada: TC hilang dibaca parser sebagai kosong, bukan MISSING_TEST_CASE.
      const testCases: ScenarioTestCase[] = rows.map((_, i) => ({
        id: `tc${i}`,
        projectId: 'p1',
        order: i + 1,
        ...g.texts[i],
        steps: [...g.texts[i].steps],
      }));

      const jiraTestKeys: Record<string, string> = {};
      g.jiraValues.forEach((v, i) => {
        if (v !== null) jiraTestKeys[`tc${i}`] = v;
      });

      let sentFilenames: Record<string, string> | undefined;
      if (g.sentNames !== null) {
        const names: Record<string, string> = {};
        g.sentNames.forEach((name, k) => {
          if (name !== null) names[evidenceIds[k]] = name;
        });
        sentFilenames = names;
      }

      const input: ScDocumentFromProjectInput = {
        project: {
          title: 'Proyek',
          status: 'Approved',
          jiraTestKeys,
          sentFilenames,
          sentEvidenceIds: g.sentIds ?? undefined,
        },
        testCases,
        run: { results },
        productName: 'BRImo',
        testerPn: g.testerPn,
        deviceLabels: g.deviceLabels,
        now: new Date('2025-03-04T05:06:07.000Z'),
      };
      return { input, results };
    });
});

// Body yang dikirim ke Confluence untuk masukan yang sama (satu sumber nama berkas dengan scDocumentFromProject).
function bodyOf({ input, results }: Case): string {
  return buildConfluenceStorageBody({
    run: { results },
    testCases: [...input.testCases],
    deviceLabels: input.deviceLabels ?? DEVICE_LABELS,
    jiraTestKeys: input.project.jiraTestKeys,
    testerPn: input.testerPn,
    existingFilenames: existingNamesOf(input.project, results, input.testerPn),
  });
}

function pageDocOf(body: string): ScDocument {
  return scDocumentFromPage(parseScPage(body), parseScEvidence(body), PAGE_META);
}

// TC Versi_Lokal tanpa localUri, untuk dibandingkan dengan Versi_Confluence.
function withoutLocalUri(doc: ScDocument): ScDocument['tcs'] {
  return doc.tcs.map((tc) => ({
    ...tc,
    captures: tc.captures.map((c) => ({
      device: c.device,
      items: c.items.map((it) => ({ filename: it.filename, kind: it.kind })),
    })),
  }));
}

// ---------- Properti ----------

describe('Feature: phase12-sc-preview-pdf, Property 5: Round-trip body storage SC_Page', () => {
  // **Validates: Requirements 33.3, 33.12**
  it('buildConfluenceStorageBody lalu parseScPage, parseScEvidence, dan scDocumentFromPage sama dengan scDocumentFromProject', () => {
    fc.assert(
      fc.property(caseArb, (c) => {
        const local = scDocumentFromProject(c.input);
        const page = pageDocOf(bodyOf(c));
        expect(page.source).toBe('confluence');
        expect(page.tcs).toEqual(withoutLocalUri(local));
        expect(page.summary).toEqual(local.summary);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

// ---------- Contoh ----------

function tcOf(id: string, over: Partial<ScenarioTestCase> = {}): ScenarioTestCase {
  return {
    id,
    projectId: 'p1',
    functionName: 'Login',
    name: 'Masuk',
    testData: 'data',
    steps: ['Langkah 1'],
    expectedResult: 'Sesuai',
    order: 1,
    ...over,
  };
}

function evOf(id: string, tcId: string, device: string, type: 'image' | 'video', uri: string) {
  return { id, testCaseId: tcId, type, uri, device, capturedAt: '2025-01-01T00:00:00.000Z' };
}

describe('parseScEvidence: contoh', () => {
  it('sel "-": Input Data kosong dan baris Screen Capture tanpa evidence menghasilkan items []', () => {
    const body = buildConfluenceStorageBody({
      run: {
        results: [
          { scenarioTestCaseId: 'a', result: 'Pass', evidence: [evOf('e1', 'a', 'Android', 'image', 'file:///e1.png')] },
          { scenarioTestCaseId: 'b', result: null, evidence: [] },
        ],
      },
      testCases: [tcOf('a'), tcOf('b', { testData: '' })],
      deviceLabels: DEVICE_LABELS,
    });
    expect(body).toContain('<p>-</p>');
    expect(parseScEvidence(body)).toEqual([
      { position: 1, captures: [{ device: 'Android', items: [{ filename: 'TC01_Android_1.png', kind: 'image' }] }] },
      { position: 2, captures: [{ device: 'Android', items: [] }] },
    ]);
    const doc = pageDocOf(body);
    expect(doc.tcs[1].testData).toBe('');
    expect(doc.tcs[1].captures).toEqual([{ device: 'Android', items: [] }]);
  });

  it('video: <ac:link> dengan ri:attachment menjadi video; tautan halaman dan gambar eksternal dilewati', () => {
    const built = buildConfluenceStorageBody({
      run: {
        results: [
          {
            scenarioTestCaseId: 'a',
            result: 'Fail',
            evidence: [
              evOf('v1', 'a', 'iOS', 'video', 'file:///v1.mov'),
              evOf('i1', 'a', 'iOS', 'image', 'file:///i1.jpg'),
            ],
          },
        ],
      },
      testCases: [tcOf('a')],
      deviceLabels: DEVICE_LABELS,
      testerPn: '9018-7245',
    });
    expect(parseScEvidence(built)).toEqual([
      {
        position: 1,
        captures: [
          {
            device: 'iOS',
            items: [
              { filename: 'TC01_iOS_1_90187245.mov', kind: 'video' },
              { filename: 'TC01_iOS_2_90187245.jpg', kind: 'image' },
            ],
          },
        ],
      },
    ]);

    const manual =
      '<table><tbody>' +
      '<tr><td>No. Test Case</td><td>TC01 : </td></tr>' +
      '<tr><td><p>Screen Capture (Android):</p></td><td>' +
      '<ac:link><ri:page ri:content-title="Lain"/></ac:link>' +
      '<ac:image><ri:url ri:value="https://contoh.id/a.png"/></ac:image>' +
      '<ac:link ac:anchor="x"><ri:attachment ri:filename="TC01_Android_1.mp4" ri:version-at-save="1"/><ac:plain-text-link-body><![CDATA[video]]></ac:plain-text-link-body></ac:link>' +
      '</td></tr></tbody></table>';
    expect(parseScEvidence(manual)).toEqual([
      { position: 1, captures: [{ device: 'Android', items: [{ filename: 'TC01_Android_1.mp4', kind: 'video' }] }] },
    ]);
  });

  it('nama berentitas: label device dan nama berkas dibuka entitasnya, kutip tunggal diterima', () => {
    const body =
      '<table><tbody>' +
      '<tr><td><strong>No. Test Case</strong></td><td>TC01 : </td></tr>' +
      '<tr><td><strong>Screen Capture (Fold &amp; Flip &#233;)</strong></td><td>' +
      '<ac:image ac:width="225"><ri:attachment ri:filename="TC01_Fold&amp;Flip_1.jpg"/></ac:image> ' +
      "<ac:image><ri:attachment ri:filename='TC01_x&#x27;y_2.png'/></ac:image>" +
      '</td></tr></tbody></table>';
    expect(parseScEvidence(body)).toEqual([
      {
        position: 1,
        captures: [
          {
            device: 'Fold & Flip é',
            items: [
              { filename: 'TC01_Fold&Flip_1.jpg', kind: 'image' },
              { filename: "TC01_x'y_2.png", kind: 'image' },
            ],
          },
        ],
      },
    ]);

    // Nama terkirim berisi karakter XML khusus kembali utuh lewat builder.
    const built = buildConfluenceStorageBody({
      run: {
        results: [
          { scenarioTestCaseId: 'a', result: 'Pass', evidence: [evOf('e1', 'a', 'Tab <S9> "Pro"', 'image', 'file:///e1.jpg')] },
        ],
      },
      testCases: [tcOf('a')],
      deviceLabels: DEVICE_LABELS,
      existingFilenames: { e1: `A&B<"'>.jpg` },
    });
    expect(parseScEvidence(built)).toEqual([
      { position: 1, captures: [{ device: 'Tab <S9> "Pro"', items: [{ filename: `A&B<"'>.jpg`, kind: 'image' }] }] },
    ]);
  });

  it('position sama dengan parseScPage: tabel tanpa No. Test Case dilewati, TC tanpa Screen Capture mendapat captures []', () => {
    const body =
      '<table><tbody><tr><td>Screen Capture (Android)</td><td><ac:image><ri:attachment ri:filename="TC09_Android_1.jpg"/></ac:image></td></tr></tbody></table>' +
      '<table><tbody><tr><td>No. Test Case</td><td>TC01 : </td></tr><tr><td>Function</td><td>F</td></tr></tbody></table>' +
      '<table><tbody><tr><td>No. Test Case</td><td>TC02 : </td></tr><tr><td>Screen Capture (iOS)</td><td><ac:image><ri:attachment ri:filename="TC02_iOS_1.jpg"/></ac:image></td></tr></tbody></table>';
    expect(parseScPage(body).map((p) => p.position)).toEqual([1, 2]);
    expect(parseScEvidence(body)).toEqual([
      { position: 1, captures: [] },
      { position: 2, captures: [{ device: 'iOS', items: [{ filename: 'TC02_iOS_1.jpg', kind: 'image' }] }] },
    ]);
  });

  it('masukan bukan string atau tanpa tabel TC menghasilkan [] tanpa throw', () => {
    for (const bad of [undefined, null, 123, {}, [], true]) {
      expect(parseScEvidence(bad as unknown as string)).toEqual([]);
    }
    expect(parseScEvidence('')).toEqual([]);
    expect(parseScEvidence('<p>halo</p>')).toEqual([]);
    expect(scDocumentFromPage([], [], PAGE_META).tcs).toEqual([]);
  });
});
