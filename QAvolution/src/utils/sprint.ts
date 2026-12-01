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
