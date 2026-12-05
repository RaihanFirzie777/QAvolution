// src/components/__tests__/tcDropdownModel.test.ts
// Phase 7 task 2.10: unit tests for formatTcLabel and detailFields (Req 4.2, 4.3, 5.2).

import type { ScenarioTestCase } from '../../types/scenario';
import { detailFields, formatTcLabel, formatTcNumber } from '../tcDropdownModel';

function makeTestCase(overrides: Partial<ScenarioTestCase> = {}): ScenarioTestCase {
  return {
    id: 'tc-1',
    projectId: 'proj-1',
    functionName: 'Login',
    name: 'Login dengan kredensial valid',
    testData: 'user: qa01 / pass: secret',
    steps: ['Buka aplikasi', 'Isi username', 'Tekan Masuk'],
    expectedResult: 'Dashboard tampil',
    order: 1,
    ...overrides,
  };
}

describe('formatTcNumber', () => {
  it('menulis nomor dua digit untuk 1 sampai 10', () => {
    expect(formatTcNumber(1)).toBe('01');
    expect(formatTcNumber(9)).toBe('09');
    expect(formatTcNumber(10)).toBe('10');
  });

  it('menolak indeks di bawah 1 atau bukan bilangan bulat', () => {
    expect(() => formatTcNumber(0)).toThrow(RangeError);
    expect(() => formatTcNumber(1.5)).toThrow(RangeError);
  });
});

describe('formatTcLabel', () => {
  it('menghasilkan "TC 01 - ..." sampai "TC 10 - ..." sesuai nomor urut', () => {
    for (let i = 1; i <= 10; i += 1) {
      const number = String(i).padStart(2, '0');
      expect(formatTcLabel(i, `Kasus ${i}`)).toBe(`TC ${number} - Kasus ${i}`);
    }
  });

  it('menghasilkan "TC NN - -" bila nama kosong, spasi saja, atau null', () => {
    expect(formatTcLabel(3, '')).toBe('TC 03 - -');
    expect(formatTcLabel(3, '   ')).toBe('TC 03 - -');
    expect(formatTcLabel(3, null)).toBe('TC 03 - -');
    expect(formatTcLabel(3, undefined)).toBe('TC 03 - -');
  });
});

describe('detailFields', () => {
  it('menghasilkan lima field berurutan dengan Data test dan Test step terpisah', () => {
    const rows = detailFields(makeTestCase());

    expect(rows.map((row) => row.label)).toEqual([
      'Function',
      'Scenario',
      'Data test',
      'Test step',
      'Expected result',
    ]);
    expect(rows[2]).toEqual({ label: 'Data test', lines: ['user: qa01 / pass: secret'] });
    expect(rows[3]).toEqual({
      label: 'Test step',
      lines: ['Buka aplikasi', 'Isi username', 'Tekan Masuk'],
    });
  });

  it('mengisi "-" untuk setiap field kosong', () => {
    const rows = detailFields(
      makeTestCase({ testData: '', expectedResult: '  ', steps: ['Langkah 1'] }),
    );

    expect(rows[2].lines).toEqual(['-']);
    expect(rows[4].lines).toEqual(['-']);
    expect(rows[0].lines).toEqual(['Login']);
  });

  it('mengisi "-" untuk Test step bila semua langkah kosong', () => {
    const rows = detailFields(makeTestCase({ steps: ['', '   '] }));

    expect(rows[3]).toEqual({ label: 'Test step', lines: ['-'] });
  });

  it('mengisi "-" untuk semua field bila test case tidak ditemukan', () => {
    const rows = detailFields(null);

    expect(rows.map((row) => row.lines)).toEqual([['-'], ['-'], ['-'], ['-'], ['-']]);
  });
});
