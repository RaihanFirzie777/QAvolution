import fc from 'fast-check';
import { CircuitBreaker } from '../src/integration/circuitBreaker';

/** Jam palsu: `t` dimajukan manual oleh tes. */
function fakeClock() {
  const clock = { t: 0 };
  return { clock, now: () => clock.t };
}

/** Satu percobaan panggilan: mengembalikan true bila fetch (simulasi) benar-benar dipanggil. */
function attempt(breaker: CircuitBreaker, counter: { calls: number }): boolean {
  if (!breaker.canCall()) return false;
  counter.calls += 1;
  breaker.onFailure();
  return true;
}

describe('CircuitBreaker', () => {
  it('stays closed until the failure threshold is reached', () => {
    const { clock, now } = fakeClock();
    const breaker = new CircuitBreaker({ failureThreshold: 3, openMs: 1000, now });
    breaker.onFailure();
    breaker.onFailure();
    expect(breaker.canCall()).toBe(true);
    breaker.onFailure();
    expect(breaker.canCall()).toBe(false);
    clock.t = 999;
    expect(breaker.canCall()).toBe(false);
  });

  it('a success resets the failure count', () => {
    const { now } = fakeClock();
    const breaker = new CircuitBreaker({ failureThreshold: 2, openMs: 1000, now });
    breaker.onFailure();
    breaker.onSuccess();
    breaker.onFailure();
    expect(breaker.canCall()).toBe(true);
  });

  // Feature: phase5-api-gateway, Property 8: setelah N kegagalan beruntun, panggilan berikutnya tidak memanggil fetch; setelah openMs, satu panggilan lewat
  // **Validates: Requirements 3.6**
  it('Property 8: after N failures no call is made; after openMs exactly one trial call goes through', () => {
    fc.assert(
      fc.property(
        fc.tuple(fc.integer({ min: 1, max: 10 }), fc.integer({ min: 1, max: 60000 })).chain(([n, openMs]) =>
          fc.tuple(
            fc.constant(n),
            fc.constant(openMs),
            fc.array(fc.integer({ min: 0, max: openMs - 1 }), { minLength: 1, maxLength: 20 }),
          ),
        ),
        ([n, openMs, offsets]) => {
          const { clock, now } = fakeClock();
          const breaker = new CircuitBreaker({ failureThreshold: n, openMs, now });
          const counter = { calls: 0 };

          // N kegagalan beruntun membuka breaker.
          for (let i = 0; i < n; i++) {
            expect(attempt(breaker, counter)).toBe(true);
          }
          expect(counter.calls).toBe(n);

          // Selama openMs, tidak ada panggilan yang sampai ke fetch.
          const openedAt = clock.t;
          for (const offset of offsets) {
            clock.t = openedAt + offset;
            expect(attempt(breaker, counter)).toBe(false);
          }
          expect(counter.calls).toBe(n);

          // Tepat setelah openMs, satu panggilan percobaan lewat.
          clock.t = openedAt + openMs;
          expect(attempt(breaker, counter)).toBe(true);
          expect(counter.calls).toBe(n + 1);

          // Selagi percobaan belum selesai (sebelum jendela openMs berikutnya), panggilan lain tetap ditolak.
          clock.t = openedAt + openMs + (openMs - 1);
          expect(attempt(breaker, counter)).toBe(false);
          expect(counter.calls).toBe(n + 1);
        },
      ),
      { numRuns: 100 },
    );
  });

  // Feature: phase5-api-gateway, Property 8: percobaan yang berhasil menutup breaker kembali
  // **Validates: Requirements 3.6**
  it('Property 8: a successful trial call closes the breaker again', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10 }),
        fc.integer({ min: 1, max: 60000 }),
        (n, openMs) => {
          const { clock, now } = fakeClock();
          const breaker = new CircuitBreaker({ failureThreshold: n, openMs, now });
          for (let i = 0; i < n; i++) breaker.onFailure();
          expect(breaker.canCall()).toBe(false);

          clock.t = openMs;
          expect(breaker.canCall()).toBe(true);
          breaker.onSuccess();

          expect(breaker.canCall()).toBe(true);
          // Setelah reset, satu kegagalan hanya membuka breaker bila threshold-nya 1.
          breaker.onFailure();
          expect(breaker.canCall()).toBe(n > 1);
        },
      ),
      { numRuns: 100 },
    );
  });
});
