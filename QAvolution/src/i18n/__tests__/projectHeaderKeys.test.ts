import { DICT } from '../locales';

// Phase 9 task 21.4: kunci i18n mode untuk judul detail project (Requirement 16.8).
const KEYS = ['ws.mode.manual', 'ws.mode.ai', 'ws.mode.generate'];

describe('kamus judul detail project (Phase 9)', () => {
  it.each(['id', 'en'] as const)('kunci mode ada dan tidak kosong di %s', (lang) => {
    for (const key of KEYS) {
      const value = (DICT[lang] as Record<string, string>)[key];
      expect(typeof value).toBe('string');
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });

  it('label mode Manual memakai kata Mode dan Manual sesuai bahasa', () => {
    expect(DICT.id['ws.mode.manual']).toBe('Mode Manual');
    expect(DICT.en['ws.mode.manual']).toBe('Manual Mode');
  });

  it('label Generate File ada di id dan en', () => {
    expect(DICT.id['ws.mode.generate']).toBe('Generate File');
    expect(DICT.en['ws.mode.generate']).toBe('Generate File');
  });

  it('jumlah kunci id sama dengan en', () => {
    expect(Object.keys(DICT.id).length).toBe(Object.keys(DICT.en).length);
  });
});
