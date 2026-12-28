import fc from 'fast-check';
import { isPullDone, shouldStartPull } from '../defectPull';

// Phase 12 Part 2 task 56.2: tarik untuk refresh di Defect Tracker.

describe('shouldStartPull', () => {
  it('memulai tarikan hanya saat querying benar dan belum ada tarikan aktif (Requirement 56.3, 56.5)', () => {
    expect(shouldStartPull(true, null)).toBe(true);
    expect(shouldStartPull(false, null)).toBe(false);
    expect(shouldStartPull(true, 3)).toBe(false);
    expect(shouldStartPull(false, 3)).toBe(false);
    expect(shouldStartPull(true, 0)).toBe(false);
  });
});

describe('isPullDone', () => {
  it('selesai bila tidak ada tarikan, atau loadedKey sudah mencapai pullKey (Requirement 56.4, 56.9)', () => {
    expect(isPullDone(null, -1)).toBe(true);
    expect(isPullDone(0, -1)).toBe(false);
    expect(isPullDone(2, 1)).toBe(false);
    expect(isPullDone(2, 2)).toBe(true);
    expect(isPullDone(2, 5)).toBe(true);
  });
});

type PullEvent =
  | { type: 'pull'; querying: boolean }
  | { type: 'refresh' }
  | { type: 'complete' };

const eventArb: fc.Arbitrary<PullEvent> = fc.oneof(
  fc.record({ type: fc.constant('pull' as const), querying: fc.boolean() }),
  fc.constant({ type: 'refresh' as const }),
  fc.constant({ type: 'complete' as const }),
);

describe('Property 18', () => {
  // Feature: phase12-enhancement, Property 18: Indikator tarik berhenti setelah pemuatannya selesai
  // **Validates: Requirements 56.3, 56.4, 56.5, 56.9**
  it('Feature: phase12-enhancement, Property 18: indikator tarik berhenti setelah pemuatannya selesai', () => {
    fc.assert(
      fc.property(fc.array(eventArb, { maxLength: 60 }), (events) => {
        // Simulasi state layar: refreshKey, loadedKey grafik (refreshKey pemuatan terakhir yang selesai), pullKey.
        let refreshKey = 0;
        let loadedKey = -1;
        let pullKey: number | null = null;
        // Oracle independen: apakah sudah ada penyelesaian pemuatan sejak tarikan aktif dimulai.
        let completedSinceStart = false;

        for (const ev of events) {
          if (ev.type === 'pull') {
            const wasActive = pullKey !== null;
            const started = shouldStartPull(ev.querying, pullKey);
            // Tarikan saat querying salah tidak pernah memulai indikator.
            if (!ev.querying) expect(started).toBe(false);
            // Tarikan saat indikator aktif tidak memulai tarikan baru.
            if (wasActive) expect(started).toBe(false);
            if (started) {
              pullKey = refreshKey + 1;
              refreshKey += 1;
              completedSinceStart = false;
              // Indikator tidak langsung berhenti sebelum pemuatan tarikan itu selesai.
              expect(isPullDone(pullKey, loadedKey)).toBe(false);
            }
          } else if (ev.type === 'refresh') {
            refreshKey += 1;
          } else {
            // Penyelesaian pemuatan grafik (berhasil atau gagal) dengan kunci refresh saat itu.
            loadedKey = refreshKey;
            if (pullKey !== null) completedSinceStart = true;
          }

          // Efek layar: indikator berhenti tepat saat ada penyelesaian dengan loadedKey >= pullKey.
          if (pullKey !== null) {
            const done = isPullDone(pullKey, loadedKey);
            expect(done).toBe(completedSinceStart);
            if (done) {
              expect(loadedKey).toBeGreaterThanOrEqual(pullKey);
              pullKey = null;
            }
          }
          expect(isPullDone(pullKey, loadedKey)).toBe(pullKey === null);
        }
      }),
      { numRuns: 200 },
    );
  });
});
