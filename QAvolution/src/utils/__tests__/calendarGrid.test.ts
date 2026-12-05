import * as fc from 'fast-check';
import {
  addMonths,
  buildMonthGrid,
  clampToRange,
  dateToIso,
  fromIsoDate,
  isoToDate,
  isSameDay,
  monthLabel,
  toIsoDate,
} from '../calendarGrid';

const RUNS = { numRuns: 100 };
const yearArb = fc.integer({ min: 1900, max: 2100 });
const monthArb = fc.integer({ min: 0, max: 11 });
const weekArb = fc.constantFrom(0, 1);

describe('buildMonthGrid examples', () => {
  it('February 2024 (leap) starts on Thursday; Monday-first grid begins 29 Jan', () => {
    const grid = buildMonthGrid(2024, 1);
    expect(toIsoDate(grid[0][0].date)).toBe('2024-01-29');
    expect(grid[0][0].inMonth).toBe(false);
    expect(grid.flat().filter((c) => c.inMonth)).toHaveLength(29);
  });

  it('Sunday-first grid for January 2025 begins 29 Dec 2024', () => {
    expect(toIsoDate(buildMonthGrid(2025, 0, 0)[0][0].date)).toBe('2024-12-29');
  });

  it('flags Saturday and Sunday as weekend', () => {
    const cells = buildMonthGrid(2025, 0).flat();
    for (const c of cells) expect(c.isWeekend).toBe(c.date.getDay() === 0 || c.date.getDay() === 6);
    expect(cells.some((c) => c.isWeekend)).toBe(true);
  });
});

describe('buildMonthGrid properties', () => {
  it('always has 6 rows x 7 cells', () => {
    fc.assert(
      fc.property(yearArb, monthArb, weekArb, (y, m, w) => {
        const g = buildMonthGrid(y, m, w);
        expect(g).toHaveLength(6);
        g.forEach((r) => expect(r).toHaveLength(7));
      }),
      RUNS,
    );
  });

  it('is consecutive by exactly one calendar day', () => {
    fc.assert(
      fc.property(yearArb, monthArb, weekArb, (y, m, w) => {
        const cells = buildMonthGrid(y, m, w).flat();
        for (let i = 1; i < cells.length; i += 1) {
          const prev = cells[i - 1].date;
          const next = new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + 1);
          expect(isSameDay(cells[i].date, next)).toBe(true);
        }
      }),
      RUNS,
    );
  });

  it('inMonth cell count equals days in the month', () => {
    fc.assert(
      fc.property(yearArb, monthArb, weekArb, (y, m, w) => {
        const days = new Date(y, m + 1, 0).getDate();
        const inMonth = buildMonthGrid(y, m, w).flat().filter((c) => c.inMonth);
        expect(inMonth).toHaveLength(days);
        inMonth.forEach((c) => {
          expect(c.date.getMonth()).toBe(m);
          expect(c.date.getFullYear()).toBe(y);
        });
      }),
      RUNS,
    );
  });

  it('first row contains the 1st and starts on the chosen weekday', () => {
    fc.assert(
      fc.property(yearArb, monthArb, weekArb, (y, m, w) => {
        const g = buildMonthGrid(y, m, w);
        expect(g[0].some((c) => c.inMonth && c.date.getDate() === 1)).toBe(true);
        expect(g[0][0].date.getDay()).toBe(w);
      }),
      RUNS,
    );
  });
});

describe('addMonths', () => {
  it('crosses year boundaries forward and backward', () => {
    expect(addMonths(2024, 11, 1)).toEqual({ year: 2025, month: 0 });
    expect(addMonths(2025, 0, -1)).toEqual({ year: 2024, month: 11 });
    expect(addMonths(2025, 5, 0)).toEqual({ year: 2025, month: 5 });
    expect(addMonths(2025, 0, -25)).toEqual({ year: 2022, month: 11 });
  });

  it('matches month-index arithmetic and stays in 0..11', () => {
    fc.assert(
      fc.property(yearArb, monthArb, fc.integer({ min: -240, max: 240 }), (y, m, d) => {
        const r = addMonths(y, m, d);
        expect(r.month).toBeGreaterThanOrEqual(0);
        expect(r.month).toBeLessThanOrEqual(11);
        expect(r.year * 12 + r.month).toBe(y * 12 + m + d);
        expect(addMonths(r.year, r.month, -d)).toEqual({ year: y, month: m });
      }),
      RUNS,
    );
  });
});

describe('monthLabel', () => {
  it('uses fixed Indonesian and English names', () => {
    expect(monthLabel(2025, 7, 'id')).toBe('Agustus 2025');
    expect(monthLabel(2025, 7, 'id-ID')).toBe('Agustus 2025');
    expect(monthLabel(2025, 7, 'en')).toBe('August 2025');
    expect(monthLabel(2025, 0, 'fr')).toBe('January 2025');
  });
});

describe('isSameDay', () => {
  it('ignores time of day', () => {
    expect(isSameDay(new Date(2025, 0, 5, 1), new Date(2025, 0, 5, 23))).toBe(true);
    expect(isSameDay(new Date(2025, 0, 5), new Date(2025, 0, 6))).toBe(false);
    expect(isSameDay(new Date(2025, 0, 5), new Date(2024, 0, 5))).toBe(false);
  });
});

describe('clampToRange', () => {
  const min = new Date(2025, 2, 10);
  const max = new Date(2025, 2, 20);

  it('clamps below, above, and keeps inside', () => {
    expect(clampToRange(new Date(2025, 2, 1), min, max)).toBe(min);
    expect(clampToRange(new Date(2025, 2, 30), min, max)).toBe(max);
    const inside = new Date(2025, 2, 15);
    expect(clampToRange(inside, min, max)).toBe(inside);
  });

  it('ignores missing bounds', () => {
    const d = new Date(2025, 2, 1);
    expect(clampToRange(d)).toBe(d);
    expect(clampToRange(d, null, null)).toBe(d);
    expect(clampToRange(d, undefined, max)).toBe(d);
    expect(clampToRange(new Date(2025, 5, 1), min)).not.toBe(max);
  });

  it('result is always within the range', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 800 }),
        fc.integer({ min: 0, max: 800 }),
        fc.integer({ min: 0, max: 800 }),
        (a, b, c) => {
          const [lo, hi] = a <= b ? [a, b] : [b, a];
          const at = (n: number) => new Date(2024, 0, 1 + n);
          const r = clampToRange(at(c), at(lo), at(hi));
          expect(r.getTime()).toBeGreaterThanOrEqual(at(lo).getTime());
          expect(r.getTime()).toBeLessThanOrEqual(at(hi).getTime());
        },
      ),
      RUNS,
    );
  });
});

describe('ISO helpers', () => {
  it('formats and parses examples', () => {
    expect(toIsoDate(new Date(2025, 0, 5))).toBe('2025-01-05');
    expect(dateToIso).toBe(toIsoDate);
    expect(isoToDate).toBe(fromIsoDate);
    const d = fromIsoDate('2024-02-29');
    expect(d && [d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2024, 1, 29, 0]);
  });

  it('rejects unreadable text', () => {
    expect(fromIsoDate('2025-1-5')).toBeNull();
    expect(fromIsoDate('05/01/2025')).toBeNull();
    expect(fromIsoDate('2025-02-30')).toBeNull();
  });

  it('round-trips date -> iso -> date', () => {
    fc.assert(
      fc.property(yearArb, monthArb, fc.integer({ min: 1, max: 28 }), (y, m, d) => {
        const date = new Date(y, m, d);
        const back = fromIsoDate(toIsoDate(date));
        expect(back).not.toBeNull();
        expect(isSameDay(back as Date, date)).toBe(true);
      }),
      RUNS,
    );
  });
});
