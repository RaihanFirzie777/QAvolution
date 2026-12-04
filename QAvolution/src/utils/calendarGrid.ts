// src/utils/calendarGrid.ts
// Phase 9 (Requirement 7.22-7.29, D18): pure calendar helpers for the sprint date picker.
// No React, no native import, no Intl. All dates are local-time; `month` is 0-based like Date.

export interface CalendarCell {
  date: Date;
  inMonth: boolean;
  isWeekend: boolean;
}

const MONTHS_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** Local-midnight Date; safe for years 0-99 (which `new Date(y, ...)` would map to 19xx). */
function localDate(year: number, month: number, day: number): Date {
  const d = new Date(2000, 0, 1);
  d.setFullYear(year, month, day);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** 6 rows x 7 cells covering `month`. weekStartsOn: 0 = Sunday, 1 = Monday (default). */
export function buildMonthGrid(year: number, month: number, weekStartsOn = 1): CalendarCell[][] {
  const first = localDate(year, month, 1);
  const start = ((weekStartsOn % 7) + 7) % 7;
  const offset = (first.getDay() - start + 7) % 7;
  const rows: CalendarCell[][] = [];
  for (let r = 0; r < 6; r += 1) {
    const row: CalendarCell[] = [];
    for (let c = 0; c < 7; c += 1) {
      // Building from the calendar components avoids DST drift of millisecond arithmetic.
      const date = localDate(first.getFullYear(), first.getMonth(), 1 - offset + r * 7 + c);
      const dow = date.getDay();
      row.push({
        date,
        inMonth: date.getMonth() === first.getMonth() && date.getFullYear() === first.getFullYear(),
        isWeekend: dow === 0 || dow === 6,
      });
    }
    rows.push(row);
  }
  return rows;
}

/** Moves `delta` months (negative = back), carrying into the year. */
export function addMonths(year: number, month: number, delta: number): { year: number; month: number } {
  const total = year * 12 + month + delta;
  const y = Math.floor(total / 12);
  return { year: y, month: total - y * 12 };
}

/** "Januari 2025" / "January 2025". Locales starting with "id" use Indonesian, others English. */
export function monthLabel(year: number, month: number, locale: string): string {
  const names = typeof locale === 'string' && locale.toLowerCase().startsWith('id') ? MONTHS_ID : MONTHS_EN;
  const m = ((month % 12) + 12) % 12;
  return `${names[m]} ${year}`;
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  );
}

/** Pulls `d` into [min, max] by calendar day; absent bounds are ignored. Returns `d` itself when inside. */
export function clampToRange(d: Date, min?: Date | null, max?: Date | null): Date {
  if (min && dayKey(d) < dayKey(min)) return min;
  if (max && dayKey(d) > dayKey(max)) return max;
  return d;
}

function dayKey(d: Date): number {
  return d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate();
}

/** Local Date to YYYY-MM-DD; same output as dateToIso in DashboardScreen. */
export function toIsoDate(d: Date): string {
  const p = (n: number) => (n < 10 ? `0${n}` : String(n));
  return `${String(d.getFullYear()).padStart(4, '0')}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** YYYY-MM-DD to a local-midnight Date; null when unreadable or not a real date. */
export function fromIsoDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const date = localDate(y, mo, d);
  if (date.getFullYear() !== y || date.getMonth() !== mo || date.getDate() !== d) return null;
  return date;
}

export const dateToIso = toIsoDate;
export const isoToDate = fromIsoDate;
