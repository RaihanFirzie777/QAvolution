import { DICT } from '../locales';

// Phase 9 task 13.2: kunci i18n pengelompokan status Workspace.
const KEYS = [
  'ws.group.done',
  'ws.group.inProgress',
  'ws.group.draft',
  'ws.group.empty',
  'ws.status.done',
  'ws.status.inProgress',
  'ws.status.draft',
];

describe('kamus grup status Workspace (Phase 9)', () => {
  it.each(['id', 'en'] as const)('kunci ada dan tidak kosong di %s', (lang) => {
    for (const key of KEYS) {
      const value = (DICT[lang] as Record<string, string>)[key];
      expect(typeof value).toBe('string');
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });

  it('jumlah kunci id sama dengan en', () => {
    expect(Object.keys(DICT.id).length).toBe(Object.keys(DICT.en).length);
  });
});
