import fc from 'fast-check';
import * as fs from 'fs';
import * as path from 'path';
import { executedPercent, keyFromUrl, runFooterAction, runSegments } from '../projectSummary';

// Phase 13 task 70.1: angka dan aksi Kartu_Ringkasan_Run (Requirement 73).

const num = fc.oneof(
  fc.integer({ min: -5, max: 200 }),
  fc.constantFrom(0, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 1e9),
  fc.double({ min: -10, max: 300, noNaN: true }),
);
const counts = fc.record({ pass: num, fail: num, blocked: num, total: num });

/** Masukan konsisten: bilangan bulat tidak negatif dengan pass + fail + blocked <= total. */
const consistent = fc
  .integer({ min: 1, max: 500 })
  .chain((total) =>
    fc.integer({ min: 0, max: total }).chain((pass) =>
      fc.integer({ min: 0, max: total - pass }).chain((fail) =>
        fc.integer({ min: 0, max: total - pass - fail }).map((blocked) => ({ pass, fail, blocked, total })),
      ),
    ),
  );

describe('executedPercent', () => {
  // Feature: phase13-finalized-project, Property 1: Rentang Persen_Eksekusi
  // **Validates: Requirements 73.5**
  it('Property 1: selalu bilangan bulat 0..100, sama dengan model untuk masukan konsisten, 0 bila total <= 0', () => {
    fc.assert(
      fc.property(counts, (c) => {
        const r = executedPercent(c);
        expect(Number.isInteger(r)).toBe(true);
        expect(r).toBeGreaterThanOrEqual(0);
        expect(r).toBeLessThanOrEqual(100);
        if (!Number.isFinite(c.total) || c.total <= 0) expect(r).toBe(0);
      }),
      { numRuns: 300 },
    );
    fc.assert(
      fc.property(consistent, (c) => {
        expect(executedPercent(c)).toBe(Math.round(((c.pass + c.fail + c.blocked) / c.total) * 100));
      }),
      { numRuns: 200 },
    );
  });

  it('contoh: 1 dari 51 menjadi 2%, total 0 menjadi 0%, semua dinilai 100%', () => {
    expect(executedPercent({ pass: 1, fail: 0, blocked: 0, total: 51 })).toBe(2);
    expect(executedPercent({ pass: 0, fail: 0, blocked: 0, total: 0 })).toBe(0);
    expect(executedPercent({ pass: 3, fail: 1, blocked: 1, total: 5 })).toBe(100);
  });
});

describe('runSegments', () => {
  // Feature: phase13-finalized-project, Property 2: Segmen progress valid
  // **Validates: Requirements 73.2, 73.6**
  it('Property 2: tiap segmen hingga dan >= 0, jumlah <= 100, sama dengan v/total*100 untuk masukan konsisten', () => {
    fc.assert(
      fc.property(counts, (c) => {
        const s = runSegments(c);
        for (const v of [s.pass, s.fail, s.blocked]) {
          expect(Number.isFinite(v)).toBe(true);
          expect(v).toBeGreaterThanOrEqual(0);
        }
        expect(s.pass + s.fail + s.blocked).toBeLessThanOrEqual(100 + 1e-9);
      }),
      { numRuns: 300 },
    );
    fc.assert(
      fc.property(consistent, (c) => {
        const s = runSegments(c);
        expect(s.pass).toBeCloseTo((c.pass / c.total) * 100, 9);
        expect(s.fail).toBeCloseTo((c.fail / c.total) * 100, 9);
        expect(s.blocked).toBeCloseTo((c.blocked / c.total) * 100, 9);
      }),
      { numRuns: 200 },
    );
  });

  it('contoh: total 0 menghasilkan semua 0; data berlebih dipotong berurutan', () => {
    expect(runSegments({ pass: 2, fail: 1, blocked: 0, total: 0 })).toEqual({ pass: 0, fail: 0, blocked: 0 });
    expect(runSegments({ pass: 8, fail: 4, blocked: 4, total: 10 })).toEqual({ pass: 80, fail: 20, blocked: 0 });
  });
});

describe('runFooterAction (urutan prioritas RunCard lama)', () => {
  const base = { isPreview: false, status: 'not_sent', scPageUrl: null as string | null, hasSession: true };
  it.each([
    [{ ...base, isPreview: true, scPageUrl: 'https://c/x' }, 'openScPage'],
    [{ ...base, isPreview: true, scPageUrl: null }, null],
    [{ ...base, isPreview: true, status: 'sent', scPageUrl: '  ' }, null],
    [{ ...base, status: 'sent', scPageUrl: 'https://c/x' }, 'openRun'],
    [{ ...base, status: 'failed', scPageUrl: 'https://c/x' }, 'openScPage'],
    [{ ...base, scPageUrl: '   ', hasSession: false }, 'noSession'],
    [{ ...base, hasSession: false }, 'noSession'],
    [{ ...base }, 'send'],
    [{ ...base, status: 'failed' }, 'resend'],
    [{ ...base, status: 'partial' }, 'resend'],
  ])('%j -> %s', (input, expected) => {
    expect(runFooterAction(input)).toBe(expected);
  });
});

describe('keyFromUrl', () => {
  it('mengambil key dari link browse dan null bila tidak ada', () => {
    expect(keyFromUrl('https://jira.example/browse/SQABRIMO26-9632')).toBe('SQABRIMO26-9632');
    expect(keyFromUrl('https://jira.example/browse/ABC-1?focusedId=2#c')).toBe('ABC-1');
    expect(keyFromUrl('https://jira.example/issues/ABC-1')).toBeNull();
    expect(keyFromUrl('')).toBeNull();
    expect(keyFromUrl(null)).toBeNull();
    expect(keyFromUrl(undefined)).toBeNull();
  });
});

describe('kemurnian', () => {
  it('Tes_Sumber: projectSummary.ts murni (tanpa React, modul native, dan jaringan)', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'projectSummary.ts'), 'utf8');
    expect(src).not.toMatch(/from 'react'/);
    expect(src).not.toContain('react-native');
    expect(src).not.toContain('fetch(');
  });
});
