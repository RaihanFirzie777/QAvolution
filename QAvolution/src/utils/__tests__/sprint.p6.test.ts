// Feature: phase3-workspace-navigation, Property 6: For any current date and Office_Holiday_List, adding a date outside the range from Sprint_Start_Date to Sprint_End_Date to the holiday list leaves the sprint window unchanged.
// **Validates: Requirements 4.11**
import fc from 'fast-check';
import { computeSprintWindow, SprintWindow } from '../sprint';

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function key(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

function sameWindow(a: SprintWindow, b: SprintWindow): boolean {
  if (a.startDate.getTime() !== b.startDate.getTime()) return false;
  if (a.endDate.getTime() !== b.endDate.getTime()) return false;
  if (a.workingDays.length !== b.workingDays.length) return false;
  return a.workingDays.every((d, i) => d.getTime() === b.workingDays[i].getTime());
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

describe('Property 6: Holiday outside the window does not change the window', () => {
  it('adding a date before Sprint_Start_Date or after Sprint_End_Date keeps the window', () => {
    fc.assert(
      fc.property(
        nowArb,
        // Existing holidays on the days around "now" so some hit the window.
        fc.uniqueArray(fc.integer({ min: -10, max: 40 }), { maxLength: 15 }),
        // Extra date: before the start (side = before) or after the end (side = after).
        fc.constantFrom<'before' | 'after'>('before', 'after'),
        fc.integer({ min: 1, max: 60 }),
        (now, backOffsets, side, distance) => {
          const holidays = backOffsets.map((off) =>
            key(new Date(now.getFullYear(), now.getMonth(), now.getDate() - off)),
          );
          const before = computeSprintWindow(now, holidays);
          const extra =
            side === 'before'
              ? addDays(before.startDate, -distance)
              : addDays(before.endDate, distance);
          const after = computeSprintWindow(now, [...holidays, key(extra)]);
          return sameWindow(before, after);
        },
      ),
      { numRuns: 200 },
    );
  });
});
