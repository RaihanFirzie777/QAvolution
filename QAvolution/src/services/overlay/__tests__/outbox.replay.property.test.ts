// Feature: phase6-test-overlay, Property 4: Replaying outbox events has no extra effect
// **Validates: Requirements 4.3, 6.2**
import fc from 'fast-check';
import { applyOutboxEvents, type OutboxDraft, type OutboxEvent } from '../outbox';

const idArb = fc.integer({ min: 0, max: 10 }).map((n) => `tc-${n}`);

const evidenceArb: fc.Arbitrary<OutboxEvent> = fc.record({
  id: fc.constant(''),
  type: fc.constant('evidence' as const),
  evidenceId: fc.integer({ min: 0, max: 1000 }).map((n) => `ev-${n}`),
  kind: fc.constantFrom('image' as const, 'video' as const),
  testCaseId: idArb,
  device: fc.constantFrom('Pixel 7', 'Galaxy A54'),
  capturedAt: fc.constant('2025-01-01T00:00:00.000Z'),
  path: fc.integer({ min: 0, max: 1000 }).map((n) => `file:///data/ev-${n}.png`),
  partial: fc.boolean(),
});

const captureArb: fc.Arbitrary<OutboxEvent> = fc.record({
  id: fc.constant(''),
  type: fc.constant('capture' as const),
  status: fc.constantFrom('started' as const, 'stopped' as const, 'failed' as const),
  reason: fc.constantFrom('user' as const, 'partial' as const, 'screenshot-failed' as const),
});

const progressArb: fc.Arbitrary<OutboxEvent> = fc.record({
  id: fc.constant(''),
  type: fc.constant('progress' as const),
  revision: fc.nat(50),
  index: fc.nat(10),
  done: fc.array(idArb, { maxLength: 5 }),
  sensitiveWarningShown: fc.boolean(),
});

// Daftar kejadian dengan id unik (id menentukan isi kejadian).
const uniqueEventsArb: fc.Arbitrary<OutboxEvent[]> = fc
  .array(fc.oneof(evidenceArb, captureArb, progressArb), { maxLength: 15 })
  .map((evs) => evs.map((e, i) => ({ ...e, id: `evt-${i}` }) as OutboxEvent));

const draftArb: fc.Arbitrary<OutboxDraft> = fc
  .uniqueArray(idArb, { maxLength: 4 })
  .map((ids) =>
    Object.fromEntries(
      ids.map((id) => [id, { scenarioTestCaseId: id, result: null, evidence: [] }]),
    ),
  );

describe('Property 4: replaying outbox events has no extra effect', () => {
  it('duplikasi dan pengacakan id yang sudah diterapkan tidak mengubah draft', () => {
    fc.assert(
      fc.property(
        draftArb,
        uniqueEventsArb,
        fc.infiniteStream(fc.nat()),
        (draft, events, rnd) => {
          const once = applyOutboxEvents(draft, events, new Set());

          // Putar ulang semua kejadian dalam urutan acak dengan duplikat.
          const it = rnd[Symbol.iterator]();
          const replay = [...events, ...events].sort(() => (it.next().value as number) % 3 - 1);
          const again = applyOutboxEvents(once.draft, replay, once.applied);

          expect(again.draft).toEqual(once.draft);
          expect([...again.applied].sort()).toEqual([...once.applied].sort());
        },
      ),
      { numRuns: 100 },
    );
  });

  it('daftar dengan duplikat sama dengan menerapkan tiap id unik sekali (urutan kemunculan pertama)', () => {
    fc.assert(
      fc.property(
        draftArb,
        uniqueEventsArb,
        fc.array(fc.nat(), { maxLength: 15 }),
        (draft, events, picks) => {
          if (events.length === 0) return;
          const dupes = picks.map((p) => events[p % events.length]);
          // Duplikat disisipkan setelah kemunculan pertama masing-masing.
          const withDupes: OutboxEvent[] = [];
          const seen = new Set<string>();
          for (const e of events) {
            withDupes.push(e);
            seen.add(e.id);
            for (const d of dupes) if (seen.has(d.id) && d.id === e.id) withDupes.push(d);
          }

          const expected = applyOutboxEvents(draft, events, new Set());
          const actual = applyOutboxEvents(draft, withDupes, new Set());

          expect(actual.draft).toEqual(expected.draft);
          expect(actual.applied).toEqual(expected.applied);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('menerapkan dalam dua kelompok sama dengan sekali jalan (urutan konsisten)', () => {
    fc.assert(
      fc.property(draftArb, uniqueEventsArb, fc.nat(), (draft, events, cut) => {
        const k = events.length === 0 ? 0 : cut % (events.length + 1);
        const whole = applyOutboxEvents(draft, events, new Set());
        const first = applyOutboxEvents(draft, events.slice(0, k), new Set());
        const second = applyOutboxEvents(first.draft, events.slice(k), first.applied);

        expect(second.draft).toEqual(whole.draft);
        expect(second.applied).toEqual(whole.applied);
      }),
      { numRuns: 100 },
    );
  });
});
