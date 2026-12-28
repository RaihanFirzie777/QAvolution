import fc from 'fast-check';
import { scDocumentFromProject, type ScDocumentFromProjectInput, type ScResult } from '../scDocument';
import {
  MISSING_TEST_CASE,
  attachmentPlan,
  deviceRowLabels,
  existingNamesOf,
  jiraKeyFromValue,
} from '../confluenceBody';
import { DEVICE_LABELS } from '../../constants/config';
import type { ProjectStatus, RunTestCaseResult, ScenarioTestCase } from '../../types/scenario';

const NUM_RUNS = 100;

// ---------- Generator ----------

const resultArb = fc.constantFrom<ScResult>('Pass', 'Fail', 'Blocked', null);
const statusArb = fc.constantFrom<ProjectStatus>('Draft', 'Approved', 'Completed');

// Device dari katalog, label data lama di luar katalog, dan string acak.
const foreignDeviceArb = fc
  .oneof(fc.constantFrom('Fold', 'Tablet'), fc.string({ minLength: 1, maxLength: 8 }))
  .filter((s) => !DEVICE_LABELS.includes(s));
const deviceArb = fc.oneof(fc.constantFrom(...DEVICE_LABELS), foreignDeviceArb);

// Ekstensi kosong menguji ekstensi bawaan (jpg/mp4) di attachmentPlan.
const extArb = fc.constantFrom('jpg', 'png', 'heic', 'JPEG', 'mp4', 'mov', '');

type EvSpec = { device: string; type: 'image' | 'video'; ext: string };
type RowSpec = { result: ScResult; missing: boolean; evidence: EvSpec[] };

const rowArb: fc.Arbitrary<RowSpec> = fc.record({
  result: resultArb,
  // Sekitar satu dari lima hasil merujuk test case yang tidak ada.
  missing: fc.integer({ min: 0, max: 4 }).map((n) => n === 0),
  evidence: fc.array(
    fc.record({ device: deviceArb, type: fc.constantFrom<'image' | 'video'>('image', 'video'), ext: extArb }),
    { maxLength: 4 },
  ),
});

const textArb = fc.string({ maxLength: 12 });
const tcTextArb = fc.record({
  functionName: textArb,
  name: textArb,
  testData: textArb,
  steps: fc.array(textArb, { minLength: 1, maxLength: 3 }),
  expectedResult: textArb,
});

// Nilai jiraTestKeys: kosong, spasi, key, link browse, dan string acak.
const jiraValueArb = fc.oneof(
  fc.constantFrom('', '   ', 'SQA-1', 'https://jira.bri.co.id/browse/SQABRIMO26-77?focusedId=1'),
  fc.string({ maxLength: 10 }),
);

// Nama terkirim: bentuk evidence yang sah (bisa bentrok dengan rencana), kosong, atau string acak.
const sentNameArb = fc.oneof(
  fc.constant(''),
  fc
    .tuple(fc.integer({ min: 1, max: 5 }), fc.constantFrom('Android', 'iOS', 'Fold'), fc.integer({ min: 1, max: 4 }))
    .map(([tc, d, n]) => `TC${String(tc).padStart(2, '0')}_${d}_${n}.jpg`),
  fc.string({ maxLength: 12 }),
);

const testerPnArb = fc.oneof(fc.constantFrom<string | null>(null, '', '9018-7245', '90187245'), fc.string({ maxLength: 10 }));
const deviceLabelsArb = fc.constantFrom<readonly string[] | undefined>(undefined, DEVICE_LABELS, ['Huawei', 'iOS'], []);

function tcIdOf(i: number, missing: boolean): string {
  return missing ? `gone${i}` : `tc${i}`;
}

function buildResults(rows: readonly RowSpec[]): RunTestCaseResult[] {
  return rows.map((row, i) => ({
    scenarioTestCaseId: tcIdOf(i, row.missing),
    result: row.result,
    evidence: row.evidence.map((e, j) => ({
      id: `e${i}-${j}`,
      testCaseId: tcIdOf(i, row.missing),
      type: e.type,
      uri: e.ext === '' ? `file:///evidence/e${i}-${j}` : `file:///evidence/e${i}-${j}.${e.ext}`,
      device: e.device,
      capturedAt: '2025-01-01T00:00:00.000Z',
    })),
  }));
}

type Case = { input: ScDocumentFromProjectInput; results: RunTestCaseResult[]; rows: RowSpec[] };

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
      title: fc.string({ maxLength: 16 }),
      status: statusArb,
      productName: fc.option(fc.string({ maxLength: 10 })),
      testerPn: testerPnArb,
      deviceLabels: deviceLabelsArb,
      nowMs: fc.integer({ min: Date.UTC(2000, 0, 1), max: Date.UTC(2100, 0, 1) }),
    })
    .map((g): Case => {
      const results = buildResults(rows);
      const testCases: ScenarioTestCase[] = rows.flatMap((row, i) =>
        row.missing
          ? []
          : [{ id: tcIdOf(i, false), projectId: 'p1', order: i + 1, ...g.texts[i], steps: [...g.texts[i].steps] }],
      );
      // Test case yang tidak dirujuk hasil mana pun tidak boleh muncul di dokumen.
      testCases.push({
        id: 'unused',
        projectId: 'p1',
        functionName: 'X',
        name: 'X',
        testData: '',
        steps: ['x'],
        expectedResult: 'X',
        order: 99,
      });
      // Urutan testCases dibalik: urutan dokumen harus mengikuti run.results.
      testCases.reverse();

      const jiraTestKeys: Record<string, string> = {};
      g.jiraValues.forEach((v, i) => {
        if (v !== null) jiraTestKeys[tcIdOf(i, rows[i].missing)] = v;
      });

      let sentFilenames: Record<string, string> | undefined;
      if (g.sentNames !== null) {
        sentFilenames = {};
        g.sentNames.forEach((name, k) => {
          if (name !== null && sentFilenames) sentFilenames[evidenceIds[k]] = name;
        });
      }

      const input: ScDocumentFromProjectInput = {
        project: {
          title: g.title,
          status: g.status,
          jiraTestKeys,
          sentFilenames,
          sentEvidenceIds: g.sentIds ?? undefined,
        },
        testCases,
        run: { results },
        productName: g.productName,
        testerPn: g.testerPn,
        deviceLabels: g.deviceLabels,
        now: new Date(g.nowMs),
      };
      return { input, results, rows };
    });
});

// ---------- Properti ----------

describe('Feature: phase12-sc-preview-pdf, Property 1: Ukuran dan ringkasan ScDocument', () => {
  // **Validates: Requirements 31.2, 31.3**
  it('jumlah TC sama dengan jumlah hasil, no berurutan, dan ringkasan cocok dengan hasil', () => {
    fc.assert(
      fc.property(caseArb, ({ input, rows }) => {
        const doc = scDocumentFromProject(input);
        expect(doc.source).toBe('local');
        expect(doc.tcs).toHaveLength(rows.length);
        doc.tcs.forEach((tc, i) => {
          expect(tc.no).toBe(i + 1);
          expect(tc.result).toBe(rows[i].result);
        });

        const count = (r: ScResult) => rows.filter((row) => row.result === r).length;
        expect(doc.summary).toEqual({
          pass: count('Pass'),
          fail: count('Fail'),
          blocked: count('Blocked'),
          notYet: count(null),
          total: rows.length,
        });
        const { pass, fail, blocked, notYet, total } = doc.summary;
        expect(pass + fail + blocked + notYet).toBe(total);
        expect(total).toBe(doc.tcs.length);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

describe('Feature: phase12-sc-preview-pdf, Property 2: Device dan nama berkas mengikuti fungsi rujukan', () => {
  // **Validates: Requirements 31.5, 31.6, 31.7**
  it('device per TC sama dengan deviceRowLabels, dan item per device sama dengan attachmentPlan', () => {
    fc.assert(
      fc.property(caseArb, ({ input, results }) => {
        const doc = scDocumentFromProject(input);
        const run = { results };
        const labels = deviceRowLabels(run, input.deviceLabels);
        const existing = existingNamesOf(input.project, results, input.testerPn);
        const plan = attachmentPlan(run, input.testerPn, existing);

        let itemCount = 0;
        doc.tcs.forEach((tc, i) => {
          expect(tc.captures.map((c) => c.device)).toEqual(labels);
          // Item dikelompokkan per device (urutan deviceRowLabels); di dalam device urutan rencana tetap.
          for (const capture of tc.captures) {
            const expected = plan
              .filter((p) => p.testCaseNo === i + 1 && p.device === capture.device)
              .map((p) => ({ filename: p.filename, kind: p.kind, localUri: p.uri }));
            expect(capture.items).toEqual(expected);
            itemCount += capture.items.length;
          }
        });
        // Tidak ada item rencana yang hilang atau bertambah.
        expect(itemCount).toBe(plan.length);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

describe('Feature: phase12-sc-preview-pdf, Property 3: Pemetaan meta, key Jira, dan TC hilang', () => {
  // **Validates: Requirements 31.1, 31.4, 31.8**
  it('meta sesuai masukan, key Jira dan teks dari test case, TC hilang memakai MISSING_TEST_CASE', () => {
    fc.assert(
      fc.property(caseArb, ({ input, results }) => {
        const doc = scDocumentFromProject(input);
        expect(doc.meta).toEqual({
          title: input.project.title,
          productName: input.productName,
          status: input.project.status,
          testerPn: input.testerPn,
          exportedAt: input.now.toISOString(),
        });

        const byId = new Map(input.testCases.map((tc) => [tc.id, tc]));
        doc.tcs.forEach((dtc, i) => {
          const tcId = results[i].scenarioTestCaseId;
          const tc = byId.get(tcId);
          if (tc) {
            const key = jiraKeyFromValue(input.project.jiraTestKeys?.[tcId]);
            expect(dtc.missing).toBe(false);
            expect(dtc.jiraKey).toBe(key === '' ? null : key);
            expect(dtc.functionName).toBe(tc.functionName);
            expect(dtc.name).toBe(tc.name);
            expect(dtc.testData).toBe(tc.testData);
            expect(dtc.steps).toEqual(tc.steps);
            expect(dtc.expectedResult).toBe(tc.expectedResult);
          } else {
            expect(dtc.missing).toBe(true);
            expect(dtc.jiraKey).toBeNull();
            expect(dtc.functionName).toBe(MISSING_TEST_CASE);
            expect(dtc.name).toBe(MISSING_TEST_CASE);
            expect(dtc.testData).toBe(MISSING_TEST_CASE);
            expect(dtc.steps).toEqual([MISSING_TEST_CASE]);
            expect(dtc.expectedResult).toBe(MISSING_TEST_CASE);
          }
        });
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

// ---------- Contoh ----------

function tcOf(id: string, order: number): ScenarioTestCase {
  return {
    id,
    projectId: 'p1',
    functionName: `Fungsi ${order}`,
    name: `Scenario ${order}`,
    testData: 'data',
    steps: ['Langkah 1', 'Langkah 2'],
    expectedResult: 'Sesuai',
    order,
  };
}

const NOW = new Date('2025-03-04T05:06:07.000Z');

describe('scDocumentFromProject: contoh', () => {
  it('project tanpa evidence: setiap TC tanpa Capture_Device dan ringkasan menghitung Not yet', () => {
    const doc = scDocumentFromProject({
      project: { title: 'Login BRImo', status: 'Approved', jiraTestKeys: { t1: 'https://jira.bri.co.id/browse/SQA-9' } },
      testCases: [tcOf('t1', 1), tcOf('t2', 2)],
      run: {
        results: [
          { scenarioTestCaseId: 't1', result: 'Pass', evidence: [] },
          { scenarioTestCaseId: 't2', result: null, evidence: [] },
        ],
      },
      productName: 'BRImo',
      testerPn: '90187245',
      now: NOW,
    });
    expect(doc.meta).toEqual({
      title: 'Login BRImo',
      productName: 'BRImo',
      status: 'Approved',
      testerPn: '90187245',
      exportedAt: '2025-03-04T05:06:07.000Z',
    });
    expect(doc.summary).toEqual({ pass: 1, fail: 0, blocked: 0, notYet: 1, total: 2 });
    expect(doc.tcs.map((t) => t.no)).toEqual([1, 2]);
    expect(doc.tcs.map((t) => t.jiraKey)).toEqual(['SQA-9', null]);
    expect(doc.tcs.map((t) => t.captures)).toEqual([[], []]);
  });

  it('PN kosong atau null: nama berkas tanpa sufiks PN; PN berisi: sufiks hanya huruf dan angka', () => {
    const make = (testerPn: string | null) =>
      scDocumentFromProject({
        project: { title: 'T', status: 'Draft' },
        testCases: [tcOf('t1', 1)],
        run: {
          results: [
            {
              scenarioTestCaseId: 't1',
              result: 'Fail',
              evidence: [
                { id: 'a', testCaseId: 't1', type: 'image', uri: 'file:///evidence/a.png', device: 'Android', capturedAt: '2025-01-01T00:00:00.000Z' },
              ],
            },
          ],
        },
        productName: null,
        testerPn,
        now: NOW,
      });
    expect(make('').tcs[0].captures).toEqual([
      { device: 'Android', items: [{ filename: 'TC01_Android_1.png', kind: 'image', localUri: 'file:///evidence/a.png' }] },
    ]);
    expect(make(null).tcs[0].captures[0].items[0].filename).toBe('TC01_Android_1.png');
    expect(make('9018-7245').tcs[0].captures[0].items[0].filename).toBe('TC01_Android_1_90187245.png');
    expect(make('').meta.testerPn).toBe('');
  });

  it('video: kind video dengan nama berkas saja; item dikelompokkan per device dan device kosong tetap ada', () => {
    const doc = scDocumentFromProject({
      project: { title: 'T', status: 'Completed' },
      testCases: [tcOf('t1', 1), tcOf('t2', 2)],
      run: {
        results: [
          {
            scenarioTestCaseId: 't1',
            result: 'Blocked',
            evidence: [
              { id: 'v1', testCaseId: 't1', type: 'video', uri: 'file:///evidence/v1.mp4', device: 'iOS', capturedAt: '2025-01-01T00:00:00.000Z' },
              { id: 'i1', testCaseId: 't1', type: 'image', uri: 'file:///evidence/i1.jpg', device: 'Android', capturedAt: '2025-01-01T00:00:00.000Z' },
              { id: 'v2', testCaseId: 't1', type: 'video', uri: 'file:///evidence/v2', device: 'iOS', capturedAt: '2025-01-01T00:00:00.000Z' },
            ],
          },
          { scenarioTestCaseId: 't2', result: 'Pass', evidence: [] },
        ],
      },
      productName: 'BRImo',
      testerPn: '',
      now: NOW,
    });
    expect(doc.tcs[0].captures).toEqual([
      { device: 'Android', items: [{ filename: 'TC01_Android_2.jpg', kind: 'image', localUri: 'file:///evidence/i1.jpg' }] },
      {
        device: 'iOS',
        items: [
          { filename: 'TC01_iOS_1.mp4', kind: 'video', localUri: 'file:///evidence/v1.mp4' },
          { filename: 'TC01_iOS_3.mp4', kind: 'video', localUri: 'file:///evidence/v2' },
        ],
      },
    ]);
    expect(doc.tcs[1].captures).toEqual([
      { device: 'Android', items: [] },
      { device: 'iOS', items: [] },
    ]);
  });

  it('hasil yang test case-nya tidak ada memakai MISSING_TEST_CASE', () => {
    const doc = scDocumentFromProject({
      project: { title: 'T', status: 'Draft', jiraTestKeys: { hilang: 'SQA-1' } },
      testCases: [],
      run: { results: [{ scenarioTestCaseId: 'hilang', result: null, evidence: [] }] },
      productName: null,
      testerPn: null,
      now: NOW,
    });
    expect(doc.tcs[0]).toEqual({
      no: 1,
      jiraKey: null,
      functionName: MISSING_TEST_CASE,
      name: MISSING_TEST_CASE,
      testData: MISSING_TEST_CASE,
      steps: [MISSING_TEST_CASE],
      expectedResult: MISSING_TEST_CASE,
      result: null,
      missing: true,
      captures: [],
    });
  });
});
