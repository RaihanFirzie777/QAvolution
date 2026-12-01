// Feature: phase6-test-overlay, Property 5: Captured evidence is typed and linked
// **Validates: Requirements 6.2, 5.4**
import fc from 'fast-check';
import { applyOutboxEvents, type OutboxEvent } from '../outbox';

type EvidenceEvent = Extract<OutboxEvent, { type: 'evidence' }>;

const tcArb = fc.integer({ min: 0, max: 10 }).map((n) => `tc-${n}`);

const evidenceEventArb: fc.Arbitrary<EvidenceEvent> = fc.record({
  id: fc.integer({ min: 0, max: 1000 }).map((n) => `evt-${n}`),
  type: fc.constant('evidence' as const),
  evidenceId: fc.integer({ min: 0, max: 1000 }).map((n) => `ev-${n}`),
  kind: fc.constantFrom('image' as const, 'video' as const),
  testCaseId: tcArb,
  device: fc.constantFrom('Pixel 7', 'Galaxy A54', 'Redmi Note 12'),
  capturedAt: fc.constant('2025-01-01T00:00:00.000Z'),
  path: fc.integer({ min: 0, max: 1000 }).map((n) => `file:///data/evidence/ev-${n}.png`),
  partial: fc.boolean(),
});

describe('Property 5: Captured evidence is typed and linked', () => {
  it('maps a valid evidence event to a typed, linked EvidenceItem from overlay', () => {
    fc.assert(
      fc.property(evidenceEventArb, fc.boolean(), (event, withKnown) => {
        const known = withKnown
          ? Array.from({ length: 11 }, (_, i) => `tc-${i}`)
          : undefined;
        const { draft, applied } = applyOutboxEvents({}, [event], new Set(), known);
        const items = draft[event.testCaseId].evidence;
        expect(items).toHaveLength(1);
        const item = items[0];
        expect(item.type).toBe(event.kind);
        expect(item.testCaseId).toBe(event.testCaseId);
        expect(item.device).toBe(event.device);
        expect(item.source).toBe('overlay');
        expect(item.partial).toBe(event.partial);
        expect(item.id).toBe(event.evidenceId);
        expect(item.uri).toBe(event.path);
        expect(applied.has(event.id)).toBe(true);
        expect(draft[event.testCaseId].result).toBeNull();
      }),
      { numRuns: 100 },
    );
  });

  it('every item in a draft built from many events keeps its own event values', () => {
    fc.assert(
      fc.property(fc.array(evidenceEventArb, { maxLength: 15 }), (events) => {
        const unique = events.map((e, i) => ({ ...e, id: `evt-${i}` }));
        const { draft } = applyOutboxEvents({}, unique, new Set());
        for (const [tcId, entry] of Object.entries(draft)) {
          for (const item of entry.evidence) {
            const src = unique.find((e) => e.evidenceId === item.id && e.testCaseId === tcId);
            expect(src).toBeDefined();
            expect(item.type).toBe(src!.kind);
            expect(item.device).toBe(src!.device);
            expect(item.partial).toBe(src!.partial);
            expect(item.source).toBe('overlay');
            expect(item.testCaseId).toBe(tcId);
          }
        }
      }),
      { numRuns: 100 },
    );
  });
});
