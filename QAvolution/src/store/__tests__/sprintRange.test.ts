// src/store/__tests__/sprintRange.test.ts
// Phase 9, task 7.4: penyimpanan sprintRanges per produk (Property 10 dan 11).

import * as fc from 'fast-check';

import { createEmptyState, deserialize, serialize } from '../../services/workspaceStorage';
import type { AppState } from '../../types/workspace';
import { STATE_VERSION } from '../seed';
import {
  clearSprintRange,
  sanitizeSprintRanges,
  setSprintRange,
  sprintRangeFor,
} from '../sprintRange';

const RUNS = { numRuns: 100 };

const pad = (n: number, w: number) => String(n).padStart(w, '0');
const iso = (y: number, m: number, d: number) => `${pad(y, 4)}-${pad(m, 2)}-${pad(d, 2)}`;

const dateArb = fc
  .tuple(fc.integer({ min: 2000, max: 2100 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 }))
  .map(([y, m, d]) => iso(y, m, d));

/** Valid range: start <= end. */
const rangeArb = fc.tuple(dateArb, dateArb).map(([a, b]) => (a <= b ? { start: a, end: b } : { start: b, end: a }));

const productIdArb = fc.constantFrom('p1', 'p2', 'p3', 'p4');

const nonexistentDateArb = fc.constantFrom('2025-02-30', '2025-13-01', '2025-00-10', '2025-04-31', '2023-02-29', '2025-1-1', 'abc', '');

function baseState(): AppState {
  return createEmptyState();
}

describe('sprintRange store: contoh', () => {
  it('set lalu sprintRangeFor mengembalikan rentang', () => {
    const s = setSprintRange(baseState(), 'p1', '2025-03-01', '2025-03-14');
    expect(sprintRangeFor(s, 'p1')).toEqual({ start: '2025-03-01', end: '2025-03-14' });
    expect(sprintRangeFor(s, 'p2')).toBeNull();
  });

  it('start sama dengan end valid', () => {
    const s = setSprintRange(baseState(), 'p1', '2025-03-01', '2025-03-01');
    expect(sprintRangeFor(s, 'p1')).toEqual({ start: '2025-03-01', end: '2025-03-01' });
  });

  it('akhir sebelum mulai ditolak (state sama)', () => {
    const s = baseState();
    expect(setSprintRange(s, 'p1', '2025-03-14', '2025-03-01')).toBe(s);
  });

  it('tanggal kalender tidak ada ditolak (state sama)', () => {
    const s = baseState();
    expect(setSprintRange(s, 'p1', '2025-02-30', '2025-03-01')).toBe(s);
    expect(setSprintRange(s, 'p1', '2025-03-01', '2025-13-01')).toBe(s);
  });

  it('clear hanya menghapus produk yang dituju', () => {
    let s = setSprintRange(baseState(), 'p1', '2025-03-01', '2025-03-14');
    s = setSprintRange(s, 'p2', '2025-04-01', '2025-04-10');
    const c = clearSprintRange(s, 'p1');
    expect(sprintRangeFor(c, 'p1')).toBeNull();
    expect(sprintRangeFor(c, 'p2')).toEqual({ start: '2025-04-01', end: '2025-04-10' });
  });

  it('clear produk tanpa rentang mengembalikan state yang sama', () => {
    const s = baseState();
    expect(clearSprintRange(s, 'p1')).toBe(s);
  });
});

describe('sprintRange store: Property 10 (simpan, muat, hapus)', () => {
  it('set lalu read menghasilkan rentang yang sama', () => {
    fc.assert(
      fc.property(productIdArb, rangeArb, (pid, r) => {
        const s = setSprintRange(baseState(), pid, r.start, r.end);
        expect(sprintRangeFor(s, pid)).toEqual(r);
      }),
      RUNS,
    );
  });

  it('clear menghapus hanya produk itu', () => {
    fc.assert(
      fc.property(rangeArb, rangeArb, (r1, r2) => {
        let s = setSprintRange(baseState(), 'p1', r1.start, r1.end);
        s = setSprintRange(s, 'p2', r2.start, r2.end);
        const c = clearSprintRange(s, 'p1');
        expect(sprintRangeFor(c, 'p1')).toBeNull();
        expect(sprintRangeFor(c, 'p2')).toEqual(r2);
      }),
      RUNS,
    );
  });

  it('set dengan rentang tidak valid mengembalikan state yang sama', () => {
    fc.assert(
      fc.property(
        productIdArb,
        fc.tuple(dateArb, dateArb).filter(([a, b]) => a !== b),
        nonexistentDateArb,
        dateArb,
        (pid, [a, b], bad, ok) => {
          const s = baseState();
          const [lo, hi] = a < b ? [a, b] : [b, a];
          expect(setSprintRange(s, pid, hi, lo)).toBe(s); // akhir sebelum mulai
          expect(setSprintRange(s, pid, bad, ok)).toBe(s); // tanggal tidak ada
          expect(setSprintRange(s, pid, ok, bad)).toBe(s);
        },
      ),
      RUNS,
    );
  });

  it('state masukan tidak dimutasi', () => {
    fc.assert(
      fc.property(productIdArb, rangeArb, rangeArb, (pid, r1, r2) => {
        const s = setSprintRange(baseState(), 'p1', r1.start, r1.end);
        const before = JSON.stringify(s);
        const frozen = Object.freeze({ ...s, sprintRanges: Object.freeze({ ...s.sprintRanges }) }) as AppState;
        setSprintRange(frozen, pid, r2.start, r2.end);
        clearSprintRange(frozen, pid);
        sanitizeSprintRanges(frozen);
        expect(JSON.stringify(frozen)).toBe(before);
      }),
      RUNS,
    );
  });

  it('round-trip serialize lalu deserialize mempertahankan sprintRanges', () => {
    fc.assert(
      fc.property(rangeArb, rangeArb, (r1, r2) => {
        let s = setSprintRange(baseState(), 'p1', r1.start, r1.end);
        s = setSprintRange(s, 'p2', r2.start, r2.end);
        const loaded = deserialize(serialize(s));
        expect(loaded).not.toBeNull();
        expect(loaded?.sprintRanges).toEqual(s.sprintRanges);
        expect(sprintRangeFor(loaded as AppState, 'p1')).toEqual(r1);
      }),
      RUNS,
    );
  });
});

describe('sprintRange store: Property 11 (state lama dan data rusak)', () => {
  it('STATE_VERSION tetap 2', () => {
    expect(STATE_VERSION).toBe(2);
  });

  it('state lama tanpa sprintRanges termuat tanpa field itu', () => {
    const old = baseState();
    expect('sprintRanges' in old).toBe(false);
    const loaded = deserialize(JSON.stringify(old));
    expect(loaded).not.toBeNull();
    expect(loaded && 'sprintRanges' in loaded).toBe(false);
    expect(loaded?.version).toBe(STATE_VERSION);
    expect(sprintRangeFor(loaded as AppState, 'p1')).toBeNull();
  });

  it('entri tidak valid dibuang tanpa menolak state', () => {
    const raw = {
      ...baseState(),
      sprintRanges: {
        good: { start: '2025-03-01', end: '2025-03-14' },
        reversed: { start: '2025-03-14', end: '2025-03-01' },
        nonexistent: { start: '2025-02-30', end: '2025-03-01' },
        wrongType: { start: 5, end: 6 },
        missing: { start: '2025-03-01' },
        nul: null,
        text: 'x',
      },
    };
    const loaded = deserialize(JSON.stringify(raw));
    expect(loaded).not.toBeNull();
    expect(loaded?.sprintRanges).toEqual({ good: { start: '2025-03-01', end: '2025-03-14' } });
  });

  it('entri tidak valid apa pun dibuang, entri valid dipertahankan (properti)', () => {
    fc.assert(
      fc.property(rangeArb, nonexistentDateArb, dateArb, (good, bad, ok) => {
        const raw = {
          ...baseState(),
          sprintRanges: { good, bad: { start: bad, end: ok } },
        };
        const loaded = deserialize(JSON.stringify(raw));
        expect(loaded).not.toBeNull();
        expect(loaded?.sprintRanges).toEqual({ good });
      }),
      RUNS,
    );
  });

  it('sprintRanges yang bukan record dibuang tanpa menolak state', () => {
    for (const bogus of ['abc', 42, true, null, [1, 2], [{ start: '2025-03-01', end: '2025-03-02' }]]) {
      const loaded = deserialize(JSON.stringify({ ...baseState(), sprintRanges: bogus }));
      expect(loaded).not.toBeNull();
      expect(loaded && 'sprintRanges' in loaded).toBe(false);
    }
  });

  it('sprintRangeFor mengabaikan entri rusak di state dalam memori', () => {
    const s = { ...baseState(), sprintRanges: { p1: { start: '2025-03-14', end: '2025-03-01' } } } as AppState;
    expect(sprintRangeFor(s, 'p1')).toBeNull();
  });
});
