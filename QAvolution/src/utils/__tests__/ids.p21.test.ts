import fc from 'fast-check';
import { IdSeed, nextId } from '../ids';

// Feature: phase3-workspace-navigation, Property 21: Unique id generation
// For any sequence of id requests against a state, `nextId` returns identifiers that do not
// collide with existing record ids.
// **Validates: Requirements 7.4**

const PREFIXES = ['REQ', 'TC', 'EV', 'ACT'] as const;

// Keep `now` plus all advances well inside the safe-integer range (nextId rejects
// negative and non-integer values).
const MAX_NOW = 2 ** 45;
const MAX_DELTA = 1_000_000;

const prefixArb = fc.constantFrom(...PREFIXES);

// One id request: the prefix to use and how far the clock moves before the next request
// (0 models several requests within the same millisecond).
const requestArb = fc.record({
  prefix: prefixArb,
  nowDelta: fc.integer({ min: 0, max: MAX_DELTA }),
});

// Existing records of the state: each was created earlier with some prefix and timestamp,
// using counters 0..n-1 (the counter the state has already handed out).
const existingArb = fc.array(
  fc.record({ prefix: prefixArb, now: fc.integer({ min: 0, max: MAX_NOW }) }),
  { maxLength: 30 },
);

describe('Property 21: Unique id generation', () => {
  it('ids from a request sequence are distinct and never collide with existing record ids', () => {
    fc.assert(
      fc.property(
        existingArb,
        fc.integer({ min: 0, max: MAX_NOW }),
        fc.array(requestArb, { minLength: 1, maxLength: 50 }),
        (existing, startNow, requests) => {
          const existingIds = existing.map((rec, counter) =>
            nextId(rec.prefix, { counter, now: rec.now }),
          );
          const taken = new Set(existingIds);

          // The state continues from its current counter; the caller advances it after
          // every call, and the clock never goes backwards.
          const seed: IdSeed = { counter: existing.length, now: startNow };
          const generated: string[] = [];
          for (const req of requests) {
            const id = nextId(req.prefix, { ...seed });
            expect(taken.has(id)).toBe(false);
            taken.add(id);
            generated.push(id);
            seed.counter += 1;
            seed.now += req.nowDelta;
          }

          expect(new Set(generated).size).toBe(requests.length);
        },
      ),
      { numRuns: 200 },
    );
  });
});
