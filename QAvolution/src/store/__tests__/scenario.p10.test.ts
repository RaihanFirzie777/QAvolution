import fc from 'fast-check';
import { deserialize, serialize } from '../../services/workspaceStorage';
import { createSeedData } from '../seed';
import type { ConfluenceState } from '../../types/confluence';
import type { EvidenceItem, ProjectRun, RunResult, RunTestCaseResult } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

// Feature: phase4-scenario-testing, Property 10: For every valid ProjectRun, including result: null entries, evidence items with their device, confirmedAt, tester fields and a confluence object of any status with any combination of its optional fields present, deserialize(serialize(state)) returns an equal run.
// **Validates: Requirements 6.4, 7.6, 9.13, 11.2, 11.5, 11.7**

const NUM_RUNS = 100;

const isoArb = fc
  .integer({ min: Date.UTC(2024, 0, 1), max: Date.UTC(2027, 11, 31) })
  .map((t) => new Date(t).toISOString());

const nonBlankArb = fc
  .string({ minLength: 1, maxLength: 30 })
  .filter((s) => s.trim().length > 0);

const evidenceArb: fc.Arbitrary<EvidenceItem> = fc.record({
  id: nonBlankArb,
  testCaseId: nonBlankArb,
  type: fc.constantFrom<EvidenceItem['type']>('image', 'video'),
  uri: nonBlankArb,
  device: nonBlankArb,
  capturedAt: isoArb,
}).map((e) => ({ ...e }));

const resultArb: fc.Arbitrary<RunTestCaseResult> = fc.record({
  scenarioTestCaseId: nonBlankArb,
  result: fc.option(fc.constantFrom<RunResult>('Pass', 'Fail', 'Blocked'), { nil: null }),
  evidence: fc.array(evidenceArb, { maxLength: 4 }),
}).map((r) => ({ ...r }));

// Optional fields are omitted (never undefined) via requiredKeys: ['status'].
// The generated record may have a null prototype, so copy it into a plain object.
const confluenceArb: fc.Arbitrary<ConfluenceState> = fc
  .record(
    {
      status: fc.constantFrom<ConfluenceState['status']>('not_sent', 'sent', 'partial', 'failed'),
      pageId: nonBlankArb,
      pageUrl: nonBlankArb,
      publishedAt: isoArb,
      failedAttachments: fc.array(nonBlankArb, { maxLength: 4 }),
      lastError: nonBlankArb,
    },
    { requiredKeys: ['status'] },
  )
  .map((c) => ({ ...c }));

const runArb: fc.Arbitrary<ProjectRun> = fc.record({
  id: nonBlankArb,
  projectId: nonBlankArb,
  title: nonBlankArb,
  productId: fc.constantFrom('brimo', 'qita'),
  finishedAt: isoArb,
  confirmedAt: isoArb,
  testerPersonalNumber: nonBlankArb,
  testerDisplayName: fc.option(nonBlankArb, { nil: null }),
  results: fc.array(resultArb, { maxLength: 5 }),
  pass: fc.nat({ max: 50 }),
  fail: fc.nat({ max: 50 }),
  blocked: fc.nat({ max: 50 }),
  total: fc.nat({ max: 150 }),
  confluence: confluenceArb,
}).map((r) => ({ ...r }));

const stateArb: fc.Arbitrary<AppState> = fc
  .array(runArb, { maxLength: 4 })
  .map((runs) => ({
    ...createSeedData(new Date(Date.UTC(2025, 0, 1))),
    projectRuns: runs,
  }));

describe('Property 10: Run round-trip with confirmation and Confluence state', () => {
  it('deserialize(serialize(state)) returns an equal state and equal runs', () => {
    fc.assert(
      fc.property(stateArb, (state) => {
        const restored = deserialize(serialize(state));
        expect(restored).not.toBeNull();
        expect(restored!.projectRuns).toStrictEqual(state.projectRuns);
        expect(restored).toStrictEqual(state);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
