import fc from 'fast-check';
import { attachmentPlan, buildConfluenceStorageBody } from '../confluenceBody';
import type { EvidenceItem, ProjectRun, ScenarioTestCase } from '../../types/scenario';

// Feature: phase4-scenario-testing, Property 24: Attachment filenames are unique and deterministic
// **Validates: Requirements 9.11, 9.25**

const FILENAME = /^TC\d{2,}_[A-Za-z0-9]+_[1-9]\d*\.[a-z0-9]{1,5}$/;

// Label perangkat sengaja bisa bertabrakan setelah disanitasi ("a b" dan "ab", atau semuanya simbol).
const deviceArb = fc.string({ unit: fc.constantFrom(...'aB c-_!#9'.split('')), maxLength: 6 });
const uriArb = fc.string({ unit: fc.constantFrom(...'abc.JPGpngMOV4/\\ _'.split('')), maxLength: 14 });

const seedsArb = fc.array(
  fc.array(
    fc.record({
      device: deviceArb,
      type: fc.constantFrom('image' as const, 'video' as const),
      uri: uriArb,
    }),
    { maxLength: 6 },
  ),
  { minLength: 1, maxLength: 4 },
);

describe('Property 24: Attachment filenames are unique and deterministic', () => {
  it('holds for any run', () => {
    fc.assert(
      fc.property(seedsArb, (seeds) => {
        const testCases: ScenarioTestCase[] = seeds.map((_, i) => ({
          id: `t${i}`,
          projectId: 'p',
          functionName: 'F',
          name: 'N',
          testData: '',
          steps: ['s'],
          expectedResult: 'E',
          order: i + 1,
        }));
        const results = seeds.map((list, i) => ({
          scenarioTestCaseId: `t${i}`,
          result: null,
          evidence: list.map(
            (s, k): EvidenceItem => ({
              id: `e${i}_${k}`,
              testCaseId: `t${i}`,
              type: s.type,
              uri: s.uri,
              device: s.device,
              capturedAt: '2025-01-01T00:00:00.000Z',
            }),
          ),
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
          results,
          pass: 0,
          fail: 0,
          blocked: 0,
          total: results.length,
          confluence: { status: 'none' },
        } as unknown as ProjectRun;

        const plan = attachmentPlan(run);
        const total = results.reduce((n, r) => n + r.evidence.length, 0);
        expect(plan).toHaveLength(total);
        expect(attachmentPlan(run)).toEqual(plan);

        const names = plan.map((p) => p.filename);
        expect(new Set(names).size).toBe(names.length);
        names.forEach((n) => expect(n).toMatch(FILENAME));

        const body = buildConfluenceStorageBody({ run, testCases, deviceLabels: ['Huawei', 'Fold', 'iOS'] });
        names.forEach((n) => {
          expect(body.split(`ri:filename="${n}"`).length - 1).toBe(1);
        });
        expect(body.match(/ri:filename=/g)?.length ?? 0).toBe(total);
      }),
      { numRuns: 200 },
    );
  });
});
