import fc from 'fast-check';
import { attachmentPlan, buildConfluenceStorageBody, textToStorage } from '../confluenceBody';
import type { EvidenceItem, ProjectRun, ScenarioTestCase } from '../../types/scenario';

// Feature: phase4-scenario-testing, Property 23: Evidence placement
// **Validates: Requirements 9.9, 9.24**

const labelArb = fc.string({ unit: fc.constantFrom(...'abcXYZ019'.split('')), minLength: 1, maxLength: 6 });
const uriArb = fc.string({ unit: fc.constantFrom(...'abc./\\-_09'.split('')), maxLength: 12 });

const seedsArb = fc.array(
  fc.array(
    fc.record({
      devIdx: fc.nat(3),
      type: fc.constantFrom('image' as const, 'video' as const),
      uri: uriArb,
    }),
    { maxLength: 5 },
  ),
  { minLength: 1, maxLength: 4 },
);

const REF =
  /<ac:image ac:width="225"><ri:attachment ri:filename="([^"]*)"\/><\/ac:image>|<ac:link><ri:attachment ri:filename="([^"]*)"\/><\/ac:link>/g;

describe('Property 23: Evidence placement', () => {
  it('references each evidence item once, in its own table and device expand, in order', () => {
    fc.assert(
      fc.property(fc.uniqueArray(labelArb, { minLength: 1, maxLength: 4 }), seedsArb, (labels, seeds) => {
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
              device: labels[s.devIdx % labels.length],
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

        const body = buildConfluenceStorageBody({ run, testCases, deviceLabels: labels });
        const plan = attachmentPlan(run);
        const total = results.reduce((n, r) => n + r.evidence.length, 0);
        expect([...body.matchAll(REF)]).toHaveLength(total);

        const tbls = body.match(/<table>.*?<\/table>/g) ?? [];
        expect(tbls).toHaveLength(results.length);
        // Baris Screen Capture hanya untuk device yang dipakai evidence run (Requirement 14.5, 14.6).
        const usedLabels = labels.filter((l) => results.some((r) => r.evidence.some((e) => e.device === l)));
        tbls.forEach((t, i) => {
          expect((t.match(/Screen Capture \(/g) ?? []).length).toBe(usedLabels.length);
          usedLabels.forEach((label) => {
            const rowRe = new RegExp(
              `<tr><td><strong>Screen Capture \\(${textToStorage(label)}\\)</strong></td><td>(.*?)</td></tr>`,
            );
            const inner = rowRe.exec(t)?.[1] as string;
            expect(inner).toBeDefined();
            const expected = plan.filter((p) => p.testCaseNo === i + 1 && p.device === label);
            if (expected.length === 0) {
              expect(inner).toContain('<p>-</p>');
              expect([...inner.matchAll(REF)]).toHaveLength(0);
              return;
            }
            expect(inner).not.toContain('<p>-</p>');
            const refs = [...inner.matchAll(REF)].map((m) => ({
              kind: m[1] !== undefined ? 'image' : 'video',
              filename: (m[1] ?? m[2]) as string,
            }));
            expect(refs).toEqual(expected.map((p) => ({ kind: p.kind, filename: p.filename })));
          });
        });
      }),
      { numRuns: 200 },
    );
  });
});
