// Feature: phase3-workspace-navigation, Property 3: For any current date and Office_Holiday_List, every date in the sprint window falls on Monday–Friday and is absent from the holiday list.
// **Validates: Requirements 4.9**
import fc from 'fast-check';
import { computeSprintWindow } from '../sprint';

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function key(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// Base date: any local day between 2020-01-01 and ~2030, with a random time of day.
const BASE = new Date(2020, 0, 1);
const nowArb = fc
  .record({
    dayOffset: fc.integer({ min: 0, max: 3650 }),
    hour: fc.integer({ min: 0, max: 23 }),
    minute: fc.integer({ min: 0, max: 59 }),
  })
  .map(
    ({ dayOffset, hour, minute }) =>
      new Date(BASE.getFullYear(), BASE.getMonth(), BASE.getDate() + dayOffset, hour, minute),
  );

describe('Property 3: Sprint window working days are valid', () => {
  it('every working day is Monday-Friday and not a listed holiday', () => {
    fc.assert(
      fc.property(
        nowArb,
        // Holidays placed on the days leading up to "now" so they hit the window.
        fc.uniqueArray(fc.integer({ min: 0, max: 40 }), { maxLength: 15 }),
        (now, backOffsets) => {
          const holidays = backOffsets.map((off) =>
            key(new Date(now.getFullYear(), now.getMonth(), now.getDate() - off)),
          );
          const holidaySet = new Set(holidays);
          const w = computeSprintWindow(now, holidays);
          for (const day of w.workingDays) {
            const weekday = day.getDay();
            if (weekday === 0 || weekday === 6) return false;
            if (holidaySet.has(key(day))) return false;
          }
          return true;
        },
      ),
      { numRuns: 200 },
    );
  });
});
