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
  // Phase 12 Enhancement (task 54.4). **Validates: Requirements 51.7, 51.8, 52.1, 52.2, 52.3, 52.8, 53.3, 53.4**
  it('kunci baru Phase 12 Enhancement ada di id dan en dengan placeholder sama; defect.page.empty sudah dihapus', () => {
    const fresh = [
      'defect.filter.project',
      'defect.filter.project.all',
      'defect.filter.taskKey',
      'defect.filter.taskKey.ph',
      'defect.filter.taskKey.invalid',
      'defect.filter.taskKey.hint',
      'defect.filter.summary.project',
      'defect.filter.summary.task',
      'defect.page.noTask',
      'defect.page.noScope',
      'defect.chart.scopeTotal',
      // Phase 12 Enhancement 2 (task 68.4, Requirement 68.18): kunci Defect_Rate menggantikan defect.chart.reporter.
      'defect.rate.title',
      'defect.rate.caption',
      'defect.rate.unlinked',
      'defect.rate.noScenario',
      'defect.rate.failed',
    ];
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const key of fresh) {
      expect([key, typeof DICT.id[key]]).toEqual([key, 'string']);
      expect([key, typeof DICT.en[key]]).toEqual([key, 'string']);
      expect([key, DICT.id[key].trim() !== '' && DICT.en[key].trim() !== '']).toEqual([key, true]);
      expect([key, vars(DICT.en[key])]).toEqual([key, vars(DICT.id[key])]);
    }
    const prefixed = (lang: 'id' | 'en', prefix: string) =>
      Object.keys(DICT[lang]).filter((k) => k.startsWith(prefix)).sort();
    for (const prefix of ['defect.filter.project', 'defect.filter.taskKey', 'defect.filter.summary.', 'defect.page.', 'defect.chart.', 'defect.rate.']) {
      expect(prefixed('id', prefix)).toEqual(prefixed('en', prefix));
    }
    expect(DICT.id['defect.page.empty']).toBeUndefined();
    expect(DICT.en['defect.page.empty']).toBeUndefined();
    // Requirement 68.17: kunci grafik "Dibuat oleh" dihapus.
    expect(DICT.id['defect.chart.reporter']).toBeUndefined();
    expect(DICT.en['defect.chart.reporter']).toBeUndefined();
  });

  it('teks wajib dari requirement tersedia', () => {
    expect(DICT.id['defect.chart.empty']).toBe('Belum ada defect');
    expect(DICT.id['defect.table.empty']).toBe('Belum ada tiket defect');
  });
});
