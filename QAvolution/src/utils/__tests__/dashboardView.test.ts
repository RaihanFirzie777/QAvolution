import * as fs from 'fs';
import * as path from 'path';
import fc from 'fast-check';
import { formatHistoryTime, formatPercent1, historyDescriptionParts, sprintExecution } from '../dashboardView';
import { runSegments } from '../projectSummary';
import { translateMessage } from '../../i18n/messages';

// Phase 13 Dashboard Redesign task 101.2: tes unit Helper_Tampilan (Requirement 103).
// Tes properti (101.3 sampai 101.5) ditambahkan sebagai describe terpisah di bawah.

const SOURCE = fs
  .readFileSync(path.join(__dirname, '..', 'dashboardView.ts'), 'utf8')
  .replace(/\r\n/g, '\n');

describe('dashboardView: modul murni', () => {
  it('tidak mengimpor react maupun react-native', () => {
    expect(SOURCE).not.toMatch(/from\s+['"]react(?:-native)?['"]/);
    expect(SOURCE).not.toMatch(/require\(\s*['"]react(?:-native)?['"]\s*\)/);
    expect(SOURCE).not.toMatch(/from\s+['"]react-native\//);
  });
});

describe('sprintExecution (unit)', () => {
  it('3 Pass, 1 Fail, 0 Blocked dari 58 → executed 4', () => {
    const counts = { pass: 3, fail: 1, blocked: 0, total: 58 };
    const r = sprintExecution(counts);
    expect(r.executed).toBe(4);
    expect(r.total).toBe(58);
    expect(r.percent).toBeCloseTo((4 / 58) * 100, 10);
    expect(r.segments).toEqual(runSegments(counts));
  });

  it('total 0 atau tidak valid → semua 0', () => {
    const zero = { executed: 0, total: 0, percent: 0, segments: { pass: 0, fail: 0, blocked: 0 } };
    expect(sprintExecution({ pass: 3, fail: 1, blocked: 0, total: 0 })).toEqual(zero);
    expect(sprintExecution({ pass: 3, fail: 1, blocked: 0, total: Number.NaN })).toEqual(zero);
    expect(sprintExecution({ pass: 3, fail: 1, blocked: 0, total: -5 })).toEqual(zero);
  });

  it('data tidak konsisten dijepit ke total dan 100%', () => {
    const counts = { pass: 50, fail: 20, blocked: 10, total: 58 };
    const r = sprintExecution(counts);
    expect(r.executed).toBe(58);
    expect(r.total).toBe(58);
    expect(r.percent).toBe(100);
    expect(r.segments).toEqual(runSegments(counts));
  });
});

describe('formatPercent1 (unit)', () => {
  it('4/58×100 → 6,9% (id) dan 6.9% (en)', () => {
    const v = (4 / 58) * 100;
    expect(formatPercent1(v, 'id')).toBe('6,9%');
    expect(formatPercent1(v, 'en')).toBe('6.9%');
  });

  it('0 dan 100', () => {
    expect(formatPercent1(0, 'id')).toBe('0,0%');
    expect(formatPercent1(0, 'en')).toBe('0.0%');
    expect(formatPercent1(100, 'id')).toBe('100,0%');
    expect(formatPercent1(100, 'en')).toBe('100.0%');
  });

  it('NaN diformat sebagai 0', () => {
    expect(formatPercent1(Number.NaN, 'id')).toBe('0,0%');
  });
});

describe('formatHistoryTime (unit)', () => {
  const now = new Date(2025, 5, 1, 12, 0);

  it('tahun sama → tanpa tahun', () => {
    const iso = new Date(2025, 11, 30, 6, 53).toISOString();
    expect(formatHistoryTime(iso, 'id', now)).toBe('30 Des • 06.53');
    expect(formatHistoryTime(iso, 'en', now)).toBe('30 Dec • 06:53');
  });

  it('tahun berbeda → tahun ditampilkan', () => {
    const iso = new Date(2024, 11, 30, 6, 53).toISOString();
    expect(formatHistoryTime(iso, 'id', now)).toBe('30 Des 2024 • 06.53');
    expect(formatHistoryTime(iso, 'en', now)).toBe('30 Dec 2024 • 06:53');
  });

  it('ISO yang tidak bisa dibaca → teks masukan apa adanya', () => {
    expect(formatHistoryTime('bukan tanggal', 'id', now)).toBe('bukan tanggal');
    expect(formatHistoryTime('', 'en', now)).toBe('');
  });
});

describe('historyDescriptionParts (unit)', () => {
  it('deskripsi Update status dari store/scenario.ts → judul bold + sisa plain', () => {
    const text = 'Scenario "Transfer BI-FAST": 1 Pass, 1 Fail, 1 Blocked dari 3 test case';
    expect(historyDescriptionParts(text)).toEqual([
      { kind: 'bold', text: 'Transfer BI-FAST' },
      { kind: 'plain', text: ': 1 Pass, 1 Fail, 1 Blocked dari 3 test case' },
    ]);
  });

  it('3 tiket · BRIMO-1 (id)', () => {
    expect(historyDescriptionParts('3 tiket · BRIMO-1')).toEqual([
      { kind: 'plain', text: '3 tiket' },
      { kind: 'plain', text: ' • ' },
      { kind: 'mono', text: 'BRIMO-1' },
    ]);
  });

  it("translateMessage('2 tiket · BRIMO25-41530') → 2 tickets • BRIMO25-41530 (en)", () => {
    const parts = historyDescriptionParts(translateMessage('2 tiket · BRIMO25-41530'));
    expect(parts).toEqual([
      { kind: 'plain', text: '2 tickets' },
      { kind: 'plain', text: ' • ' },
      { kind: 'mono', text: 'BRIMO25-41530' },
    ]);
    expect(parts.map((p) => p.text).join('')).toBe('2 tickets • BRIMO25-41530');
  });

  it('1 ticket · X', () => {
    expect(historyDescriptionParts('1 ticket · X')).toEqual([
      { kind: 'plain', text: '1 ticket' },
      { kind: 'plain', text: ' • ' },
      { kind: 'mono', text: 'X' },
    ]);
  });

  it.each(['BRIMO-12 · Tombol tidak berfungsi', '3 tiket', 'Scenario "": x', ''])(
    'teks lain %p → satu bagian plain persis',
    (text) => {
      expect(historyDescriptionParts(text)).toEqual([{ kind: 'plain', text }]);
    },
  );
});

// Feature: phase13-dashboard-redesign, Property 1: sprintExecution konsisten
// **Validates: Requirements 103.2, 103.3**
describe('Property 1: sprintExecution konsisten', () => {
  const EPS = 1e-9;
  const ZERO = { executed: 0, total: 0, percent: 0, segments: { pass: 0, fail: 0, blocked: 0 } };

  /** Bilangan bulat 0..500, negatif, pecahan, NaN, dan ±Infinity. */
  const anyCount = fc.oneof(
    { weight: 6, arbitrary: fc.integer({ min: 0, max: 500 }) },
    { weight: 1, arbitrary: fc.integer({ min: -500, max: -1 }) },
    { weight: 1, arbitrary: fc.double({ min: -500, max: 500, noNaN: true }) },
    { weight: 1, arbitrary: fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY) },
  );

  it('invarian berlaku untuk masukan apa pun', () => {
    fc.assert(
      fc.property(anyCount, anyCount, anyCount, anyCount, (pass, fail, blocked, total) => {
        const counts = { pass, fail, blocked, total };
        const r = sprintExecution(counts);
        const totalValid = Number.isFinite(total) && total > 0;
        if (!totalValid) {
          expect(r).toEqual(ZERO);
          return;
        }
        expect(r.total).toBe(total);
        expect(r.executed).toBeGreaterThanOrEqual(0);
        expect(r.executed).toBeLessThanOrEqual(r.total);
        expect(r.percent).toBeGreaterThanOrEqual(0);
        expect(r.percent).toBeLessThanOrEqual(100);
        expect(r.segments).toEqual(runSegments(counts));
        const sum = r.segments.pass + r.segments.fail + r.segments.blocked;
        expect(sum).toBeLessThanOrEqual(100 + EPS);
      }),
      { numRuns: 300 },
    );
  });

  it('data konsisten: executed = pass + fail + blocked, percent = executed / total × 100', () => {
    const consistent = fc
      .tuple(
        fc.integer({ min: 0, max: 500 }),
        fc.integer({ min: 0, max: 500 }),
        fc.integer({ min: 0, max: 500 }),
        fc.integer({ min: 0, max: 500 }),
      )
      .filter(([p, f, b, extra]) => p + f + b + extra > 0)
      .map(([pass, fail, blocked, extra]) => ({ pass, fail, blocked, total: pass + fail + blocked + extra }));

    fc.assert(
      fc.property(consistent, (counts) => {
        const r = sprintExecution(counts);
        const executed = counts.pass + counts.fail + counts.blocked;
        expect(r.executed).toBe(executed);
        expect(r.total).toBe(counts.total);
        expect(r.percent).toBe((executed / counts.total) * 100);
        expect(r.segments).toEqual(runSegments(counts));
        const sum = r.segments.pass + r.segments.fail + r.segments.blocked;
        expect(Math.abs(sum - r.percent)).toBeLessThanOrEqual(EPS);
      }),
      { numRuns: 300 },
    );
  });
});

// Feature: phase13-dashboard-redesign, Property 2: historyDescriptionParts mempertahankan isi teks
// **Validates: Requirements 103.10, 103.11, 103.12**
describe('Property 2: historyDescriptionParts mempertahankan isi teks', () => {
  const joined = (parts: { text: string }[]) => parts.map((p) => p.text).join('');

  /** Potongan teks acak bercampur tanda kutip, `": `, `: `, `·`, dan baris baru. */
  const piece = fc.oneof(
    { weight: 4, arbitrary: fc.string({ maxLength: 8 }) },
    { weight: 2, arbitrary: fc.constantFrom('"', '": ', ': ', ' · ', '\n', 'Scenario "', 'é', '😀') },
  );
  const titleArb = fc
    .array(piece, { minLength: 1, maxLength: 6 })
    .map((xs) => xs.join(''))
    .filter((s) => s.length > 0);
  /** Sisa tanpa tanda kutip (Pola_Status mensyaratkan `[^"]*` sesudah `": ` terakhir). */
  const restArb = fc
    .array(piece, { maxLength: 6 })
    .map((xs) => xs.join('').replace(/"/g, ''));

  it('Pola_Status: bold judul + plain `: <sisa>`', () => {
    fc.assert(
      fc.property(titleArb, restArb, (title, rest) => {
        const parts = historyDescriptionParts(`Scenario "${title}": ${rest}`);
        expect(parts).toEqual([
          { kind: 'bold', text: title },
          { kind: 'plain', text: `: ${rest}` },
        ]);
        expect(joined(parts)).toBe(`${title}: ${rest}`);
      }),
      { numRuns: 300 },
    );
  });

  it('Pola_Tiket: plain `<n> <kata>` + plain ` • ` + mono KEY', () => {
    const keyArb = fc
      .array(piece, { minLength: 1, maxLength: 6 })
      .map((xs) => xs.join(''))
      .filter((s) => s.length > 0);
    fc.assert(
      fc.property(
        fc.nat(),
        fc.constantFrom('tiket', 'ticket', 'tickets'),
        keyArb,
        (n, word, key) => {
          const input = `${n} ${word} · ${key}`;
          const parts = historyDescriptionParts(input);
          expect(parts).toEqual([
            { kind: 'plain', text: `${n} ${word}` },
            { kind: 'plain', text: ' • ' },
            { kind: 'mono', text: key },
          ]);
          expect(joined(parts)).toBe(input.replace(' · ', ' • '));
        },
      ),
      { numRuns: 300 },
    );
  });

  it('teks lain: satu bagian plain persis masukan', () => {
    const otherArb = fc
      .array(piece, { maxLength: 6 })
      .map((xs) => xs.join(''))
      .filter((s) => !s.startsWith('Scenario "') && !/^\d/.test(s));
    fc.assert(
      fc.property(otherArb, (text) => {
        const parts = historyDescriptionParts(text);
        expect(parts).toEqual([{ kind: 'plain', text }]);
        expect(joined(parts)).toBe(text);
      }),
      { numRuns: 300 },
    );
  });
});

// Feature: phase13-dashboard-redesign, Property 3: formatHistoryTime menampilkan tahun hanya bila berbeda
// **Validates: Requirements 103.7, 103.8**
describe('Property 3: formatHistoryTime menampilkan tahun hanya bila berbeda', () => {
  const MONTH_TABLE = {
    id: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
    en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  } as const;
  const PATTERN = /^(\d{1,2}) (\S+)(?: (\d{4}))? • (\d{2})([.:])(\d{2})$/;
  const pad = (n: number) => String(n).padStart(2, '0');

  /** Komponen tanggal lokal; hari 1..28 supaya valid untuk semua bulan. */
  const partsArb = fc.record({
    y: fc.integer({ min: 1971, max: 2099 }),
    m: fc.integer({ min: 0, max: 11 }),
    day: fc.integer({ min: 1, max: 28 }),
    h: fc.integer({ min: 0, max: 23 }),
    mi: fc.integer({ min: 0, max: 59 }),
  });
  const toLocalDate = (p: { y: number; m: number; day: number; h: number; mi: number }) =>
    new Date(p.y, p.m, p.day, p.h, p.mi);

  it('format cocok pola dan grup tahun ada jika dan hanya jika tahun berbeda', () => {
    fc.assert(
      fc.property(
        partsArb,
        partsArb,
        fc.boolean(),
        fc.constantFrom<'id' | 'en'>('id', 'en'),
        (dParts, nowParts, sameYear, locale) => {
          const d = toLocalDate(dParts);
          const now = sameYear
            ? new Date(d.getFullYear(), nowParts.m, nowParts.day, nowParts.h, nowParts.mi)
            : toLocalDate(nowParts);
          const iso = d.toISOString();
          const out = formatHistoryTime(iso, locale, now);
          const match = PATTERN.exec(out);
          expect(match).not.toBeNull();
          const [, day, month, year, hh, sep, mm] = match as RegExpExecArray;
          expect(Number(day)).toBe(d.getDate());
          expect(month).toBe(MONTH_TABLE[locale][d.getMonth()]);
          expect(hh).toBe(pad(d.getHours()));
          expect(mm).toBe(pad(d.getMinutes()));
          expect(sep).toBe(locale === 'id' ? '.' : ':');
          if (d.getFullYear() !== now.getFullYear()) {
            expect(year).toBe(String(d.getFullYear()));
          } else {
            expect(year).toBeUndefined();
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});
