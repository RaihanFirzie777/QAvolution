import fc from 'fast-check';
import { countByPriority, countPerDay, UNKNOWN_LABEL } from '../defectCharts';
import type { IssueRow } from '../defectIssueRow';

// Phase 10 Part 3, task 1.3. **Validates: Requirements 7.1, 7.3**

function row(over: Partial<IssueRow> = {}): IssueRow {
  return {
    key: 'A-1',
    summary: '',
    created: '2026-10-20T10:00:00.000+0700',
    updated: '',
    assignee: '',
    reporter: '',
    priority: 'High',
    status: 'Open',
    resolutionDate: null,
    ...over,
  };
}

const rowArb = fc.record({
  status: fc.constantFrom('Open', 'In Progress', 'Done', ''),
  priority: fc.constantFrom('Highest', 'High', 'Low', ''),
  created: fc.constantFrom('2026-10-20T01:00:00.000+0700', '2026-10-15T01:00:00.000+0700', '2020-01-01T00:00:00.000+0000', ''),
});

describe('countByPriority', () => {
  it('contoh: terbanyak dahulu, kosong menjadi label "-"', () => {
    const issues = [row({ priority: 'Low' }), row({ priority: 'High' }), row({ priority: 'High' }), row({ priority: '' })];
    expect(countByPriority(issues)).toEqual([
      { label: 'High', count: 2 },
      { label: '-', count: 1 },
      { label: 'Low', count: 1 },
    ]);
    expect(UNKNOWN_LABEL).toBe('-');
    expect(countByPriority([row({ priority: 'Low' })])).toEqual([{ label: 'Low', count: 1 }]);
  });
  it('properti: jumlah seluruh bagian sama dengan jumlah masukan', () => {
    fc.assert(
      fc.property(fc.array(rowArb, { maxLength: 60 }), (items) => {
        const issues = items.map((i) => row(i));
        const sum = (xs: { count: number }[]) => xs.reduce((a, b) => a + b.count, 0);
        expect(sum(countByPriority(issues))).toBe(issues.length);
      }),
    );
  });
});

describe('countPerDay', () => {
  it('menghasilkan tepat `days` hari berakhir di today, terlama dahulu', () => {
    const out = countPerDay([], 14, '2026-10-20');
    expect(out).toHaveLength(14);
    expect(out[0].date).toBe('2026-10-07');
    expect(out[13].date).toBe('2026-10-20');
  });
  it('0 tiket menghasilkan 14 hari berurutan yang semuanya bernilai 0', () => {
    const out = countPerDay([], 14, '2026-10-20');
    const expected = Array.from({ length: 14 }, (_, i) => ({ date: `2026-10-${String(7 + i).padStart(2, '0')}`, count: 0 }));
    expect(out).toEqual(expected);
  });
  it('menghitung per tanggal dan mengabaikan yang di luar jendela', () => {
    const issues = [row(), row(), row({ created: '2026-10-15T01:00:00.000+0700' }), row({ created: '2020-01-01T00:00:00.000+0000' }), row({ created: '' })];
    const out = countPerDay(issues, 14, '2026-10-20');
    expect(out.find((d) => d.date === '2026-10-20')?.count).toBe(2);
    expect(out.find((d) => d.date === '2026-10-15')?.count).toBe(1);
    expect(out.reduce((a, b) => a + b.count, 0)).toBe(3);
  });
  it('properti: jumlah tidak melebihi masukan dan hari tidak ganda', () => {
    fc.assert(
      fc.property(fc.array(rowArb, { maxLength: 60 }), fc.integer({ min: 1, max: 40 }), (items, days) => {
        const issues = items.map((i) => row(i));
        const out = countPerDay(issues, days, '2026-10-20');
        expect(out).toHaveLength(days);
        expect(new Set(out.map((d) => d.date)).size).toBe(days);
        expect(out.reduce((a, b) => a + b.count, 0)).toBeLessThanOrEqual(issues.length);
      }),
    );
  });
  it('days tidak valid atau today salah menghasilkan daftar kosong', () => {
    expect(countPerDay([], 0, '2026-10-20')).toEqual([]);
    expect(countPerDay([], 5, 'x')).toEqual([]);
  });
});
