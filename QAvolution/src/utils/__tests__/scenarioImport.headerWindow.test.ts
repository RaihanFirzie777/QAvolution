import { HEADER_SEARCH_MAX_ROWS, importCsvText } from '../scenarioImport';

const H = ['Test Scenario ID', 'Function', 'Test Scenario Desc', 'Expected Result', 'Test Steps', 'Test Data', 'Jenis Scenario'];
const R = ['TC001', 'Login', 'Valid login', 'Sukses', '1. Buka', 'user|pass', 'Positif'];

const pad = (cells: string[], n = 11): string[] => [...cells, ...Array(Math.max(0, n - cells.length)).fill('')];
const toCsv = (rows: string[][]): string => rows.map((r) => r.join(',')).join('\r\n');
const filler = (n: number): string[][] => Array.from({ length: n }, () => pad([]));

/** Meniru sheet UAT: judul gabungan, dua tabel ringkasan, baris kosong, header di baris 14. */
function uatSheet(): string[][] {
  return [
    pad(['TEST CASE SCENARIO']), // 1
    pad([]), // 2
    pad([]), // 3
    pad(['Status', 'Jumlah', '', '', '', 'Status', 'Persen']), // 4
    pad(['Passed', '3', '', '', '', 'Passed', '30%']), // 5
    pad(['Failed', '1', '', '', '', 'Failed', '10%']), // 6
    pad(['Blocked', '0', '', '', '', 'Blocked', '0%']), // 7
    pad(['Total', '4', '', '', '', 'Total', '40%']), // 8
    pad([]), // 9
    pad(['Prioritas', 'Jumlah']), // 10
    pad(['High', '2']), // 11
    pad(['Low', '2']), // 12
    pad([]), // 13
    pad(H), // 14
    pad(R), // 15
  ];
}

describe('pencarian baris header sampai 50 baris', () => {
  it('menggunakan konstanta 50', () => {
    expect(HEADER_SEARCH_MAX_ROWS).toBe(50);
  });

  it('membaca header di baris 14 setelah judul, ringkasan, baris kosong, dan sel gabungan kosong', () => {
    const out = importCsvText(toCsv(uatSheet()), new Set());
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(out.drafts).toHaveLength(1);
      expect(out.drafts[0].sourceId).toBe('TC001');
      expect(out.drafts[0].name).toBe('Valid login');
    }
  });

  it('membaca header di baris 50 dan membuang baris di atasnya', () => {
    const rows = [...filler(HEADER_SEARCH_MAX_ROWS - 1), H, R];
    const out = importCsvText(toCsv(rows), new Set());
    expect(out.ok).toBe(true);
    if (out.ok) expect(out.drafts).toHaveLength(1);
  });

  it('tidak membaca header di baris 51', () => {
    const rows = [...filler(HEADER_SEARCH_MAX_ROWS), H, R];
    const out = importCsvText(toCsv(rows), new Set());
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.reason).toBe('header');
  });

  it('hasil bacaan memilih baris dengan kecocokan terbanyak, tanpa isi data', () => {
    const rows = [
      pad(['TEST CASE SCENARIO']),
      pad(['Test Scenario ID', 'Nama', 'Lain']),
      pad(['Test Scenario ID', 'Function', 'Test Scenario Desc', 'Expected Result', 'Test Steps']),
      pad(['TC9', 'RAHASIA-DATA', 'x']),
    ];
    const out = importCsvText(toCsv(rows), new Set());
    expect(out.ok).toBe(false);
    if (!out.ok && out.reason === 'header') {
      expect(out.missing).toEqual(['Test Data']);
      expect(out.found.columns.slice(0, 5)).toEqual(rows[2].slice(0, 5));
      expect(JSON.stringify(out)).not.toContain('RAHASIA-DATA');
    } else {
      throw new Error('harus gagal pada header');
    }
  });

  it('tanpa kecocokan, hasil bacaan memakai baris pertama dengan minimal tiga sel berisi teks', () => {
    const rows = [
      pad(['TEST CASE SCENARIO']),
      pad(['Satu', 'Dua']),
      pad(['Kolom A', 'Kolom B', 'Kolom C', 'Kolom D']),
      pad(['Lain', 'Lagi', 'Lagi', 'Lagi']),
    ];
    const out = importCsvText(toCsv(rows), new Set());
    expect(out.ok).toBe(false);
    if (!out.ok && out.reason === 'header') {
      expect(out.found.columns.slice(0, 4)).toEqual(['Kolom A', 'Kolom B', 'Kolom C', 'Kolom D']);
      expect(out.found.columnCount).toBe(11);
      expect(out.found.columns).not.toContain('TEST CASE SCENARIO');
    } else {
      throw new Error('harus gagal pada header');
    }
  });

  it('kolom Function tetap wajib: sheet tanpa Function gagal dengan pesan menyebut Function', () => {
    const noFn = (r: string[]) => r.filter((_, i) => i !== 1);
    const rows = uatSheet().map((r, i) => (i === 13 || i === 14 ? pad(noFn(r.filter((c) => c !== ''))) : r));
    const out = importCsvText(toCsv(rows), new Set());
    expect(out.ok).toBe(false);
    if (!out.ok && out.reason === 'header') {
      expect(out.missing).toEqual(['Function']);
      expect(out.message).toContain('Function');
    } else {
      throw new Error('harus gagal pada header');
    }
  });
});
