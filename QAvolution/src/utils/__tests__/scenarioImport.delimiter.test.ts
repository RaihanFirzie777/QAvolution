import { detectDelimiter, parseCsv } from '../csvParser';
import { importCsvText } from '../scenarioImport';

const H = ['Test Scenario ID', 'Function', 'Test Scenario Desc', 'Expected Result', 'Test Steps', 'Test Data'];
const R = ['TC001', 'Login', 'Valid login', 'Sukses', '1. Buka\n2. Isi', 'user|pass'];

function build(sep: string, rows: string[][]): string {
  const q = (v: string) => (/["\n\r]/.test(v) || v.includes(sep) ? `"${v.replace(/"/g, '""')}"` : v);
  return rows.map((r) => r.map(q).join(sep)).join('\r\n');
}

describe('detectDelimiter dan parseCsv dengan pemisah', () => {
  it('koma tetap default saat seri atau tanpa pemisah', () => {
    expect(detectDelimiter('')).toBe(',');
    expect(detectDelimiter('satu\ndua')).toBe(',');
    expect(detectDelimiter('a,b;c')).toBe(',');
  });

  it('mengenali titik koma dan tab, mengabaikan pemisah di dalam kutipan', () => {
    expect(detectDelimiter(build(';', [H, R]))).toBe(';');
    expect(detectDelimiter(build('\t', [H, R]))).toBe('\t');
    expect(detectDelimiter('"a,b,c,d";"e,f"\r\n"x,y,z";w')).toBe(';');
  });

  it('parseCsv dengan pemisah titik koma memuat koma di dalam sel', () => {
    const r = parseCsv('a;b,c;d', ';');
    expect(r).toEqual({ ok: true, rows: [['a', 'b,c', 'd']] });
  });
});

describe('importCsvText dengan pemisah dan posisi header', () => {
  it('menerima CSV berpemisah titik koma', () => {
    const out = importCsvText(build(';', [H, R]), new Set());
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(out.drafts[0].name).toBe('Valid login');
      expect(out.drafts[0].steps).toEqual(['Buka', 'Isi']);
    }
  });

  it('menerima CSV berpemisah tab', () => {
    const out = importCsvText(build('\t', [H, R]), new Set());
    expect(out.ok).toBe(true);
  });

  it('menemukan header di baris ke-3 setelah judul dan baris kosong', () => {
    const csv = `Laporan Test Case\r\n\r\n${build(',', [H, R])}`;
    const out = importCsvText(csv, new Set());
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(out.drafts).toHaveLength(1);
      expect(out.drafts[0].sourceId).toBe('TC001');
    }
  });

  it('menerima kutipan yang memuat pemisah di dalam sel', () => {
    const row = ['TC002', 'Login', 'Desc; dengan titik koma', 'Hasil, ok', '1. A', 'x;y'];
    const out = importCsvText(build(';', [H, row]), new Set());
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(out.drafts[0].name).toBe('Desc; dengan titik koma');
      expect(out.drafts[0].expectedResult).toBe('Hasil, ok');
      expect(out.drafts[0].testData).toBe('x;y');
    }
  });

  it('menerima header dengan BOM pada berkas berpemisah titik koma', () => {
    const out = importCsvText(`\uFEFF${build(';', [H, R])}`, new Set());
    expect(out.ok).toBe(true);
  });

  it('header yang memang salah melaporkan hasil bacaan tanpa isi data', () => {
    const csv = build(';', [['No', 'Nama', 'Test Scenario ID', 'X'.repeat(60)], ['1', 'RAHASIA-DATA', 'TC1', 'y']]);
    const out = importCsvText(csv, new Set());
    expect(out.ok).toBe(false);
    if (!out.ok && out.reason === 'header') {
      expect(out.message).toContain('Header file tidak sesuai template Scenario');
      expect(out.missing).not.toContain('Test Scenario ID');
      expect(out.found.delimiter).toBe(';');
      expect(out.found.columnCount).toBe(4);
      expect(out.found.columns.slice(0, 3)).toEqual(['No', 'Nama', 'Test Scenario ID']);
      expect(out.found.columns[3]).toHaveLength(40);
      expect(JSON.stringify(out)).not.toContain('RAHASIA-DATA');
    } else {
      throw new Error('harus gagal pada header');
    }
  });

  it('membatasi hasil bacaan sampai 8 kolom', () => {
    const header = Array.from({ length: 12 }, (_, i) => `K${i}`);
    const out = importCsvText(build(',', [header, header]), new Set());
    if (!out.ok && out.reason === 'header') {
      expect(out.found.columnCount).toBe(12);
      expect(out.found.columns).toHaveLength(8);
    } else {
      throw new Error('harus gagal pada header');
    }
  });
});
