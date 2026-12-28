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

  // Phase 10 task 49.1 (Requirement 49): kunci tabel, filter, dan teks hasil.
  it('kunci ws.* id dan en identik, tidak kosong, dan label status en sesuai spec', () => {
    const wsKeys = (lang: 'id' | 'en') =>
      Object.keys(DICT[lang]).filter((k) => k.startsWith('ws.')).sort();
    expect(wsKeys('id')).toEqual(wsKeys('en'));
    for (const key of ['ws.showing', 'ws.noMatch', 'ws.resetFilters', 'ws.filter.dateInvalid', 'ws.table.name']) {
      expect(wsKeys('en')).toContain(key);
    }
    const en = DICT.en as Record<string, string>;
    const id = DICT.id as Record<string, string>;
    expect([en['ws.status.done'], en['ws.status.inProgress'], en['ws.status.draft']]).toEqual(['Done', 'In Progress', 'Draft']);
    // Phase 12 task 50.3 (Requirement 47.7): rentang dari pageRange dan jumlah hasil filter.
    expect(en['ws.showing']).toBe('Showing {from}–{to} of {n} projects');
    expect(id['ws.showing']).toBe('Menampilkan {from}–{to} dari {n} project');
    expect(id['ws.noMatch']).toBe('Tidak ada project yang cocok');
    expect(id['ws.resetFilters']).toBe('Reset filter');
    expect(en['ws.noMatch']).toBe('No projects match');
    expect(en['ws.resetFilters']).toBe('Reset filters');
  });
});
