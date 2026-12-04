import { DICT } from '../locales';

// Phase 9 Requirement 21: teks kartu PAT Jira dan tes koneksi.
const KEYS = [
  'jira.title',
  'jira.howTo',
  'jira.token',
  'jira.status.saved',
  'jira.status.missing',
  'jira.save',
  'jira.saved',
  'jira.saveFailed',
  'jira.tokenBlank',
  'jira.test',
  'jira.test.ok',
  'jira.test.unauthorized',
  'jira.test.network',
  'jira.test.unknown',
  'jira.replace',
  'jira.delete',
  'jira.deleted',
  'jira.deleteFailed',
];

describe('kamus PAT Jira (Phase 9 Requirement 21)', () => {
  it.each(['id', 'en'] as const)('semua kunci ada dan tidak kosong di %s', (lang) => {
    for (const key of KEYS) {
      const value = (DICT[lang] as Record<string, string>)[key];
      expect(typeof value).toBe('string');
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });

  it('id dan en memiliki jumlah kunci jira.* yang sama', () => {
    const count = (lang: 'id' | 'en') =>
      Object.keys(DICT[lang]).filter((k) => k.startsWith('jira.')).length;
    expect(count('id')).toBe(KEYS.length);
    expect(count('en')).toBe(KEYS.length);
  });

  it('pesan alasan gagal dibedakan untuk unauthorized, network, dan unknown', () => {
    for (const lang of ['id', 'en'] as const) {
      const values = [DICT[lang]['jira.test.unauthorized'], DICT[lang]['jira.test.network'], DICT[lang]['jira.test.unknown']];
      expect(new Set(values).size).toBe(3);
    }
  });
});
