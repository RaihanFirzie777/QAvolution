import fc from 'fast-check';
import { buildConfluenceStorageBody } from '../confluenceBody';
import type { AttachmentPlanItem } from '../confluenceBody';
import { applyTcUpdates } from '../confluenceTcUpdate';
import { parseScPage } from '../confluenceTcParse';
import { DEVICE_LABELS } from '../../constants/config';
import type { EvidenceItem, ProjectRun, RunResult, ScenarioTestCase } from '../../types/scenario';

function tc(over: Partial<ScenarioTestCase> = {}): ScenarioTestCase {
  return {
    id: 'tc1',
    projectId: 'p1',
    functionName: 'Login',
    name: 'Login Menggunakan Username dan Password Terdaftar',
    testData: 'Username\nPassword',
    steps: ['Masukkan Username dan Password', 'Klik Button "Login"'],
    expectedResult: 'Login Sukses\nBeranda tampil',
    order: 1,
    ...over,
  };
}

function ev(id: string, tcId: string, device: string): EvidenceItem {
  return {
    id,
    testCaseId: tcId,
    type: 'image',
    uri: `file:///evidence/${id}.jpg`,
    device,
    capturedAt: '2025-01-01T00:00:00.000Z',
  };
}

type RunSeed = { id: string; result: RunResult | null; evidence?: EvidenceItem[] };

function run(seeds: RunSeed[]): ProjectRun {
  return {
    id: 'r1',
    projectId: 'p1',
    title: 'Proyek',
    productId: 'brimo',
    finishedAt: '2025-01-01T00:00:00.000Z',
    confirmedAt: '2025-01-01T00:00:00.000Z',
    testerPersonalNumber: '12345',
    testerDisplayName: null,
    results: seeds.map((s) => ({ scenarioTestCaseId: s.id, result: s.result, evidence: s.evidence ?? [] })),
    pass: 0,
    fail: 0,
    blocked: 0,
    total: seeds.length,
    confluence: { status: 'none' } as unknown as ProjectRun['confluence'],
  };
}

function build(seeds: RunSeed[], cases: ScenarioTestCase[], jiraTestKeys?: Record<string, string>): string {
  return buildConfluenceStorageBody({ run: run(seeds), testCases: cases, deviceLabels: DEVICE_LABELS, jiraTestKeys });
}

describe('parseScPage', () => {
  it('reads several TCs from a built page, in page order', () => {
    const body = build(
      [
        { id: 'a', result: 'Pass' },
        { id: 'b', result: 'Fail' },
        { id: 'c', result: 'Blocked' },
        { id: 'd', result: null },
      ],
      [
        tc({ id: 'a', functionName: 'Login', name: 'Satu' }),
        tc({ id: 'b', functionName: 'Transfer', name: 'Dua & "Tiga" <x>', steps: ['Langkah 1', 'Langkah 2\nbaris dua'] }),
        tc({ id: 'c', name: 'Tiga' }),
        tc({ id: 'd', name: 'Empat' }),
      ],
      { a: 'SQABRIMO26-1', b: 'https://jira.bri.co.id/browse/SQABRIMO26-2' },
    );
    const parsed = parseScPage(body);
    expect(parsed.map((p) => p.position)).toEqual([1, 2, 3, 4]);
    expect(parsed.map((p) => p.testCaseNo)).toEqual([1, 2, 3, 4]);
    expect(parsed.map((p) => p.jiraKey)).toEqual(['SQABRIMO26-1', 'SQABRIMO26-2', null, null]);
    expect(parsed.map((p) => p.result)).toEqual(['Pass', 'Fail', 'Blocked', null]);
    expect(parsed[0]).toEqual({
      position: 1,
      testCaseNo: 1,
      jiraKey: 'SQABRIMO26-1',
      functionName: 'Login',
      name: 'Satu',
      testData: 'Username\nPassword',
      steps: ['Masukkan Username dan Password', 'Klik Button "Login"'],
      expectedResult: 'Login Sukses\nBeranda tampil',
      result: 'Pass',
      complete: true,
    });
    expect(parsed[1].name).toBe('Dua & "Tiga" <x>');
    expect(parsed[1].steps).toEqual(['Langkah 1', 'Langkah 2\nbaris dua']);
    expect(parsed.every((p) => p.complete)).toBe(true);
  });

  it('ignores Screen Capture rows for many devices', () => {
    const body = build(
      [{ id: 'a', result: 'Pass', evidence: [ev('e1', 'a', 'Android'), ev('e2', 'a', 'iOS'), ev('e3', 'a', 'Huawei')] }],
      [tc({ id: 'a' })],
    );
    expect(body).toContain('Screen Capture (iOS)');
    const parsed = parseScPage(body);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].result).toBe('Pass');
    expect(parsed[0].steps).toHaveLength(2);
  });

  it('marks a TC that was missing when the page was built as incomplete without empty-looking placeholders', () => {
    const body = build(
      [
        { id: 'a', result: 'Pass' },
        { id: 'gone', result: 'Fail' },
      ],
      [tc({ id: 'a' })],
    );
    const parsed = parseScPage(body);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].complete).toBe(true);
    expect(parsed[1]).toMatchObject({
      position: 2,
      testCaseNo: 2,
      functionName: '',
      name: '',
      testData: '',
      steps: [],
      expectedResult: '',
      result: 'Fail',
      complete: false,
    });
  });

  it('turns an empty Input Data ("-") into an empty string and stays complete', () => {
    const parsed = parseScPage(build([{ id: 'a', result: null }], [tc({ id: 'a', testData: '' })]));
    expect(parsed[0].testData).toBe('');
    expect(parsed[0].complete).toBe(true);
  });

  it('marks a TC with an empty Expected Result as incomplete', () => {
    const parsed = parseScPage(build([{ id: 'a', result: null }], [tc({ id: 'a', expectedResult: '' })]));
    expect(parsed[0].expectedResult).toBe('');
    expect(parsed[0].complete).toBe(false);
  });

  it('is tolerant to <p> in cells, extra attributes, whitespace between tags, label case and plain-text lists', () => {
    const body = `
<h1>Judul</h1>
<table class="confluenceTable" data-layout="default">
  <tbody>
    <tr class="x">
      <th><p><strong>NO. TEST CASE</strong></p></th>
      <td class="confluenceTd"><p>TC07 : <ac:structured-macro ac:name="jira" ac:schema-version="1" ac:macro-id="abc"><ac:parameter ac:name="server">Jira</ac:parameter><ac:parameter ac:name="key">ABC-12</ac:parameter></ac:structured-macro></p></td>
    </tr>
    <tr><td><p>function</p></td><td><p>Login</p><p>Biometrik</p></td></tr>
    <tr><td><strong>Scenario:</strong></td><td colspan="1"><p>Masuk&nbsp;dengan   &amp;lt; sidik jari</p></td></tr>
    <tr><td>Input Data</td><td><ul class="a">
      <li><p>Satu</p></li>
      <li>Dua</li>
    </ul></td></tr>
    <tr><td>Steps</td><td>Buka aplikasi<br/>Tekan login</td></tr>
    <tr><td>Expected Result</td><td><p>-</p></td></tr>
    <tr><td>Result</td><td><p><span style="text-decoration: line-through;">PASS</span> | FAILED</p></td></tr>
  </tbody>
</table>`;
    const parsed = parseScPage(body);
    expect(parsed).toEqual([
      {
        position: 1,
        testCaseNo: 7,
        jiraKey: 'ABC-12',
        functionName: 'Login\nBiometrik',
        name: 'Masuk dengan   &lt; sidik jari',
        testData: 'Satu\nDua',
        steps: ['Buka aplikasi', 'Tekan login'],
        expectedResult: '',
        result: 'Fail',
        complete: false,
      },
    ]);
  });

  it('returns [] for empty input, pages without tables, and tables without a No. Test Case row', () => {
    expect(parseScPage('')).toEqual([]);
    expect(parseScPage('<p>halo</p>')).toEqual([]);
    expect(parseScPage('<table><tbody><tr><td>A</td><td>B</td></tr></tbody></table>')).toEqual([]);
    expect(parseScPage(undefined as unknown as string)).toEqual([]);
    expect(parseScPage('<table><tr><td>No. Test Case')).toEqual([]);
  });

  it('does not mutate its input', () => {
    const body = build([{ id: 'a', result: 'Pass' }], [tc({ id: 'a' })]);
    const copy = `${body}`;
    parseScPage(body);
    expect(body).toBe(copy);
  });

  it('reads the updated Result after applyTcUpdates and is unaffected by added Screen Capture rows', () => {
    const body = build(
      [
        { id: 'a', result: null },
        { id: 'b', result: 'Pass' },
      ],
      [tc({ id: 'a', name: 'A' }), tc({ id: 'b', name: 'B' })],
    );
    const item: AttachmentPlanItem = {
      testCaseNo: 1,
      evidenceId: 'e1',
      uri: 'file:///e1.jpg',
      device: 'Oppo',
      kind: 'image',
      filename: 'TC01_Oppo_1.jpg',
      contentType: 'image/jpeg',
    };
    const updated = applyTcUpdates(body, [
      { position: 1, result: 'Blocked', attachments: [item] },
      { position: 2, result: 'Fail', attachments: [] },
    ]);
    expect(updated).toContain('Screen Capture (Oppo)');
    const before = parseScPage(body);
    const after = parseScPage(updated);
    expect(after.map((p) => p.result)).toEqual(['Blocked', 'Fail']);
    expect(after.map((p) => ({ ...p, result: null }))).toEqual(before.map((p) => ({ ...p, result: null })));
  });
});

// Feature: phase11-shared-project, round trip of buildConfluenceStorageBody
// **Validates: Requirements 4.1, 4.5**
describe('parseScPage round trip', () => {
  // Karakter khusus XML dan spasi interior ikut diuji. Tanpa karakter kontrol, tanpa kurung (penanda TC hilang).
  const CHARS = 'abcXYZ019 &<>"\'-_.,:;/é漢字'.split('');
  const lineArb = fc
    .string({ unit: fc.constantFrom(...CHARS), minLength: 1, maxLength: 14 })
    .map((s) => s.trim())
    .filter((s) => s !== '');
  const linesArb = (max: number) => fc.array(lineArb, { minLength: 1, maxLength: max });
  const textArb = linesArb(3).map((ls) => ls.join('\n'));

  const caseArb = fc.record({
    jiraKey: fc.option(
      fc.tuple(fc.constantFrom('SQABRIMO26', 'ABC', 'QA'), fc.integer({ min: 1, max: 99999 })).map(([p, n]) => `${p}-${n}`),
      { nil: undefined },
    ),
    functionName: textArb,
    name: textArb,
    testData: fc.option(linesArb(4).map((ls) => ls.join('\n')), { nil: '' }),
    steps: fc.array(textArb, { minLength: 1, maxLength: 4 }),
    expectedResult: linesArb(4).map((ls) => ls.join('\n')),
    result: fc.constantFrom<RunResult | null>('Pass', 'Fail', 'Blocked', null),
  });

  it('returns the same fields that were written', () => {
    fc.assert(
      fc.property(fc.array(caseArb, { minLength: 1, maxLength: 5 }), (cases) => {
        const testCases: ScenarioTestCase[] = cases.map((c, i) => ({
          id: `t${i}`,
          projectId: 'p1',
          functionName: c.functionName,
          name: c.name,
          testData: c.testData,
          steps: c.steps,
          expectedResult: c.expectedResult,
          order: i + 1,
        }));
        const jiraTestKeys: Record<string, string> = {};
        cases.forEach((c, i) => {
          if (c.jiraKey) jiraTestKeys[`t${i}`] = c.jiraKey;
        });
        const body = build(
          cases.map((c, i) => ({ id: `t${i}`, result: c.result })),
          testCases,
          jiraTestKeys,
        );
        const parsed = parseScPage(body);
        expect(parsed).toHaveLength(cases.length);
        cases.forEach((c, i) => {
          expect(parsed[i]).toEqual({
            position: i + 1,
            testCaseNo: i + 1,
            jiraKey: c.jiraKey ?? null,
            functionName: c.functionName,
            name: c.name,
            testData: c.testData,
            steps: c.steps,
            expectedResult: c.expectedResult,
            result: c.result,
            complete: true,
          });
        });
      }),
      { numRuns: 100 },
    );
  });
});
