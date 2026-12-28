// Phase 12 Enhancement Filter (task 59.3): hitungan filter Workspace dan tampilan Tombol_Filter.
import fc from 'fast-check';
import type { WorkspaceFilter, WorkspaceStatusFilter } from '../../store/workspaceSummary';
import { filterButtonView, workspaceFilterCount } from '../filterCount';

const STATUSES: WorkspaceStatusFilter[] = ['all', 'done', 'inProgress', 'draft'];

const dateArb = fc
  .tuple(fc.integer({ min: 2000, max: 2099 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 }))
  .map(([y, m, d]) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);

const workspaceFilterArb: fc.Arbitrary<WorkspaceFilter> = fc.record({
  query: fc.string({ maxLength: 20 }),
  status: fc.constantFrom(...STATUSES),
  dateFrom: fc.option(dateArb, { nil: null }),
  dateTo: fc.option(dateArb, { nil: null }),
});

describe('workspaceFilterCount examples', () => {
  const empty: WorkspaceFilter = { query: '', status: 'all', dateFrom: null, dateTo: null };

  it('0 tanpa filter, pencarian tidak dihitung', () => {
    expect(workspaceFilterCount(empty)).toBe(0);
    const searched: WorkspaceFilter = { ...empty, query: 'brimo' };
    expect(workspaceFilterCount(searched)).toBe(0);
  });

  it('status saja 1', () => {
    expect(workspaceFilterCount({ ...empty, status: 'done' })).toBe(1);
  });

  it('tanggal satu sisi 1, dua sisi tetap 1', () => {
    expect(workspaceFilterCount({ ...empty, dateFrom: '2024-01-01' })).toBe(1);
    expect(workspaceFilterCount({ ...empty, dateTo: '2024-02-01' })).toBe(1);
    expect(workspaceFilterCount({ ...empty, dateFrom: '2024-01-01', dateTo: '2024-02-01' })).toBe(1);
  });

  it('status dan tanggal 2', () => {
    expect(workspaceFilterCount({ ...empty, status: 'draft', dateFrom: '2024-01-01', dateTo: '2024-02-01' })).toBe(2);
  });
});

describe('filterButtonView examples', () => {
  it('0 menyembunyikan Lencana', () => {
    expect(filterButtonView(0)).toEqual({ showBadge: false, badgeText: '', a11yKey: 'filter.button' });
  });

  it('3 menampilkan Lencana "3"', () => {
    expect(filterButtonView(3)).toEqual({ showBadge: true, badgeText: '3', a11yKey: 'filter.button.a11y' });
  });

  it('-1, 1.5, dan NaN menyembunyikan Lencana', () => {
    for (const n of [-1, 1.5, Number.NaN]) {
      expect(filterButtonView(n)).toEqual({ showBadge: false, badgeText: '', a11yKey: 'filter.button' });
    }
  });
});

// Feature: phase12-enhancement-filter, Property 1: Tampilan Tombol_Filter mengikuti hitungan
// **Validates: Requirements 59.5, 59.6, 59.7, 59.8, 59.13**
describe('Feature: phase12-enhancement-filter, Property 1: Tampilan Tombol_Filter mengikuti hitungan', () => {
  it('Lencana tampil tepat untuk bilangan bulat positif, dengan teks dan kunci a11y yang sesuai', () => {
    const countArb = fc.oneof(
      fc.integer({ min: -1000, max: 1000 }),
      fc.double({ min: -1000, max: 1000, noNaN: true }),
      fc.constantFrom(0, -0, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY),
    );
    fc.assert(
      fc.property(countArb, (count) => {
        const v = filterButtonView(count);
        const expected = Number.isInteger(count) && count > 0;
        expect(v.showBadge).toBe(expected);
        if (expected) {
          expect(v.badgeText).toBe(String(count));
          expect(v.a11yKey).toBe('filter.button.a11y');
        } else {
          expect(v.badgeText).toBe('');
          expect(v.a11yKey).toBe('filter.button');
        }
      }),
      { numRuns: 100 },
    );
  });
});

// Feature: phase12-enhancement-filter, Property 2: Hitungan filter Workspace
// **Validates: Requirements 60.1, 60.2, 60.3, 60.6**
describe('Feature: phase12-enhancement-filter, Property 2: Hitungan filter Workspace', () => {
  it('status bukan all = 1, tanggal terisi = 1, nilai 0..2, tidak bergantung pada pencarian', () => {
    fc.assert(
      fc.property(workspaceFilterArb, fc.string({ maxLength: 20 }), (f, otherQuery) => {
        const n = workspaceFilterCount(f);
        const expected = (f.status !== 'all' ? 1 : 0) + (f.dateFrom !== null || f.dateTo !== null ? 1 : 0);
        expect(n).toBe(expected);
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThanOrEqual(2);
        const requeried: WorkspaceFilter = { ...f, query: otherQuery };
        expect(workspaceFilterCount(requeried)).toBe(n);
      }),
      { numRuns: 100 },
    );
  });
});
