// Phase 13 task 117.1: hasil gabungan tarik-untuk-segarkan layar detail.
// Validates: Requirements 119.7
import * as fc from 'fast-check';

import { pullRefreshResult, type PullOutcome as Outcome } from '../detailRefresh';

const fail = (message: string, reason?: string): Outcome => ({ ok: false, reason, message });

describe('pullRefreshResult', () => {
  it('daftar kosong: ok', () => {
    expect(pullRefreshResult([])).toEqual({ ok: true });
  });
  it('hanya null: ok', () => {
    expect(pullRefreshResult([null, null, null])).toEqual({ ok: true });
  });
  it('hanya kegagalan skipped: ok', () => {
    expect(pullRefreshResult([fail('x', 'skipped'), null, fail('y', 'skipped')])).toEqual({
      ok: true,
    });
  });
  it('satu kegagalan nyata: ok false dengan pesannya', () => {
    expect(pullRefreshResult([{ ok: true }, fail('gagal', 'network')])).toEqual({
      ok: false,
      message: 'gagal',
    });
  });
  it('dua kegagalan: pesan yang pertama', () => {
    expect(pullRefreshResult([fail('satu', 'a'), fail('dua', 'b')])).toEqual({
      ok: false,
      message: 'satu',
    });
  });
  it('campuran ok, null, skipped dan kegagalan: pesan kegagalan', () => {
    expect(
      pullRefreshResult([{ ok: true }, null, fail('lewat', 'skipped'), fail('nyata'), null]),
    ).toEqual({ ok: false, message: 'nyata' });
  });

  // Feature: phase13-creator-sync, Property 3: pullRefreshResult
  it('Property 3: ok false iff ada kegagalan non-skipped, pesan = yang pertama', () => {
    const outcomeArb: fc.Arbitrary<Outcome> = fc.oneof(
      fc.constant(null),
      fc.constant({ ok: true } as Outcome),
      fc.record({
        ok: fc.constant(false as const),
        reason: fc.option(fc.constantFrom('skipped', 'network', 'auth', 'gone'), {
          nil: undefined,
        }),
        message: fc.string(),
      }),
    );
    fc.assert(
      fc.property(fc.array(outcomeArb, { maxLength: 8 }), (outcomes) => {
        const firstReal = outcomes.find(
          (o): o is { ok: false; reason?: string; message: string } =>
            o !== null && !o.ok && o.reason !== 'skipped',
        );
        const res = pullRefreshResult(outcomes);
        if (!firstReal) return res.ok === true;
        return res.ok === false && res.message === firstReal.message;
      }),
      { numRuns: 100 },
    );
  });
});
