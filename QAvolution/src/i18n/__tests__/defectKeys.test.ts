import defect from '../locales/defect';
import { DICT, MODULES } from '../locales';

// Phase 10 Part 3, task 3.2. **Validates: Requirement 10.4**

describe('kamus Defect Tracker', () => {
  it('terdaftar sebagai modul locale', () => {
    expect(MODULES.defect).toBe(defect);
    expect(DICT.id['defect.chart.empty']).toBe('Belum ada defect');
  });
  it('kunci id dan en identik, semua berprefiks "defect."', () => {
    const id = Object.keys(defect.id).sort();
    expect(id).toEqual(Object.keys(defect.en).sort());
    expect(id.every((k) => k.startsWith('defect.'))).toBe(true);
  });
  it('tidak ada teks kosong dan placeholder sama di id dan en', () => {
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    const id = defect.id as Record<string, string>;
    const en = defect.en as Record<string, string>;
    for (const key of Object.keys(id)) {
      expect(id[key].trim()).not.toBe('');
      expect(en[key].trim()).not.toBe('');
      expect([key, vars(en[key])]).toEqual([key, vars(id[key])]);
    }
  });
  it('teks wajib dari requirement tersedia', () => {
    expect(DICT.id['defect.chart.empty']).toBe('Belum ada defect');
    expect(DICT.id['defect.table.empty']).toBe('Belum ada tiket defect');
  });
});
