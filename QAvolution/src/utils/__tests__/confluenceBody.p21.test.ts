import fc from 'fast-check';
import { buildConfluenceStorageBody, textToStorage } from '../confluenceBody';
import type { ProjectRun, ScenarioTestCase } from '../../types/scenario';

// Feature: phase4-scenario-testing, Property 21: Template invariants
// **Validates: Requirements 9.4, 9.5, 9.6, 9.7, 9.22**

const textArb = fc.string({
  unit: fc.constantFrom(...'abc XYZ09<>&"\'\n\r.-'.split('')),
  maxLength: 15,
});
const labelArb = fc.string({ unit: fc.constantFrom(...'abcXYZ019 '.split('')), minLength: 1, maxLength: 8 });
// Link Jira yang dihasilkan generator. Grup 1 adalah kunci yang harus muncul di macro.
const JIRA_LINK = /^https:\/\/[^\s/]+\/browse\/([A-Z][A-Z0-9_]+-\d+)$/;

const casesArb = fc.array(
  fc.record({
    jiraKey: fc.option(
      fc.constantFrom(
        'https://jira.bri.co.id/browse/SQA-1',
        'https://jira.bri.co.id/browse/ABC_D-77',
        'https://jira.bri.co.id/browse/X1-9999',
      ),
      { nil: undefined },
    ),
    functionName: textArb,
    name: textArb,
    testData: textArb,
    steps: fc.array(textArb, { minLength: 1, maxLength: 4 }),
    expectedResult: textArb,
    missing: fc.boolean(),
  }),
  { minLength: 0, maxLength: 5 },
);

// Evidence ditaruh pada hasil pertama untuk setiap device yang dipakai (Requirement 14.5, 14.6).
function makeRun(cases: { missing: boolean }[], testCases: ScenarioTestCase[], usedDevices: string[] = []): ProjectRun {
  return {
    id: 'r',
    projectId: 'p',
    title: 'T',
    productId: 'x',
    finishedAt: '2025-01-01T00:00:00.000Z',
    confirmedAt: '2025-01-01T00:00:00.000Z',
    testerPersonalNumber: '1',
    testerDisplayName: null,
    results: cases.map((c, i) => ({
      scenarioTestCaseId: c.missing ? `ghost${i}` : `t${i}`,
      result: null,
      evidence:
        i === 0
          ? usedDevices.map((device, k) => ({
              id: `e${k}`,
              testCaseId: c.missing ? `ghost${i}` : `t${i}`,
              type: 'image' as const,
              uri: `file:///e${k}.jpg`,
              device,
              capturedAt: '2025-01-01T00:00:00.000Z',
            }))
          : [],
    })),
    pass: 0,
    fail: 0,
    blocked: 0,
    total: cases.length,
    confluence: { status: 'none' },
  } as unknown as ProjectRun;
}

// Satu blok TC: section layout single column, berisi copy begin, tabel TC, copy end (urutan tetap).
// Requirement 20.7: tiap TC dibungkus <ac:layout> agar Confluence menampilkannya sebagai section sendiri.
// Heading "TEST SCENARIO DETAIL & SCREEN CAPTURE" tidak ada di dalam blok; ditulis sekali di depan body (Requirement 27).
const SC_HEADING = '<p><strong>TEST SCENARIO DETAIL &amp; SCREEN CAPTURE</strong></p>';
const BLOCK_RE =
  /<ac:layout><ac:layout-section ac:type="single"><ac:layout-cell><p><em>--copy begin--<\/em><\/p><table>.*?<\/table><p><em>--copy end--<\/em><\/p><\/ac:layout-cell><\/ac:layout-section><\/ac:layout>/g;

function tables(body: string): string[] {
  return body.match(/<table>.*?<\/table>/g) ?? [];
}

describe('Property 21: Template invariants', () => {
  it('holds for any run', () => {
    fc.assert(
      fc.property(
        casesArb,
        fc.uniqueArray(labelArb, { minLength: 1, maxLength: 4 }),
        fc.array(fc.boolean(), { minLength: 4, maxLength: 4 }),
        (cases, labels, mask) => {
          // Hanya device yang dipakai evidence mendapat baris Screen Capture, urut katalog.
          const used = labels.filter((_, k) => mask[k]);
          const testCases: ScenarioTestCase[] = cases.map((c, i) => ({
            id: `t${i}`,
            projectId: 'p',
            functionName: c.functionName,
            name: c.name,
            testData: c.testData,
            steps: c.steps,
            expectedResult: c.expectedResult,
            order: i + 1,
          }));
          const run = makeRun(cases, testCases, [...used].reverse());
          // Key Test per TC datang dari jiraTestKeys (Requirement 94.1), bukan dari TC.
          const jiraTestKeys = Object.fromEntries(
            cases.flatMap((c, i) => (c.jiraKey ? [[`t${i}`, c.jiraKey] as const] : [])),
          );
          const body = buildConfluenceStorageBody({ run, testCases, deviceLabels: labels, jiraTestKeys });

          // Setiap TC adalah blok utuh: "--copy begin--", tabel, "--copy end--". Heading muncul sekali di depan.
          // Body harus sama persis dengan heading (bila ada TC) diikuti gabungan blok itu, tanpa bagian lain.
          const blocks = body.match(BLOCK_RE) ?? [];
          expect(blocks).toHaveLength(cases.length);
          expect(body).toBe((cases.length > 0 ? SC_HEADING : '') + blocks.join(''));
          expect(body).not.toContain('<th>');

          const tbls = tables(body);
          expect(tbls).toHaveLength(cases.length);
          expect(body.match(/<table>/g)?.length ?? 0).toBe(cases.length);

          tbls.forEach((t, i) => {
            const rows = t.match(/<tr>.*?<\/tr>/g) ?? [];
            expect(rows).toHaveLength(7 + used.length);
            const rowLabels = rows.map((r) => /^<tr><td><strong>(.*?)<\/strong><\/td>/.exec(r)?.[1]);
            expect(rowLabels).toEqual([
              'No. Test Case',
              'Function',
              'Scenario',
              'Input Data',
              'Steps',
              'Expected Result',
              'Result',
              ...used.map((l) => `Screen Capture (${textToStorage(l)})`),
            ]);

            const cell = (r: string) => /<\/strong><\/td><td>(.*)<\/td><\/tr>$/.exec(r)?.[1] as string;
            const noCell = cell(rows[0]!);
            const prefix = 'TC' + String(i + 1).padStart(2, '0');
            expect(noCell.startsWith(prefix)).toBe(true);
            // Nomor berikutnya tidak boleh menempel pada awalan (mis. TC1 vs TC10).
            expect(/^[ :-]/.test(noCell.slice(prefix.length))).toBe(true);

            const c = cases[i];
            // Test case yang tidak ditemukan tidak punya kunci, sehingga selnya hanya "TCxx : ".
            if (c.missing) {
              expect(noCell).toBe(`${prefix} : `);
              return;
            }
            // Requirement 94.1 dan 94.2: sel berisi "TCxx : " lalu macro Jira dengan key Test. Tanpa key hanya "TCxx : ".
            const key = c.jiraKey ? JIRA_LINK.exec(c.jiraKey)?.[1] : undefined;
            if (c.jiraKey) expect(key).toBeDefined();
            const expectedNo = key
              ? `${prefix} : <ac:structured-macro ac:name="jira" ac:schema-version="1"><ac:parameter ac:name="key">${key}</ac:parameter></ac:structured-macro>`
              : `${prefix} : `;
            expect(noCell).toBe(expectedNo);

            const lines = c.testData.split(/\r\n|\r|\n/).filter((l) => l.trim() !== '');
            const input = cell(rows[3]);
            if (lines.length === 0) {
              expect(input).toBe('-');
            } else {
              expect(input.match(/<li>/g)).toHaveLength(lines.length);
              expect(input.startsWith('<ul>')).toBe(true);
            }
            const steps = cell(rows[4]);
            expect(steps.startsWith('<ol>')).toBe(true);
            expect(steps.match(/<li>/g)).toHaveLength(c.steps.length);
          });
        },
      ),
      { numRuns: 200 },
    );
  });

  it('numbers contiguously across the 99 to 100 boundary', () => {
    const n = 101;
    const cases = Array.from({ length: n }, () => ({ missing: true }));
    const body = buildConfluenceStorageBody({ run: makeRun(cases, []), testCases: [], deviceLabels: ['A'] });
    const firsts = tables(body).map((t) => /<td><strong>No\. Test Case<\/strong><\/td><td>(TC\d+)/.exec(t)?.[1]);
    expect(firsts).toHaveLength(n);
    expect(firsts[98]).toBe('TC99');
    expect(firsts[99]).toBe('TC100');
    expect(firsts[100]).toBe('TC101');
    expect(firsts[0]).toBe('TC01');
  });
});
