import fc from 'fast-check';
import * as fs from 'fs';
import * as path from 'path';
import type { RunResult, ScenarioTestCase } from '../../types/scenario';
import { filterTestCaseIds, matchesTcQuery, tcStatusCounts, TC_STATUS_FILTERS, type TcFilterItem } from '../tcFilter';

// Phase 13 Part 2 task 79.3: pencarian dan filter TC (Requirement 87).

const tc = (i: number, extra: Partial<ScenarioTestCase> = {}): ScenarioTestCase => ({
  id: `T${i}`,
  projectId: 'P',
  functionName: 'Login',
  name: 'Validasi nomor whitelist',
  testData: 'Qita',
  steps: ['Buka aplikasi'],
  expectedResult: 'Berhasil',
  order: i,
  ...extra,
});

const resultArb = fc.constantFrom<RunResult | null>(null, 'Pass', 'Fail', 'Blocked');

describe('filterTestCaseIds dan tcStatusCounts', () => {
  // Feature: phase13-finalized-project-2, Property 2: Filter status konsisten dengan jumlah chip
  // **Validates: Requirements 87.2, 87.4**
  it('Property 2: subset berurutan, panjang = jumlah chip, all = jumlah keempat status', () => {
    fc.assert(
      fc.property(fc.array(resultArb, { maxLength: 30 }), fc.constantFrom(...TC_STATUS_FILTERS), (results, filter) => {
        const items: TcFilterItem[] = results.map((result, i) => ({ id: `T${i + 1}`, no: i + 1, tc: tc(i + 1), result }));
        const ids = filterTestCaseIds(items, filter, '');
        const counts = tcStatusCounts(results);
        expect(ids.length).toBe(counts[filter]);
        expect(counts.all).toBe(counts.notYet + counts.pass + counts.fail + counts.blocked);
        const order = ids.map((id) => items.findIndex((it) => it.id === id));
        expect([...order].sort((a, b) => a - b)).toEqual(order);
        expect(new Set(ids).size).toBe(ids.length);
      }),
      { numRuns: 200 },
    );
  });

  it('pencarian dan filter berlaku bersamaan', () => {
    const items: TcFilterItem[] = [
      { id: 'A', no: 1, tc: tc(1, { name: 'Transfer saldo' }), result: 'Pass' },
      { id: 'B', no: 2, tc: tc(2, { name: 'Transfer gagal' }), result: 'Fail' },
      { id: 'C', no: 3, tc: tc(3, { name: 'Cek PIN' }), result: 'Fail' },
    ];
    expect(filterTestCaseIds(items, 'fail', 'transfer')).toEqual(['B']);
    expect(filterTestCaseIds(items, 'all', 'TRANSFER')).toEqual(['A', 'B']);
    expect(filterTestCaseIds(items, 'notYet', '')).toEqual([]);
  });
});

describe('matchesTcQuery', () => {
  // Feature: phase13-finalized-project-2, Property 3: Pencarian nomor TC
  // **Validates: Requirements 87.3**
  it('Property 3: "TC 0n", "TCn", "tc n", "n", "0n" cocok tepat dengan TC n', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 200 }),
        fc.integer({ min: 1, max: 200 }),
        fc.constantFrom('TC 0', 'TC', 'tc ', '', '0', 'Tc-'),
        (n, m, prefix) => {
          const q = `${prefix}${n}`;
          expect(matchesTcQuery(tc(m), m, q)).toBe(m === n);
        },
      ),
      { numRuns: 300 },
    );
  });

  it('contoh: kosong cocok semua; isi dicari tanpa beda huruf; angka polos juga mencari isi', () => {
    expect(matchesTcQuery(tc(1), 1, '   ')).toBe(true);
    expect(matchesTcQuery(tc(4), 4, 'TC 04')).toBe(true);
    expect(matchesTcQuery(tc(4), 4, 'qita')).toBe(true);
    expect(matchesTcQuery(tc(4), 4, 'WHITELIST')).toBe(true);
    expect(matchesTcQuery(tc(4), 4, 'buka aplikasi')).toBe(true);
    expect(matchesTcQuery(tc(4), 4, 'berhasil')).toBe(true);
    expect(matchesTcQuery(tc(4), 4, 'tc 04 - validasi')).toBe(true);
    expect(matchesTcQuery(tc(4), 4, 'transfer')).toBe(false);
    expect(matchesTcQuery(tc(9, { testData: '0812345' }), 9, '0812345')).toBe(true);
    expect(matchesTcQuery(tc(9, { testData: '0812345' }), 9, 'TC 0812345')).toBe(false);
  });
});

describe('kemurnian', () => {
  it('Tes_Sumber: tcFilter.ts murni', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'tcFilter.ts'), 'utf8');
    expect(src).not.toMatch(/from 'react'/);
    expect(src).not.toContain('react-native');
    expect(src).not.toContain('fetch(');
  });
});
