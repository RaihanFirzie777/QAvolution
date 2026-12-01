import { DICT, MODULES } from '../locales';
import { KNOWN_MESSAGES, translateMessage } from '../messages';
import { SCENARIO_MESSAGES } from '../../store/scenario';
import { FOLDER_URL_MESSAGES } from '../../utils/confluenceFolderUrl';

describe('i18n dictionaries', () => {
  it.each(Object.entries(MODULES))('%s: id and en have the same keys', (_name, mod) => {
    expect(Object.keys(mod.en).sort()).toEqual(Object.keys(mod.id).sort());
  });

  it('no key is defined in two modules', () => {
    const seen = new Map<string, string>();
    const dupes: string[] = [];
    for (const [name, mod] of Object.entries(MODULES)) {
      for (const key of Object.keys(mod.id)) {
        if (seen.has(key)) dupes.push(`${key} (${seen.get(key)} & ${name})`);
        seen.set(key, name);
      }
    }
    expect(dupes).toEqual([]);
  });

  it('no translation is empty', () => {
    for (const lang of ['id', 'en'] as const) {
      const empty = Object.entries(DICT[lang]).filter(([, v]) => v.trim() === '').map(([k]) => k);
      expect(empty).toEqual([]);
    }
  });

  it('placeholders match between id and en', () => {
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const key of Object.keys(DICT.id)) {
      expect([key, vars(DICT.en[key] ?? '')]).toEqual([key, vars(DICT.id[key])]);
    }
  });
});

describe('translateMessage (service messages to English)', () => {
  it('translates every store/scenario and folder-url message', () => {
    const sources = [...Object.values(SCENARIO_MESSAGES), ...Object.values(FOLDER_URL_MESSAGES)];
    for (const m of sources) {
      expect([m, KNOWN_MESSAGES.includes(m)]).toEqual([m, true]);
    }
  });

  it('handles dynamic messages', () => {
    expect(translateMessage('Terhubung sebagai Budi')).toBe('Connected as Budi');
    expect(translateMessage('Tautan toko untuk Qita by BRI belum tersedia.')).toBe('Store link for Qita by BRI is not available yet.');
    expect(translateMessage('Test case 2: Function wajib diisi')).toBe('Test case 2: Function is required');
    expect(translateMessage('Fail untuk TC-BRIMO-003 Transfer')).toBe('Fail for TC-BRIMO-003 Transfer');
  });

  it('returns unknown text unchanged', () => {
    expect(translateMessage('REQ-BRIMO-001 Login dengan biometrik')).toBe('REQ-BRIMO-001 Login dengan biometrik');
  });
});
