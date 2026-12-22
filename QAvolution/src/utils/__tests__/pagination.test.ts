import fc from 'fast-check';
import {
  DEFAULT_PAGE_SIZE,
  PAGE_SIZES,
  pageCount,
  pageRange,
  visiblePages,
  MAX_VISIBLE_BUTTONS,
  hasNextPage,
  hasPrevPage,
  parsePageSize,
  shouldShowPager,
} from '../pagination';

// Phase 10 Part 3, task 1.3. **Validates: Requirements 8.4, 8.5, 8.6**

describe('pagination', () => {
  it('PAGE_SIZES', () => {
    expect([...PAGE_SIZES]).toEqual([10, 20, 50, 100]);
  });
  it('pageCount contoh', () => {
    expect(pageCount(0, 10)).toBe(0);
    expect(pageCount(1, 10)).toBe(1);
    expect(pageCount(10, 10)).toBe(1);
    expect(pageCount(11, 10)).toBe(2);
  });
  it('pageRange contoh', () => {
    expect(pageRange(1, 10, 0)).toEqual({ from: 0, to: 0 });
    expect(pageRange(1, 10, 25)).toEqual({ from: 1, to: 10 });
    expect(pageRange(3, 10, 25)).toEqual({ from: 21, to: 25 });
  });
  it('visiblePages contoh', () => {
    expect(visiblePages(1, 3)).toEqual([1, 2, 3]);
    expect(visiblePages(1, 9)).toEqual([1, 2, 3, '…', 9]);
    expect(visiblePages(5, 9)).toEqual([1, '…', 5, '…', 9]);
    expect(visiblePages(9, 9)).toEqual([1, '…', 7, 8, 9]);
    expect(visiblePages(1, 0)).toEqual([]);
  });
  it('batas tombol, bar tampil walau satu halaman, dan ukuran halaman (task 47.1)', () => {
    expect(hasPrevPage(1)).toBe(false);
    expect(hasPrevPage(2)).toBe(true);
    expect(hasNextPage(3, 3)).toBe(false);
    expect(hasNextPage(2, 3)).toBe(true);
    expect(hasNextPage(1, 1)).toBe(false);
    expect(shouldShowPager(0)).toBe(false);
    expect(shouldShowPager(1)).toBe(true);
    expect(pageCount(33, 100)).toBe(1);
    expect(pageRange(1, 100, 33)).toEqual({ from: 1, to: 33 });
    expect(DEFAULT_PAGE_SIZE).toBe(10);
    expect(parsePageSize('50')).toBe(50);
    expect(parsePageSize('7')).toBe(10);
    expect(parsePageSize('abc')).toBe(10);
  });
  it('properti: Sebelumnya mati hanya di halaman 1, Berikutnya mati hanya di halaman terakhir', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 300 }), fc.integer({ min: 1, max: 300 }), (count, raw) => {
        const page = Math.min(raw, count);
        expect(hasPrevPage(page)).toBe(page !== 1);
        expect(hasNextPage(page, count)).toBe(page !== count);
      }),
    );
  });
  it('properti: rentang tidak melewati total dan sesuai ukuran halaman', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 5000 }),
        fc.constantFrom(...PAGE_SIZES),
        fc.integer({ min: -3, max: 600 }),
        (total, size, page) => {
          const { from, to } = pageRange(page, size, total);
          expect(to).toBeLessThanOrEqual(total);
          expect(from).toBeLessThanOrEqual(to);
          expect(to - from + 1 <= size || total === 0).toBe(true);
          if (total > 0) expect(from).toBeGreaterThanOrEqual(1);
        },
      ),
    );
  });
  it('properti: halaman 1..count tanpa celah menutupi semua baris', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 2000 }), fc.constantFrom(...PAGE_SIZES), (total, size) => {
        const count = pageCount(total, size);
        let expectedFrom = 1;
        for (let p = 1; p <= count; p += 1) {
          const r = pageRange(p, size, total);
          expect(r.from).toBe(expectedFrom);
          expectedFrom = r.to + 1;
        }
        expect(expectedFrom - 1).toBe(total);
      }),
    );
  });
  it('properti: halaman aktif, pertama, dan terakhir selalu terlihat, paling banyak 5 entri', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 300 }), fc.integer({ min: 1, max: 300 }), (count, rawPage) => {
        const page = Math.min(rawPage, count);
        const v = visiblePages(page, count);
        expect(v.length).toBeLessThanOrEqual(MAX_VISIBLE_BUTTONS);
        expect(v).toContain(page);
        expect(v).toContain(1);
        expect(v).toContain(count);
        const nums = v.filter((x): x is number => typeof x === 'number');
        expect([...nums].sort((a, b) => a - b)).toEqual(nums);
      }),
    );
  });
});
