// Kalkulator sprint (murni). Semua perhitungan memakai waktu lokal perangkat.
// Sprint = SPRINT_WORKING_DAYS hari kerja (Senin-Jumat, di luar libur kantor)
// yang berakhir pada Sprint_End_Date.
import { OFFICE_HOLIDAYS, SPRINT_WORKING_DAYS } from '../constants/config';

export type SprintWindow = {
  startDate: Date; // 00:00:00.000 local of Sprint_Start_Date
  endDate: Date; // 23:59:59.999 local of Sprint_End_Date
  workingDays: Date[]; // exactly SPRINT_WORKING_DAYS, ascending, local midnights
};

const HOLIDAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

// Kunci tanggal lokal dalam format YYYY-MM-DD.
function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

// Tengah malam lokal dari tanggal yang sama.
function localMidnight(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

// Tengah malam lokal satu hari kalender sebelumnya (aman terhadap DST).
function previousDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
}

// Menyimpan hanya entri berformat YYYY-MM-DD yang merupakan tanggal kalender valid (Req 4.12).
export function parseHolidays(raw: string[]): Set<string> {
  const result = new Set<string>();
  if (!Array.isArray(raw)) return result;
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const match = HOLIDAY_PATTERN.exec(entry);
    if (!match) continue;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(year, month - 1, day);
    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      continue;
    }
    result.add(entry);
  }
  return result;
}

function isWorkingDayWith(date: Date, holidaySet: Set<string>): boolean {
  const weekday = date.getDay(); // 0 = Minggu, 6 = Sabtu
  if (weekday === 0 || weekday === 6) return false;
  return !holidaySet.has(localDateKey(date));
}

export function isWorkingDay(date: Date, holidays: string[] = OFFICE_HOLIDAYS): boolean {
  return isWorkingDayWith(date, parseHolidays(holidays));
}

function latestWorkingDayOnOrBefore(date: Date, holidaySet: Set<string>): Date {
  let day = localMidnight(date);
  // Berhenti pasti: daftar libur terbatas dan setiap minggu punya hari Senin-Jumat.
  while (!isWorkingDayWith(day, holidaySet)) {
    day = previousDay(day);
  }
  return day;
}

// Hari ini bila hari kerja, selain itu hari kerja terakhir sebelum hari ini (Req 4.6, 4.7).
// Mengembalikan tengah malam lokal dari Sprint_End_Date.
export function sprintEndDate(now: Date, holidays: string[] = OFFICE_HOLIDAYS): Date {
  return latestWorkingDayOnOrBefore(now, parseHolidays(holidays));
}

// Jendela sprint: SPRINT_WORKING_DAYS hari kerja berurutan yang berakhir di Sprint_End_Date (Req 4.8, 4.9).
export function computeSprintWindow(
  now: Date,
  holidays: string[] = OFFICE_HOLIDAYS,
): SprintWindow {
  const holidaySet = parseHolidays(holidays);
  const end = latestWorkingDayOnOrBefore(now, holidaySet);

  const daysDescending: Date[] = [end];
  let cursor = end;
  while (daysDescending.length < SPRINT_WORKING_DAYS) {
    cursor = previousDay(cursor);
    if (isWorkingDayWith(cursor, holidaySet)) {
      daysDescending.push(cursor);
    }
  }
  const workingDays = daysDescending.reverse();

  const first = workingDays[0];
  const startDate = new Date(first.getFullYear(), first.getMonth(), first.getDate(), 0, 0, 0, 0);
  const endDate = new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59, 999);

  return { startDate, endDate, workingDays };
}

// Benar bila timestamp berada di antara awal dan akhir jendela (inklusif).
export function isInSprintWindow(ts: string | number | Date, w: SprintWindow): boolean {
  const time = ts instanceof Date ? ts.getTime() : new Date(ts).getTime();
  if (Number.isNaN(time)) return false;
  return time >= w.startDate.getTime() && time <= w.endDate.getTime();
}

// Format tanggal Indonesia untuk Sprint_Summary, mis. "5 Januari 2025" (Req 4.2).
export function formatSprintDate(date: Date): string {
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

// ---------------------------------------------------------------------------
// Rentang sprint kustom (Phase 9, Requirement 7)
// ---------------------------------------------------------------------------

export interface SprintRangeInput {
  start: string; // teks DD/MM/YYYY
  end: string; // teks DD/MM/YYYY
}

export type SprintRangeError = {
  start?: 'required' | 'invalid';
  end?: 'required' | 'invalid';
  order?: 'end_before_start';
};

const SPRINT_DATE_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const SPRINT_MIN_YEAR = 2000;
const SPRINT_MAX_YEAR = 2100;

// DD/MM/YYYY ketat. Mengembalikan tengah malam lokal, atau null bila tidak valid.
export function parseSprintDate(text: string): Date | null {
  if (typeof text !== 'string') return null;
  const match = SPRINT_DATE_PATTERN.exec(text);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (year < SPRINT_MIN_YEAR || year > SPRINT_MAX_YEAR) return null;
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

// Date -> DD/MM/YYYY (waktu lokal).
export function formatSprintInput(d: Date): string {
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${String(d.getFullYear()).padStart(4, '0')}`;
}

export function validateSprintRange(
  input: SprintRangeInput,
):
  | { ok: true; start: Date; end: Date }
  | { ok: false; errors: SprintRangeError } {
  const errors: SprintRangeError = {};
  const startText = typeof input?.start === 'string' ? input.start.trim() : '';
  const endText = typeof input?.end === 'string' ? input.end.trim() : '';

  let start: Date | null = null;
  let end: Date | null = null;

  if (startText === '') errors.start = 'required';
  else {
    start = parseSprintDate(startText);
    if (!start) errors.start = 'invalid';
  }
  if (endText === '') errors.end = 'required';
  else {
    end = parseSprintDate(endText);
    if (!end) errors.end = 'invalid';
  }

  if (start && end && end.getTime() < start.getTime()) {
    errors.order = 'end_before_start';
  }

  if (errors.start || errors.end || errors.order || !start || !end) {
    return { ok: false, errors };
  }
  return { ok: true, start, end };
}

// Hari kerja Senin-Jumat inklusif, tanpa OFFICE_HOLIDAYS. Mengembalikan tengah malam lokal.
function weekdaysBetween(start: Date, end: Date): Date[] {
  const result: Date[] = [];
  let cursor = localMidnight(start);
  const last = localMidnight(end).getTime();
  while (cursor.getTime() <= last) {
    const weekday = cursor.getDay();
    if (weekday !== 0 && weekday !== 6) result.push(cursor);
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1);
  }
  return result;
}

export function countWorkingDays(start: Date, end: Date): number {
  return weekdaysBetween(start, end).length;
}

// Window kustom: awal hari start sampai akhir hari end (waktu lokal).
export function windowFromRange(start: Date, end: Date): SprintWindow {
  return {
    startDate: new Date(start.getFullYear(), start.getMonth(), start.getDate(), 0, 0, 0, 0),
    endDate: new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59, 999),
    workingDays: weekdaysBetween(start, end),
  };
}
