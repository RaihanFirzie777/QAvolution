import fc from 'fast-check';
import {
  buildConfluenceStorageBody,
  escapeXml,
  stripInvalidXmlChars,
  unescapeXml,
} from '../confluenceBody';
import type { EvidenceItem, ProjectRun, ScenarioTestCase } from '../../types/scenario';

// Feature: phase4-scenario-testing, Property 20: XML escaping
// **Validates: Requirements 9.4, 9.7, 9.10, 9.26**

// Teks acak termasuk karakter khusus XML, kontrol, dan surrogate yatim.
const textArb = fc.string({
  unit: fc.oneof(
    fc.constantFrom('<', '>', '&', '"', "'", '\n', '\r', '\t', '\u0000', '\u0008', '\ud800', '\udfff', '\ufffe', ';'),
    fc.string({ unit: 'binary', minLength: 1, maxLength: 1 }),
    fc.integer({ min: 0, max: 0xffff }).map((n) => String.fromCharCode(n)),
  ),
  maxLength: 20,
});

const ALLOWED_TAGS = new Set(['p', 'strong', 'em', 's', 'br', 'table', 'tbody', 'tr', 'td', 'ul', 'ol', 'li']);
const ENTITY_AFTER_AMP = /^&(amp|lt|gt|quot|apos);/;

function checkMarkup(body: string): void {
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === '<') {
      const m = /^<\/?([A-Za-z][A-Za-z0-9:]*)/.exec(body.slice(i));
      expect(m).not.toBeNull();
      const name = (m as RegExpExecArray)[1];
      expect(ALLOWED_TAGS.has(name) || name.startsWith('ac:') || name.startsWith('ri:')).toBe(true);
    } else if (c === '&') {
      expect(ENTITY_AFTER_AMP.test(body.slice(i))).toBe(true);
    }
  }
}

const runArb = fc
  .record({
    labels: fc.array(textArb, { minLength: 1, maxLength: 3 }),
    cases: fc.array(
      fc.record({
        jiraKey: fc.option(textArb, { nil: undefined }),
        functionName: textArb,
        name: textArb,
        testData: textArb,
        steps: fc.array(textArb, { maxLength: 3 }),
        expectedResult: textArb,
      }),
      { minLength: 1, maxLength: 3 },
    ),
    evidenceSeeds: fc.array(
      fc.record({
        tcIdx: fc.nat(2),
        devIdx: fc.nat(3),
        useRandomDevice: fc.boolean(),
        device: textArb,
        type: fc.constantFrom('image' as const, 'video' as const),
        uri: textArb,
      }),
      { maxLength: 6 },
    ),
  })
  .map(({ labels, cases, evidenceSeeds }) => {
    const testCases: ScenarioTestCase[] = cases.map((c, i) => ({
      id: `t${i}`,
      projectId: 'p',
      ...(c.jiraKey ? { jiraKey: c.jiraKey } : {}),
      functionName: c.functionName,
      name: c.name,
      testData: c.testData,
      steps: c.steps,
      expectedResult: c.expectedResult,
      order: i + 1,
    }));
    const results = testCases.map((t) => ({
      scenarioTestCaseId: t.id,
      result: null as null,
      evidence: [] as EvidenceItem[],
    }));
    evidenceSeeds.forEach((s, k) => {
      const r = results[s.tcIdx % results.length];
      r.evidence.push({
        id: `e${k}`,
        testCaseId: r.scenarioTestCaseId,
        type: s.type,
        uri: s.uri,
        device: s.useRandomDevice ? s.device : labels[s.devIdx % labels.length],
        capturedAt: '2025-01-01T00:00:00.000Z',
      });
    });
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
    return { run, testCases, labels };
  });

describe('Property 20: XML escaping', () => {
  it('unescapeXml(escapeXml(s)) === s and escaped output has no raw specials', () => {
    fc.assert(
      fc.property(textArb, (raw) => {
        const s = stripInvalidXmlChars(raw);
        const e = escapeXml(s);
        expect(unescapeXml(e)).toBe(s);
        expect(/[<>"']/.test(e)).toBe(false);
        expect(e.replace(/&(amp|lt|gt|quot|apos);/g, '').includes('&')).toBe(false);
      }),
      { numRuns: 200 },
    );
  });

  it('every < and & in the built body belongs to a builder tag or one of five entities', () => {
    fc.assert(
      fc.property(runArb, ({ run, testCases, labels }) => {
        const body = buildConfluenceStorageBody({ run, testCases, deviceLabels: labels });
        checkMarkup(body);
      }),
      { numRuns: 200 },
    );
  });
});
