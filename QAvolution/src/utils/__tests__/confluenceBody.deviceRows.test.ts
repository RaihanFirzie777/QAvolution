import fc from 'fast-check';
import { buildConfluenceStorageBody, deviceRowLabels, textToStorage } from '../confluenceBody';
import { DEVICE_LABELS } from '../../constants/config';
import type { ProjectRun, RunResult, RunTestCaseResult, ScenarioTestCase } from '../../types/scenario';

// Feature: phase8-scenario-generator, Property 7: Baris Screen Capture sama dengan Device_Terpakai
// **Validates: Requirements 14.5, 14.6**

const NUM_RUNS = 100;

// Label dari katalog, label tambahan seperti data lama ("Fold"), dan string acak di luar katalog.
const foreignLabelArb = fc
  .oneof(fc.constantFrom('Fold', 'Tablet'), fc.string({ minLength: 1, maxLength: 8 }))
  .filter((s) => !DEVICE_LABELS.includes(s));
const deviceArb = fc.oneof(fc.constantFrom(...DEVICE_LABELS), foreignLabelArb);
const resultArb = fc.constantFrom<RunResult | null>('Pass', 'Fail', 'Blocked', null);

// Satu entri per test case; setiap entri membawa nol atau lebih evidence dengan device acak.
const resultsArb = fc
  .array(
    fc.record({
      result: resultArb,
      devices: fc.array(deviceArb, { maxLength: 4 }),
    }),
    { minLength: 1, maxLength: 4 },
  )
  .map((rows): RunTestCaseResult[] =>
    rows.map((r, i) => ({
      scenarioTestCaseId: `tc${i}`,
      result: r.result,
      evidence: r.devices.map((device, j) => ({
        id: `e${i}-${j}`,
        testCaseId: `tc${i}`,
        type: 'image' as const,
        uri: `evidence/e${i}-${j}.jpg`,
        device,
        capturedAt: '2025-01-01T00:00:00.000Z',
      })),
    })),
  );

function makeRun(results: RunTestCaseResult[]): ProjectRun {
  return {
    id: 'run-1',
    projectId: 'proj-1',
    title: 'Run uji',
    productId: 'brimo',
    finishedAt: '2025-01-01T00:00:00.000Z',
    confirmedAt: '2025-01-01T00:00:00.000Z',
    testerPersonalNumber: '90000001',
    testerDisplayName: null,
    results,
    pass: 0,
    fail: 0,
    blocked: 0,
    total: results.length,
    confluence: { status: 'not_sent' },
  };
}

function makeTestCases(results: RunTestCaseResult[]): ScenarioTestCase[] {
  return results.map((r, i) => ({
    id: r.scenarioTestCaseId,
    projectId: 'proj-1',
    functionName: `Fungsi ${i + 1}`,
    name: `Scenario ${i + 1}`,
    testData: '',
    steps: ['Langkah 1'],
    expectedResult: 'Sesuai',
    order: i + 1,
  }));
}

// Model acuan: device yang dipakai, katalog dulu (urut katalog), lalu label asing (urut kemunculan).
function expectedLabels(run: ProjectRun): string[] {
  const appearance: string[] = [];
  for (const r of run.results) {
    for (const e of r.evidence) {
      if (!appearance.includes(e.device)) appearance.push(e.device);
    }
  }
  return [
    ...DEVICE_LABELS.filter((l) => appearance.includes(l)),
    ...appearance.filter((l) => !DEVICE_LABELS.includes(l)),
  ];
}

// Potongan per tabel. Elemen terakhir dari split adalah sisa setelah tabel terakhir, jadi dibuang.
function tables(body: string): string[] {
  return body.split('</table>').slice(0, -1);
}

function screenCaptureLabels(table: string): string[] {
  return [...table.matchAll(/<tr><td><strong>Screen Capture \((.*?)\)<\/strong><\/td>/g)].map((m) => m[1]);
}

function rowCount(table: string): number {
  return table.split('<tr>').length - 1;
}

describe('Property 7: baris Screen Capture sama dengan Device_Terpakai', () => {
  it('deviceRowLabels memuat tepat satu label per device yang dipakai, urut katalog lalu label asing', () => {
    fc.assert(
      fc.property(resultsArb, (results) => {
        const run = makeRun(results);
        const labels = deviceRowLabels(run);
        expect(labels).toEqual(expectedLabels(run));
        expect(new Set(labels).size).toBe(labels.length);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('setiap tabel memuat baris Screen Capture sesuai device yang dipakai, dan jumlah baris 7 + jumlah label', () => {
    fc.assert(
      fc.property(resultsArb, (results) => {
        const run = makeRun(results);
        const body = buildConfluenceStorageBody({
          run,
          testCases: makeTestCases(results),
          deviceLabels: DEVICE_LABELS,
        });
        const labels = expectedLabels(run).map((l) => textToStorage(l));
        const parts = tables(body);
        expect(parts).toHaveLength(results.length);
        for (const t of parts) {
          expect(screenCaptureLabels(t)).toEqual(labels);
          expect(rowCount(t)).toBe(7 + labels.length);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('run tanpa evidence menghasilkan tepat tujuh baris per tabel dan tanpa baris Screen Capture', () => {
    fc.assert(
      fc.property(fc.array(resultArb, { minLength: 1, maxLength: 4 }), (statuses) => {
        const results: RunTestCaseResult[] = statuses.map((result, i) => ({
          scenarioTestCaseId: `tc${i}`,
          result,
          evidence: [],
        }));
        const run = makeRun(results);
        expect(deviceRowLabels(run)).toEqual([]);
        const body = buildConfluenceStorageBody({
          run,
          testCases: makeTestCases(results),
          deviceLabels: DEVICE_LABELS,
        });
        const parts = tables(body);
        expect(parts).toHaveLength(results.length);
        for (const t of parts) {
          expect(rowCount(t)).toBe(7);
          expect(screenCaptureLabels(t)).toEqual([]);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('contoh: device Fold (data lama) tampil setelah label katalog meski urutan kemunculannya lebih awal', () => {
    const results: RunTestCaseResult[] = [
      {
        scenarioTestCaseId: 'tc0',
        result: 'Pass',
        evidence: [
          { id: 'e1', testCaseId: 'tc0', type: 'image', uri: 'evidence/e1.jpg', device: 'Fold', capturedAt: '2025-01-01T00:00:00.000Z' },
          { id: 'e2', testCaseId: 'tc0', type: 'image', uri: 'evidence/e2.jpg', device: 'iOS', capturedAt: '2025-01-01T00:00:00.000Z' },
          { id: 'e3', testCaseId: 'tc0', type: 'image', uri: 'evidence/e3.jpg', device: 'Android', capturedAt: '2025-01-01T00:00:00.000Z' },
        ],
      },
    ];
    const run = makeRun(results);
    expect(deviceRowLabels(run)).toEqual(['Android', 'iOS', 'Fold']);
  });
});
