// Phase 9, Requirement 7: rentang sprint kustom (task 7.2).
import fc from 'fast-check';
import {
  countWorkingDays,
  formatSprintInput,
  isInSprintWindow,
  parseSprintDate,
  validateSprintRange,
  windowFromRange,
} from '../sprint';

const RUNS = { numRuns: 100 };
const DAY_MS_APPROX = 86_400_000;

function pad(n: number, w = 2): string {
  return String(n).padStart(w, '0');
}

// Tanggal valid antara 01/01/2000 dan akhir 2100 (tengah malam lokal).
const validDate = fc
  .integer({ min: 0, max: 365 * 100 })
  .map((offset) => new Date(2000, 0, 1 + offset));

// Pasangan (hari, bulan, tahun) yang tidak ada di kalender.
const nonexistent = fc.oneof(
  fc.record({
    d: fc.constant(31),
    m: fc.constantFrom(4, 6, 9, 11),
    y: fc.integer({ min: 2000, max: 2100 }),
  }),
  fc.record({
    d: fc.integer({ min: 30, max: 31 }),
    m: fc.constant(2),
    y: fc.integer({ min: 2000, max: 2100 }),
  }),
  fc.record({
    d: fc.constant(29),
    m: fc.constant(2),
    y: fc.integer({ min: 2000, max: 2100 }).filter((y) => !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0))),
  }),
);

describe('parseSprintDate (contoh)', () => {
  it('menerima DD/MM/YYYY valid sebagai tengah malam lokal', () => {
    const d = parseSprintDate('05/03/2026');
    expect(d).not.toBeNull();
    expect(d!.getFullYear()).toBe(2026);
    expect(d!.getMonth()).toBe(2);
    expect(d!.getDate()).toBe(5);
    expect(d!.getHours()).toBe(0);
    expect(d!.getMinutes()).toBe(0);
    expect(d!.getMilliseconds()).toBe(0);
  });

  it('menerima 29/02 pada tahun kabisat', () => {
    expect(parseSprintDate('29/02/2028')).not.toBeNull();
  });

  it.each([
    '31/02/2026',
    '29/02/2026',
    '31/04/2026',
    '00/01/2026',
    '01/13/2026',
    '1/1/2026',
    '2026-01-01',
    '01-01-2026',
    '01/01/26',
    ' 01/01/2026',
    '01/01/2026 ',
    '',
    'abc',
    '01/01/1999',
    '01/01/2101',
  ])('menolak %p', (text) => {
    expect(parseSprintDate(text)).toBeNull();
  });

  it('menerima batas tahun 2000 dan 2100', () => {
    expect(parseSprintDate('01/01/2000')).not.toBeNull();
    expect(parseSprintDate('31/12/2100')).not.toBeNull();
  });
});

describe('formatSprintInput (contoh)', () => {
  it('memakai nol di depan', () => {
    expect(formatSprintInput(new Date(2026, 0, 5))).toBe('05/01/2026');
  });
});

describe('validateSprintRange (contoh)', () => {
  it('menerima rentang valid', () => {
    const r = validateSprintRange({ start: '01/03/2026', end: '14/03/2026' });
    expect(r.ok).toBe(true);
  });

  it('kolom kosong menghasilkan required', () => {
    const r = validateSprintRange({ start: '', end: '' });
    expect(r).toEqual({ ok: false, errors: { start: 'required', end: 'required' } });
  });

  it('format salah menghasilkan invalid', () => {
    const r = validateSprintRange({ start: '31/02/2026', end: 'x' });
    expect(r).toEqual({ ok: false, errors: { start: 'invalid', end: 'invalid' } });
  });

  it('akhir sebelum mulai menghasilkan end_before_start', () => {
    const r = validateSprintRange({ start: '10/03/2026', end: '09/03/2026' });
    expect(r).toEqual({ ok: false, errors: { order: 'end_before_start' } });
  });

  it('mulai sama dengan akhir valid', () => {
    expect(validateSprintRange({ start: '10/03/2026', end: '10/03/2026' }).ok).toBe(true);
  });
});

describe('windowFromRange dan countWorkingDays (contoh)', () => {
  it('window mencakup awal hari mulai sampai akhir hari akhir', () => {
    const w = windowFromRange(new Date(2026, 2, 2), new Date(2026, 2, 6));
    expect(w.startDate.getTime()).toBe(new Date(2026, 2, 2, 0, 0, 0, 0).getTime());
    expect(w.endDate.getTime()).toBe(new Date(2026, 2, 6, 23, 59, 59, 999).getTime());
    expect(w.workingDays).toHaveLength(5);
  });

  it('Senin sampai Minggu = 5 hari kerja; Sabtu sampai Minggu = 0', () => {
    expect(countWorkingDays(new Date(2026, 2, 2), new Date(2026, 2, 8))).toBe(5);
    expect(countWorkingDays(new Date(2026, 2, 7), new Date(2026, 2, 8))).toBe(0);
  });

  it('satu hari kerja menghitung 1', () => {
    expect(countWorkingDays(new Date(2026, 2, 4), new Date(2026, 2, 4))).toBe(1);
  });
});

describe('properti tanggal sprint', () => {
  it('P: format lalu parse mengembalikan tanggal semula', () => {
    // **Validates: Requirements 7**
    fc.assert(
      fc.property(validDate, (d) => {
        const parsed = parseSprintDate(formatSprintInput(d));
        expect(parsed).not.toBeNull();
        expect(parsed!.getTime()).toBe(d.getTime());
      }),
      RUNS,
    );
  });

  it('P: tanggal yang tidak ada di kalender ditolak', () => {
    // **Validates: Requirements 7**
    fc.assert(
      fc.property(nonexistent, ({ d, m, y }) => {
        expect(parseSprintDate(`${pad(d)}/${pad(m)}/${pad(y, 4)}`)).toBeNull();
      }),
      RUNS,
    );
  });

  it('P: rentang valid menghasilkan window berurutan dan isInSprintWindow benar', () => {
    // **Validates: Requirements 7**
    fc.assert(
      fc.property(
        validDate,
        fc.integer({ min: 0, max: 60 }),
        (start, span) => {
          const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + span);
          const r = validateSprintRange({
            start: formatSprintInput(start),
            end: formatSprintInput(end),
          });
          expect(r.ok).toBe(true);
          if (!r.ok) return;
          const w = windowFromRange(r.start, r.end);
          expect(w.startDate.getTime()).toBeLessThanOrEqual(w.endDate.getTime());
          // Di dalam: tengah hari tiap hari, awal, dan akhir window.
          expect(isInSprintWindow(w.startDate, w)).toBe(true);
          expect(isInSprintWindow(w.endDate, w)).toBe(true);
          for (let i = 0; i <= span; i++) {
            const noon = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12);
            expect(isInSprintWindow(noon, w)).toBe(true);
          }
          // Di luar: 1 ms sebelum awal dan 1 ms setelah akhir.
          expect(isInSprintWindow(new Date(w.startDate.getTime() - 1), w)).toBe(false);
          expect(isInSprintWindow(new Date(w.endDate.getTime() + 1), w)).toBe(false);
        },
      ),
      RUNS,
    );
  });

  it('P: countWorkingDays tidak menghitung Sabtu/Minggu dan sama dengan jumlah Senin-Jumat', () => {
    // **Validates: Requirements 7**
    fc.assert(
      fc.property(validDate, fc.integer({ min: 0, max: 120 }), (start, span) => {
        const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + span);
        let expected = 0;
        for (let i = 0; i <= span; i++) {
          const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i).getDay();
          if (day >= 1 && day <= 5) expected++;
        }
        expect(countWorkingDays(start, end)).toBe(expected);
        const w = windowFromRange(start, end);
        expect(w.workingDays).toHaveLength(expected);
        for (const wd of w.workingDays) {
          expect(wd.getDay()).not.toBe(0);
          expect(wd.getDay()).not.toBe(6);
        }
        expect(countWorkingDays(start, end)).toBeLessThanOrEqual(span + 1);
        expect(span * DAY_MS_APPROX).toBeGreaterThanOrEqual(0);
      }),
      RUNS,
    );
  });

  it('P: mulai sama dengan akhir selalu valid', () => {
    // **Validates: Requirements 7**
    fc.assert(
      fc.property(validDate, (d) => {
        const text = formatSprintInput(d);
        expect(validateSprintRange({ start: text, end: text }).ok).toBe(true);
      }),
      RUNS,
    );
  });

  it('P: akhir sebelum mulai ditolak dengan end_before_start', () => {
    // **Validates: Requirements 7**
    fc.assert(
      fc.property(validDate, fc.integer({ min: 1, max: 60 }), (end, gap) => {
        const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() + gap);
        if (start.getFullYear() > 2100) return;
        const r = validateSprintRange({
          start: formatSprintInput(start),
          end: formatSprintInput(end),
        });
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.errors.order).toBe('end_before_start');
      }),
      RUNS,
    );
  });

  it('P: kolom kosong menghasilkan required', () => {
    // **Validates: Requirements 7**
    const blank = fc
      .array(fc.constantFrom(' ', '\t'), { maxLength: 4 })
      .map((a) => a.join(''));
    fc.assert(
      fc.property(blank, blank, validDate, (b1, b2, d) => {
        const text = formatSprintInput(d);
        const both = validateSprintRange({ start: b1, end: b2 });
        expect(both.ok).toBe(false);
        if (!both.ok) {
          expect(both.errors.start).toBe('required');
          expect(both.errors.end).toBe('required');
        }
        const onlyStart = validateSprintRange({ start: b1, end: text });
        expect(onlyStart.ok).toBe(false);
        if (!onlyStart.ok) {
          expect(onlyStart.errors.start).toBe('required');
          expect(onlyStart.errors.end).toBeUndefined();
        }
        const onlyEnd = validateSprintRange({ start: text, end: b2 });
        expect(onlyEnd.ok).toBe(false);
        if (!onlyEnd.ok) {
          expect(onlyEnd.errors.end).toBe('required');
          expect(onlyEnd.errors.start).toBeUndefined();
        }
      }),
      RUNS,
    );
  });
});
