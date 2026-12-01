import fc from 'fast-check';
import { computeSprintWindow, SprintWindow } from '../sprint';

// Feature: phase3-workspace-navigation, Property 7: Malformed holiday entries are ignored
// For any Office_Holiday_List containing entries that do not match `YYYY-MM-DD` or are not
// valid calendar dates, the Sprint_Calculator produces the same window as it would from the
// list with only the valid entries.
// **Validates: Requirements 4.12**

const STRICT = /^\d{4}-\d{2}-\d{2}$/;

function pad(n: number, width = 2): string {
  return String(n).padStart(width, '0');
}

function localKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function daysInMonth(year: number, month1: number): number {
  return new Date(year, month1, 0).getDate();
}

// "now" in local time, 2020-2030, any time of day.
const nowArb = fc
  .record({
    year: fc.integer({ min: 2020, max: 2030 }),
    month: fc.integer({ min: 0, max: 11 }),
    day: fc.integer({ min: 1, max: 28 }),
    minutes: fc.integer({ min: 0, max: 24 * 60 - 1 }),
  })
  .map(({ year, month, day, minutes }) =>
    new Date(year, month, day, Math.floor(minutes / 60), minutes % 60),
  );

// Valid holidays close to "now" so they actually influence the window.
const validHolidaysArb = (now: Date) =>
  fc
    .uniqueArray(fc.integer({ min: 0, max: 40 }), { maxLength: 8 })
    .map((offsets) =>
      offsets.map((o) => localKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - o))),
    );

// Matches YYYY-MM-DD but is no valid calendar date.
const invalidCalendarArb = fc.oneof(
  // Day past the end of the month (e.g. 2025-02-30, 2025-04-31).
  fc
    .record({ year: fc.integer({ min: 2000, max: 2099 }), month: fc.integer({ min: 1, max: 12 }) })
    .chain(({ year, month }) => {
      const dim = daysInMonth(year, month);
      return fc
        .integer({ min: dim + 1, max: 99 })
        .map((day) => `${year}-${pad(month)}-${pad(day)}`);
    }),
  // Month 00 or 13-99.
  fc
    .record({
      year: fc.integer({ min: 2000, max: 2099 }),
      month: fc.oneof(fc.constant(0), fc.integer({ min: 13, max: 99 })),
      day: fc.integer({ min: 1, max: 28 }),
    })
    .map(({ year, month, day }) => `${year}-${pad(month)}-${pad(day)}`),
  // Day 00.
  fc
    .record({ year: fc.integer({ min: 2000, max: 2099 }), month: fc.integer({ min: 1, max: 12 }) })
    .map(({ year, month }) => `${year}-${pad(month)}-00`),
);

// Does not match the YYYY-MM-DD format; variants are built from real nearby dates.
const badFormatArb = (now: Date) =>
  fc.oneof(
    fc.string().filter((s) => !STRICT.test(s)),
    fc.integer({ min: 0, max: 40 }).chain((o) => {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - o);
      const y = d.getFullYear();
      const m = d.getMonth() + 1;
      const day = d.getDate();
      const key = localKey(d);
      return fc.constantFrom(
        `${y}-${m}-${day}-`,
        `${y}-${m}-${pad(day, 3)}`,
        `${pad(day)}-${pad(m)}-${y}`,
        `${y}/${pad(m)}/${pad(day)}`,
        `${key}T00:00:00`,
        ` ${key}`,
        `${key} `,
        `${key}\n`,
        `${y}${pad(m)}${pad(day)}`,
        '',
      );
    }),
  );

const scenarioArb = nowArb.chain((now) =>
  fc
    .tuple(
      validHolidaysArb(now),
      fc.array(fc.oneof(invalidCalendarArb, badFormatArb(now)), { minLength: 1, maxLength: 8 }),
    )
    .chain(([valid, malformed]) => {
      const combined = [...valid, ...malformed];
      return fc
        .shuffledSubarray(combined, { minLength: combined.length, maxLength: combined.length })
        .map((mixed) => ({ now, valid, malformed, mixed }));
    }),
);

function snapshot(w: SprintWindow) {
  return {
    start: w.startDate.getTime(),
    end: w.endDate.getTime(),
    days: w.workingDays.map((d) => d.getTime()),
  };
}

describe('Property 7: Malformed holiday entries are ignored', () => {
  it('produces the same window as the list with only the valid entries', () => {
    fc.assert(
      fc.property(scenarioArb, ({ now, valid, mixed }) => {
        const withMalformed = snapshot(computeSprintWindow(now, mixed));
        const validOnly = snapshot(computeSprintWindow(now, valid));
        expect(withMalformed).toEqual(validOnly);
      }),
      { numRuns: 200 },
    );
  });
});
