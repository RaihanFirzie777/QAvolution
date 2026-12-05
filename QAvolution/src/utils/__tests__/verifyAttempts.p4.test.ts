import * as fc from 'fast-check';
import {
  COOLDOWN_MS,
  MAX_FAILURES,
  createAttemptStore,
  emptyAttempts,
  isBlocked,
  recordFailure,
  recordSuccess,
  type AttemptState,
  type MetaStoreLike,
} from '../verifyAttempts';

function makeFakeStorage(): MetaStoreLike {
  const data = new Map<string, string>();
  return {
    async getItem(key) {
      return data.has(key) ? (data.get(key) as string) : null;
    },
    async setItem(key, value) {
      data.set(key, value);
    },
    async removeItem(key) {
      data.delete(key);
    },
  };
}

type Op =
  | { kind: 'fail'; pn: string }
  | { kind: 'success'; pn: string }
  | { kind: 'tick'; ms: number };

const pnArb = fc.constantFrom('10001', '10002');
const opArb: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ kind: fc.constant('fail' as const), pn: pnArb }),
  fc.record({ kind: fc.constant('success' as const), pn: pnArb }),
  fc.record({
    kind: fc.constant('tick' as const),
    ms: fc.integer({ min: 0, max: COOLDOWN_MS * 2 }),
  }),
);

// Reference model written from the design rules, independent of the module code:
// a blocked window starts at the 3rd consecutive failure and lasts COOLDOWN_MS;
// failures while blocked are ignored; success clears everything.
type Model = { count: number; until: number | null };

function modelFail(m: Model, now: number): Model {
  if (m.until !== null && now < m.until) return m;
  const count = m.count + 1;
  if (count >= MAX_FAILURES) return { count: 0, until: now + COOLDOWN_MS };
  return { count, until: null };
}

function toState(m: Model): AttemptState {
  return { failures: m.count, blockedUntil: m.until };
}

describe('verifyAttempts Property 4', () => {
  // Feature: phase5-pat-lock, Property 4: Attempts limit
  // **Validates: Requirements 4.7, 4.8, 7.2**
  it('matches the reference model for any monotonic clock and per-PN operation sequence', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(opArb, { minLength: 1, maxLength: 80 }), async (ops) => {
        const store = createAttemptStore(makeFakeStorage());
        const models = new Map<string, Model>([
          ['10001', { count: 0, until: null }],
          ['10002', { count: 0, until: null }],
        ]);
        let now = 0;

        for (const op of ops) {
          if (op.kind === 'tick') {
            now += op.ms;
            continue;
          }
          const current = await store.load(op.pn);
          // Persisted state must equal the model state for this PN.
          expect(current).toEqual(toState(models.get(op.pn) as Model));

          if (op.kind === 'fail') {
            const wasBlocked = isBlocked(current, now);
            const next = recordFailure(current, now);
            if (wasBlocked) {
              // Requirement 4.8: no state change while blocked.
              expect(next).toEqual(current);
            }
            models.set(op.pn, modelFail(models.get(op.pn) as Model, now));
            await store.save(op.pn, next);
          } else {
            models.set(op.pn, { count: 0, until: null });
            await store.save(op.pn, recordSuccess(current));
          }

          // Other PNs are unaffected by this operation.
          for (const other of ['10001', '10002']) {
            if (other === op.pn) continue;
            expect(await store.load(other)).toEqual(toState(models.get(other) as Model));
          }
        }

        // Final invariant: blocked exactly while now < blockedUntil for each PN.
        for (const pn of ['10001', '10002']) {
          const s = await store.load(pn);
          const m = models.get(pn) as Model;
          expect(isBlocked(s, now)).toBe(m.until !== null && now < m.until);
        }
      }),
      { numRuns: 200 },
    );
  });

  // Feature: phase5-pat-lock, Property 4: Attempts limit
  // **Validates: Requirements 4.7, 4.8, 7.2**
  it('blocks for exactly COOLDOWN_MS after any third consecutive failure and frees at the boundary', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1e12 }), fc.integer({ min: 0, max: 1e6 }), (start, gap) => {
        let s = emptyAttempts();
        s = recordFailure(s, start);
        s = recordFailure(s, start + gap);
        expect(isBlocked(s, start + gap)).toBe(false);
        s = recordFailure(s, start + gap + 1);
        const until = start + gap + 1 + COOLDOWN_MS;
        expect(s).toEqual({ failures: 0, blockedUntil: until });
        expect(isBlocked(s, until - 1)).toBe(true);
        expect(isBlocked(s, until)).toBe(false);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase5-pat-lock, Property 4: Attempts limit
  // **Validates: Requirements 4.7, 4.8, 7.2**
  it('a success always resets the state to empty regardless of prior failures', () => {
    fc.assert(
      fc.property(
        fc
          .array(fc.integer({ min: 0, max: 1e9 }), { minLength: 0, maxLength: 10 })
          .map((ts) => [...ts].sort((a, b) => a - b)),
        (times) => {
          let s = emptyAttempts();
          for (const t of times) s = recordFailure(s, t);
          expect(recordSuccess(s)).toEqual(emptyAttempts());
        },
      ),
      { numRuns: 100 },
    );
  });
});
