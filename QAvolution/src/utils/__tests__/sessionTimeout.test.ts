// Tes sessionTimeout (Phase 9, task 15.1, Requirement 12, Property 15 sampai 18, 22, 23).
import * as fc from 'fast-check';
import {
  SESSION_IDLE_TIMEOUT_MS,
  endDeferral,
  isSessionExpired,
  msUntilExpiry,
} from '../sessionTimeout';

const RUNS = { numRuns: 100 };
const T = 600000;
const time = fc.integer({ min: 0, max: 4_000_000_000_000 });
const timeout = fc.integer({ min: 1, max: 10_000_000 });

describe('sessionTimeout contoh', () => {
  it('batas 10 menit', () => {
    expect(SESSION_IDLE_TIMEOUT_MS).toBe(T);
    expect(isSessionExpired(1000, 1000 + 599999)).toBe(false);
    expect(isSessionExpired(1000, 1000 + 600000)).toBe(true);
  });

  it('jam mundur tidak habis dan sisa waktu penuh', () => {
    expect(isSessionExpired(5000, 1000)).toBe(false);
    expect(msUntilExpiry(5000, 1000)).toBe(T);
  });

  it('ditunda 30 menit, lalu berakhir: 599.999 ms belum habis, 600.000 ms habis', () => {
    const last = 0;
    expect(isSessionExpired(last, 30 * 60 * 1000, T, true)).toBe(false);
    const endedAt = 30 * 60 * 1000;
    const last2 = endDeferral(last, endedAt);
    expect(last2).toBe(endedAt);
    expect(isSessionExpired(last2, endedAt + 599999)).toBe(false);
    expect(isSessionExpired(last2, endedAt + 600000)).toBe(true);
  });
});

describe('sessionTimeout properti', () => {
  it('Property 15: batas idle', () => {
    fc.assert(
      fc.property(time, time, timeout, (last, now, t) => {
        expect(isSessionExpired(last, now, t)).toBe(now >= last && now - last >= t);
      }),
      RUNS,
    );
  });

  it('Property 16: monotonik terhadap aktivitas', () => {
    fc.assert(
      fc.property(time, time, time, timeout, (a, b, c, t) => {
        const [last1, last2, now] = [a, b, c].sort((x, y) => x - y);
        if (isSessionExpired(last2, now, t)) {
          expect(isSessionExpired(last1, now, t)).toBe(true);
        }
      }),
      RUNS,
    );
  });

  it('Property 17: jam mundur', () => {
    fc.assert(
      fc.property(time, fc.integer({ min: 1, max: 1_000_000 }), timeout, (now, d, t) => {
        const last = now + d;
        expect(isSessionExpired(last, now, t)).toBe(false);
        expect(msUntilExpiry(last, now, t)).toBe(t);
      }),
      RUNS,
    );
  });

  it('Property 18: sisa waktu', () => {
    fc.assert(
      fc.property(time, fc.integer({ min: 0, max: 20_000_000 }), timeout, (last, d, t) => {
        const now = last + d;
        const ms = msUntilExpiry(last, now, t);
        expect(ms).toBeGreaterThanOrEqual(0);
        expect(ms).toBeLessThanOrEqual(t);
        expect(ms === 0).toBe(isSessionExpired(last, now, t));
        expect(isSessionExpired(last, now + ms, t)).toBe(true);
      }),
      RUNS,
    );
  });

  it('Property 22: tidak pernah kedaluwarsa selama ditunda', () => {
    fc.assert(
      fc.property(time, time, timeout, (last, now, t) => {
        expect(isSessionExpired(last, now, t, true)).toBe(false);
      }),
      RUNS,
    );
  });

  it('Property 23: kedaluwarsa tepat setelah penundaan berakhir', () => {
    fc.assert(
      fc.property(time, time, timeout, (last, endedAt, t) => {
        const last2 = endDeferral(last, endedAt);
        expect(last2).toBeGreaterThanOrEqual(last);
        expect(last2).toBeGreaterThanOrEqual(endedAt);
        expect(isSessionExpired(last2, endedAt + t - 1, t)).toBe(false);
        if (last <= endedAt) {
          expect(isSessionExpired(last2, endedAt + t, t)).toBe(true);
        }
      }),
      RUNS,
    );
  });
});
