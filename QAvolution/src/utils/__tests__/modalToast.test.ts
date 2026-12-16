// Phase 10 task 25.2: logika murni notifikasi di dalam Modal.
// **Validates: Requirements 23.1, 23.2**
import fc from 'fast-check';

import { nextToastState, TOAST_DEFAULT_MS, TOAST_INITIAL, ToastEvent, ToastState } from '../modalToast';

describe('modalToast', () => {
  it('default duration is 4000 ms', () => {
    expect(TOAST_DEFAULT_MS).toBe(4000);
  });

  it('show replaces message, dismiss clears, blank is ignored', () => {
    const a = nextToastState(TOAST_INITIAL, { type: 'show', message: 'A' });
    expect(a.message).toBe('A');
    expect(nextToastState(a, { type: 'show', message: 'B' }).message).toBe('B');
    expect(nextToastState(a, { type: 'show', message: '   ' })).toBe(a);
    expect(nextToastState(a, { type: 'show', message: '' })).toBe(a);
    expect(nextToastState(a, { type: 'dismiss' }).message).toBeNull();
  });

  const eventArb: fc.Arbitrary<ToastEvent> = fc.oneof(
    fc.string().map((message): ToastEvent => ({ type: 'show', message })),
    fc.constant<ToastEvent>({ type: 'dismiss' }),
  );

  it('property: last non-blank show wins unless a dismiss follows', () => {
    fc.assert(
      fc.property(fc.array(eventArb), (events) => {
        const final = events.reduce<ToastState>(nextToastState, TOAST_INITIAL);
        let expected: string | null = null;
        for (const e of events) {
          if (e.type === 'dismiss') expected = null;
          else if (e.message.trim() !== '') expected = e.message;
        }
        expect(final.message).toBe(expected);
      }),
      { numRuns: 100 },
    );
  });

  it('property: dismiss always clears', () => {
    fc.assert(
      fc.property(fc.array(eventArb), (events) => {
        const s = events.reduce<ToastState>(nextToastState, TOAST_INITIAL);
        expect(nextToastState(s, { type: 'dismiss' }).message).toBeNull();
      }),
      { numRuns: 100 },
    );
  });
});
