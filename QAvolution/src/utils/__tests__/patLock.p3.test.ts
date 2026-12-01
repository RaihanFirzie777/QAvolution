import * as fc from 'fast-check';
import {
  deriveLockState,
  nextLockState,
  type PatLockEvent,
  type PatLockState,
} from '../patLock';

const ALL_STATES: PatLockState[] = ['missing', 'locked', 'expired'];

const stateArb = fc.constantFrom<PatLockState>(...ALL_STATES);
const eventArb = fc.constantFrom<PatLockEvent>(
  { type: 'saved' },
  { type: 'replaced' },
  { type: 'deleted' },
  { type: 'expired' },
);
const metaArb = fc.oneof(
  fc.constant(null),
  fc.record({ expired: fc.boolean() }),
);

describe('patLock Property 3', () => {
  // Feature: phase5-pat-lock, Property 3: Lock state transitions are total and valid
  // **Validates: Requirements 2.1, 7.1, 7.5, 8.4**

  it('every state and event yields a valid state with the table outcome', () => {
    fc.assert(
      fc.property(stateArb, eventArb, (state, event) => {
        const next = nextLockState(state, event);
        expect(ALL_STATES).toContain(next);
        if (event.type === 'saved' || event.type === 'replaced') {
          expect(next).toBe('locked');
        } else if (event.type === 'deleted') {
          expect(next).toBe('missing');
        } else if (state === 'missing') {
          expect(next).toBe('missing');
        } else {
          expect(next).toBe('expired');
        }
      }),
      { numRuns: 100 },
    );
  });

  it('any event sequence from any start stays inside the valid state set', () => {
    fc.assert(
      fc.property(
        stateArb,
        fc.array(eventArb, { maxLength: 30 }),
        (start, events) => {
          let state = start;
          for (const event of events) {
            state = nextLockState(state, event);
            expect(ALL_STATES).toContain(state);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('a state never returns to locked through expired without a save or replace', () => {
    fc.assert(
      fc.property(
        stateArb,
        fc.array(eventArb, { maxLength: 30 }),
        (start, events) => {
          let state = start;
          for (const event of events) {
            const prev = state;
            state = nextLockState(state, event);
            // Only saved or replaced may make the PAT locked from a non-locked state.
            if (state === 'locked' && prev !== 'locked') {
              expect(event.type === 'saved' || event.type === 'replaced').toBe(true);
            }
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('deriveLockState gives missing without a PAT and never gives an unlocked state', () => {
    fc.assert(
      fc.property(fc.boolean(), metaArb, (hasPat, meta) => {
        const state = deriveLockState(hasPat, meta);
        expect(ALL_STATES).toContain(state);
        if (!hasPat) {
          expect(state).toBe('missing');
        } else if (meta === null) {
          expect(state).toBe('locked');
        } else {
          expect(state).toBe(meta.expired ? 'expired' : 'locked');
        }
      }),
      { numRuns: 100 },
    );
  });
});
