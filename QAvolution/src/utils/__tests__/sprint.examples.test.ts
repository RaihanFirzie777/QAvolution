// Unit tests for Sprint_End_Date (Requirements 4.6, 4.7).
// Dates are built in device local time, matching the sprint calculator.
import { sprintEndDate } from '../sprint';

// Local midnight of the given calendar date (month is 1-based).
const d = (y: number, m: number, day: number, h = 0, min = 0) => new Date(y, m - 1, day, h, min);

const key = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

// Week of 2025-01-06 (Monday) .. 2025-01-12 (Sunday).
describe('sprintEndDate', () => {
  it('maps a working day to itself (Req 4.6)', () => {
    const end = sprintEndDate(d(2025, 1, 8, 14, 30), []); // Wednesday afternoon
    expect(key(end)).toBe('2025-01-08');
    expect(end.getHours()).toBe(0);
    expect(end.getMinutes()).toBe(0);
  });

  it('maps a Saturday to the preceding Friday (Req 4.7)', () => {
    expect(key(sprintEndDate(d(2025, 1, 11, 10), []))).toBe('2025-01-10');
  });

  it('maps a Sunday to the preceding Friday (Req 4.7)', () => {
    expect(key(sprintEndDate(d(2025, 1, 12, 23, 59), []))).toBe('2025-01-10');
  });

  it('maps a listed holiday to the latest earlier working day (Req 4.7)', () => {
    // Wednesday is a holiday, so Tuesday is the end date.
    expect(key(sprintEndDate(d(2025, 1, 8, 9), ['2025-01-08']))).toBe('2025-01-07');
  });

  it('steps back over a Monday holiday and the weekend to Friday (Req 4.7)', () => {
    // Monday 2025-01-13 is a holiday; Sat/Sun before it are not working days.
    expect(key(sprintEndDate(d(2025, 1, 13, 8), ['2025-01-13']))).toBe('2025-01-10');
  });
});
