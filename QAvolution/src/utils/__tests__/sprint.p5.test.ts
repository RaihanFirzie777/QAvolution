import fc from 'fast-check';
import { computeSprintWindow, isWorkingDay } from '../sprint';

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

// Arbitrary "now": a local date/time between 2020 and 2035.
const nowArb = fc
  .record({
    dayOffset: fc.integer({ min: 0, max: 365 * 15 }),
    hour: fc.integer({ min: 0, max: 23 }),
    minute: fc.integer({ min: 0, max: 59 }),
  })
  .map(({ dayOffset, hour, minute }) => new Date(2020, 0, 1 + dayOffset, hour, minute));

// Holiday offsets relative to "now", concentrated around the sprint window.
const holidayOffsetsArb = fc.array(fc.integer({ min: -40, max: 5 }), { maxLength: 8 });

describe('sprint calculator', () => {
  // Feature: phase3-workspace-navigation, Property 5: Holiday inside the window before the end shifts the start back by one working day
  // **Validates: Requirements 4.10**
  it('adding a holiday inside the window before the end moves the start back one working day and keeps the end', () => {
    fc.assert(
      fc.property(nowArb, holidayOffsetsArb, fc.nat(), (now, offsets, pick) => {
        const holidays = offsets.map((o) => dateKey(addDays(now, o)));
        const before = computeSprintWindow(now, holidays);

        // Candidate days: working days inside the window, strictly before the end date.
        const candidates = before.workingDays.slice(0, -1);
        const chosen = candidates[pick % candidates.length];
        const newHolidays = [...holidays, dateKey(chosen)];

        const after = computeSprintWindow(now, newHolidays);

        // End date unchanged.
        expect(after.endDate.getTime()).toBe(before.endDate.getTime());

        // Start date is the latest working day (under the new list) before the previous start.
        let expected = addDays(before.startDate, -1);
        while (!isWorkingDay(expected, newHolidays)) {
          expected = addDays(expected, -1);
        }
        expect(dateKey(after.startDate)).toBe(dateKey(expected));
        expect(after.startDate.getTime()).toBe(expected.getTime());
      }),
      { numRuns: 200 },
    );
  });
});
