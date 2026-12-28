// Phase 12 task 50.2: paging tabel Workspace (Requirement 46 dan 47, Property 8).
import fc from 'fast-check';
import {
  WORKSPACE_PAGE_SIZES,
  DEFAULT_WORKSPACE_PAGE_SIZE,
  clampPage,
  pageSlice,
} from '../workspacePaging';
import { DEFAULT_PAGE_SIZE, PAGE_SIZES, pageCount } from '../pagination';

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('workspacePaging: contoh', () => {
  it('offers sizes 5, 10, 20, 50, 100 in that order with default 5', () => {
    expect([...WORKSPACE_PAGE_SIZES]).toEqual([5, 10, 20, 50, 100]);
    expect(DEFAULT_WORKSPACE_PAGE_SIZE).toBe(5);
  });

  it('keeps the Defect ticket sizes [10, 20, 50, 100] with default 10', () => {
    expect([...PAGE_SIZES]).toEqual([10, 20, 50, 100]);
    expect(DEFAULT_PAGE_SIZE).toBe(10);
  });

  it('slices pages and shows the last page when the page is past the end', () => {
    const rows = range(12);
    expect(pageSlice(rows, 1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageSlice(rows, 3, 5)).toEqual([11, 12]);
    expect(pageSlice(rows, 99, 5)).toEqual([11, 12]);
    expect(pageSlice(rows, 0, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageSlice([], 1, 5)).toEqual([]);
  });

  it('returns a new array and does not mutate the rows', () => {
    const rows = range(7);
    const out = pageSlice(rows, 1, 10);
    expect(out).toEqual(rows);
    expect(out).not.toBe(rows);
    expect(rows).toEqual(range(7));
  });
});

describe('workspacePaging: properti', () => {
  const rowsArb = fc.array(fc.integer(), { maxLength: 250 });
  const sizeArb = fc.constantFrom(...WORKSPACE_PAGE_SIZES);
  const pageArb = fc.oneof(
    fc.integer({ min: -5, max: 60 }),
    fc.double({ min: -10, max: 60, noNaN: true }),
    fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0),
  );

  // Feature: phase12-enhancement, Property 8: Irisan halaman
  // **Validates: Requirements 47.2, 47.9**
  it('Property 8: pageSlice equals the clamped slice, has at most size rows, and pages concatenate to rows', () => {
    fc.assert(
      fc.property(rowsArb, sizeArb, pageArb, (rows, size, p) => {
        const before = [...rows];
        const c = clampPage(p, rows.length, size);
        const slice = pageSlice(rows, p, size);
        expect(slice).toEqual(rows.slice((c - 1) * size, c * size));
        expect(slice.length).toBeLessThanOrEqual(size);

        const count = pageCount(rows.length, size);
        const joined: number[] = [];
        for (let page = 1; page <= count; page++) {
          const part = pageSlice(rows, page, size);
          expect(part.length).toBeLessThanOrEqual(size);
          joined.push(...part);
        }
        expect(joined).toEqual(rows);
        expect(rows).toEqual(before);
      }),
      { numRuns: 100 },
    );
  });
});
