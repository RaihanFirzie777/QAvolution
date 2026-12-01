import fc from 'fast-check';
import { buildConfluenceStorageBody, resultCell } from '../confluenceBody';
import type { ProjectRun, RunResult, ScenarioTestCase } from '../../types/scenario';

// Feature: phase4-scenario-testing, Property 22: Result strikethrough mapping is total
// **Validates: Requirements 9.8, 9.23**

const EXPECTED: [RunResult | null, string][] = [
  ['Pass', 'PASS | <s>FAILED</s>'],
  ['Fail', '<s>PASS</s> | FAILED'],
  ['Blocked', '<s>PASS</s> | <s>FAILED</s> \u2014 BLOCKED'],
  [null, '<s>PASS</s> | <s>FAILED</s> \u2014 NOT RUN'],
];

const resultArb = fc.constantFrom<RunResult | null>('Pass', 'Fail', 'Blocked', null);

describe('Property 22: Result strikethrough mapping is total', () => {
  it.each(EXPECTED)('resultCell(%s) returns the defined text', (value, text) => {
    expect(resultCell(value)).toBe(text);
  });

  it('every table Result cell equals resultCell of its test case result', () => {
    fc.assert(
      fc.property(fc.array(resultArb, { minLength: 1, maxLength: 8 }), (results) => {
        const testCases: ScenarioTestCase[] = results.map((_, i) => ({
          id: `t${i}`,
          projectId: 'p',
          functionName: 'F',
          name: 'N',
          testData: '',
          steps: ['s'],
          expectedResult: 'E',
          order: i + 1,
        }));
        const run = {
          id: 'r',
          projectId: 'p',
          title: 'T',
          productId: 'x',
          finishedAt: '2025-01-01T00:00:00.000Z',
          confirmedAt: '2025-01-01T00:00:00.000Z',
          testerPersonalNumber: '1',
          testerDisplayName: null,
          results: results.map((r, i) => ({ scenarioTestCaseId: `t${i}`, result: r, evidence: [] })),
          pass: 0,
          fail: 0,
          blocked: 0,
          total: results.length,
          confluence: { status: 'none' },
        } as unknown as ProjectRun;
        const body = buildConfluenceStorageBody({ run, testCases, deviceLabels: ['Huawei', 'iOS'] });
        const cells = [...body.matchAll(/<tr><td><strong>Result<\/strong><\/td><td>(.*?)<\/td><\/tr>/g)].map((m) => m[1]);
        expect(cells).toEqual(results.map((r) => resultCell(r)));
      }),
      { numRuns: 100 },
    );
  });
});
