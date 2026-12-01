// Feature: phase6-test-overlay, Property 3: Overlay events never decide results or undo progress
// **Validates: Requirements 4.4, 11.3**
import fc from 'fast-check';
import { applyOutboxEvents, type OutboxDraft, type OutboxEvent, type OutboxReason } from '../outbox';
import { applyProgressAction, type ProgressAction, type ProgressState } from '../progress';
import type { RunResult } from '../../../types/scenario';

const REASONS: OutboxReason[] = [
  'user',
  'limit',
  'system',
  'partial',
  'consent-denied',
  'projection-failed',
  'screenshot-failed',
  'low-storage',
  'device-missing',
  'notification-missing',
];

const idsArb = fc.uniqueArray(fc.integer({ min: 0, max: 100000 }), { minLength: 1, maxLength: 12 }).map((ns) =>
  ns.map((n) => `tc-${n}`),
);

const resultArb: fc.Arbitrary<RunResult | null> = fc.constantFrom<RunResult | null>('Pass', 'Fail', 'Blocked', null);

function eventsArb(ids: string[]): fc.Arbitrary<OutboxEvent[]> {
  const idArb = fc.integer({ min: 0, max: 40 }).map((n) => `ev-${n}`);
  const tcArb = fc.oneof(fc.constantFrom(...ids), fc.constant('tc-unknown'));
  const progress = fc.record({
    id: idArb,
    type: fc.constant('progress' as const),
    revision: fc.nat(1000),
    index: fc.nat(30),
    done: fc.subarray(ids),
    sensitiveWarningShown: fc.boolean(),
  });
  const capture = fc.record({
    id: idArb,
    type: fc.constant('capture' as const),
    status: fc.constantFrom('started' as const, 'stopped' as const, 'failed' as const),
    reason: fc.constantFrom(...REASONS),
  });
  const evidence = fc.record({
    id: idArb,
    type: fc.constant('evidence' as const),
    evidenceId: fc.integer({ min: 0, max: 40 }).map((n) => `evd-${n}`),
    kind: fc.constantFrom('image' as const, 'video' as const),
    testCaseId: tcArb,
    device: fc.constantFrom('Pixel 7', 'Galaxy A52'),
    capturedAt: fc.constant('2025-01-01T00:00:00.000Z'),
    path: fc.constant('file:///doc/evidence/x.png'),
    partial: fc.boolean(),
  });
  return fc.array(fc.oneof(progress, capture, evidence), { maxLength: 25 });
}

const scenarioArb = idsArb.chain((ids) =>
  fc.record({
    ids: fc.constant(ids),
    results: fc.array(resultArb, { minLength: ids.length, maxLength: ids.length }),
    events: eventsArb(ids),
    applied: fc.subarray(Array.from({ length: 41 }, (_, i) => `ev-${i}`)),
    actions: fc.array(
      fc.constantFrom<ProgressAction>({ type: 'DONE' }, { type: 'BACK' }),
      { maxLength: 20 },
    ),
    index: fc.nat(ids.length - 1),
  }),
);

function snapshotResults(draft: OutboxDraft): Record<string, RunResult | null> {
  const out: Record<string, RunResult | null> = {};
  for (const [k, v] of Object.entries(draft)) out[k] = v.result;
  return out;
}

describe('Property 3: overlay events never decide results or undo progress', () => {
  it('applyOutboxEvents leaves every RunTestCaseResult.result unchanged', () => {
    fc.assert(
      fc.property(scenarioArb, ({ ids, results, events, applied }) => {
        const draft: OutboxDraft = {};
        ids.forEach((id, i) => {
          draft[id] = { scenarioTestCaseId: id, result: results[i], evidence: [] };
        });
        const before = snapshotResults(draft);

        const out = applyOutboxEvents(draft, events, new Set(applied), ids);

        const after = snapshotResults(out.draft);
        for (const id of Object.keys(before)) {
          expect(after[id]).toBe(before[id]);
        }
        // Tidak ada entri baru yang membawa result bukan null
        for (const id of Object.keys(after)) {
          if (!(id in before)) expect(after[id]).toBeNull();
        }
      }),
      { numRuns: 200 },
    );
  });

  it('a capture event with status failed leaves the draft and done set unchanged', () => {
    fc.assert(
      fc.property(
        scenarioArb,
        fc.constantFrom(...REASONS),
        ({ ids, results, actions, index }, reason) => {
          let state: ProgressState = {
            projectId: 'p1',
            revision: 0,
            index,
            total: ids.length,
            testCaseIds: ids,
            done: [],
            runDevice: null,
            sensitiveWarningShown: false,
            updatedAt: '2025-01-01T00:00:00.000Z',
          };
          for (const a of actions) state = applyProgressAction(state, a);
          const doneBefore = [...state.done];

          const draft: OutboxDraft = {};
          ids.forEach((id, i) => {
            draft[id] = { scenarioTestCaseId: id, result: results[i], evidence: [] };
          });
          const failed: OutboxEvent = { id: 'cap-failed', type: 'capture', status: 'failed', reason };
          const out = applyOutboxEvents(draft, [failed], new Set());

          expect(out.draft).toEqual(draft);
          // done milik ProgressState; overlay capture tidak menyentuhnya
          expect(state.done).toEqual(doneBefore);
        },
      ),
      { numRuns: 200 },
    );
  });
});
