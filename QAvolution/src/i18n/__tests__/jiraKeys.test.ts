import * as fs from 'fs';
import * as path from 'path';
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

// Phase 9 Requirement 73: teks gerbang PAT (tujuan ganti/hapus PAT Jira) ikut bahasa yang dipilih.
const GATE_KEYS = ['gate.purpose.jiraReplace', 'gate.purpose.jiraDelete', 'gate.purpose.replace', 'gate.purpose.delete'];

const SRC = path.resolve(__dirname, '..', '..');
// Berkas UI yang memuat teks PAT Jira, Confluence, dan profil (Requirement 73.1).
const UI_FILES = [
  'components/JiraSettingsCard.tsx',
  'components/ConfluenceSettingsCard.tsx',
  'components/PatGateModal.tsx',
  'screens/ProfileScreen.tsx',
];
// Kunci literal berprefiks modul profile.ts, dalam tanda kutip tunggal. Kunci dinamis (template) tidak tercakup.
const KEY_LITERAL = /'((?:prof|conf|jira|gate|logout)\.[A-Za-z0-9_.]+)'/g;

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

  it('teks id PAT Jira tidak sama dengan en (tidak ada teks Inggris tersisa di id)', () => {
    for (const key of KEYS) {
      expect([key, DICT.id[key] !== DICT.en[key]]).toEqual([key, true]);
    }
  });

  it.each(GATE_KEYS)('kunci gerbang %s ada di id dan en', (key) => {
    for (const lang of ['id', 'en'] as const) {
      expect(DICT[lang][key]?.trim().length ?? 0).toBeGreaterThan(0);
    }
  });

  it('gate.purpose.jiraReplace dan jiraDelete tidak Inggris di id', () => {
    expect(DICT.id['gate.purpose.jiraReplace']).not.toBe(DICT.en['gate.purpose.jiraReplace']);
    expect(DICT.id['gate.purpose.jiraDelete']).not.toBe(DICT.en['gate.purpose.jiraDelete']);
  });

  it('setiap kunci literal di UI PAT dan profil ada di id dan en', () => {
    const missing: string[] = [];
    for (const rel of UI_FILES) {
      const source = fs.readFileSync(path.join(SRC, rel), 'utf8');
      for (const match of source.matchAll(KEY_LITERAL)) {
        const key = match[1];
        for (const lang of ['id', 'en'] as const) {
          if (!(key in DICT[lang])) missing.push(`${rel}: ${key} (${lang})`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
