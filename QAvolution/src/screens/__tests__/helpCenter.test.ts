// Phase 11 Part 2 task 24.1 (Requirement 16): Pusat Bantuan. Tes fungsi murni, kamus, dan pemeriksaan sumber
// (pola tes yang ada, tanpa react-native-testing-library).
// **Validates: Requirements 16.1, 16.2, 16.3, 16.4**
import * as fs from 'fs';
import * as path from 'path';

import { HELP_TEMPLATE_URL, helpSections, helpTextKeys } from '../../constants/help';
import { DICT, MODULES } from '../../i18n/locales';
import { toggleOpenId } from '../../utils/accordion';
import { REQUIRED_HEADERS, TEMPLATE_FIELDS } from '../../utils/scenarioImport';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('konstanta link template (Requirement 16.2, 16.3)', () => {
  it('sama persis dengan link template yang ditetapkan', () => {
    expect(HELP_TEMPLATE_URL).toBe(
      'https://docs.google.com/spreadsheets/d/1Bp0mZ_Ks7AI0q1G3REiD-iE-0ZQFUK-8tvuw5RIhoO8/edit?gid=520997969#gid=520997969',
    );
  });

  it('layar memakai konstanta, bukan literal link', () => {
    const src = read('screens/HelpCenterScreen.tsx');
    expect(src).toContain("from '../constants/help'");
    expect(src).not.toContain('docs.google.com');
  });
});

describe('helpSections (Requirement 16.1)', () => {
  it('mengembalikan sepuluh bagian menurut urutan yang ditetapkan; SQA Generate tepat setelah Doc Trasher (Requirement 30.1)', () => {
    expect(helpSections().map((s) => s.id)).toEqual([
      'start',
      'project',
      'template',
      'collab',
      'defect',
      'evidence',
      'trasher',
      'sqa',
      'delete',
      'faq',
    ]);
  });

  it('bagian SQA Generate: fungsi, syarat halaman, dan dua pilihan hasil dalam dua bahasa (Requirement 30.1)', () => {
    const sqa = helpSections().find((s) => s.id === 'sqa');
    expect(sqa?.titleKey).toBe('help.sqa.title');
    expect(sqa?.items.map((it) => it.bodyKey)).toEqual(['help.sqa.1.b', 'help.sqa.2.b', 'help.sqa.3.b']);
    expect(DICT.id['help.sqa.title']).toBe('SQA Generate');
    expect(DICT.en['help.sqa.title']).toBe('SQA Generate');
    for (const lang of ['id', 'en'] as const) {
      const fn = DICT[lang]['help.sqa.1.b'];
      for (const word of [/Epic/, /Test Set/, /Test/, /FAB/, /Workspace/, /SQABRIMO26/]) expect(fn).toMatch(word);
      expect(DICT[lang]['help.sqa.2.b']).toMatch(/PAT Jira|Jira PAT/);
      expect(DICT[lang]['help.sqa.2.b']).toMatch(/Confluence/);
    }
    expect(DICT.id['help.sqa.2.b']).toMatch(/belum punya Jira/);
    expect(DICT.id['help.sqa.2.b']).toMatch(/minimal satu test case/);
    expect(DICT.en['help.sqa.2.b']).toMatch(/not have Jira yet/);
    expect(DICT.en['help.sqa.2.b']).toMatch(/at least one test case/);
    // Dua pilihan hasil memakai label tombol yang sama dengan layar SQA Generate.
    for (const lang of ['id', 'en'] as const) {
      expect(DICT[lang]['help.sqa.3.b']).toContain(DICT[lang]['sqa.result.createProject']);
      expect(DICT[lang]['help.sqa.3.b']).toContain(DICT[lang]['sqa.result.jiraOnly']);
    }
  });

  it('semua kunci teks berprefiks help. dan ada di id dan en', () => {
    const keys = helpTextKeys();
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) {
      expect(key.startsWith('help.')).toBe(true);
      expect([key, DICT.id[key]?.trim().length > 0]).toEqual([key, true]);
      expect([key, DICT.en[key]?.trim().length > 0]).toEqual([key, true]);
    }
  });

  it('tiap bagian punya minimal satu butir dan fungsi tidak berbagi state antar panggilan', () => {
    const a = helpSections();
    for (const s of a) expect(s.items.length).toBeGreaterThan(0);
    a[0].items.pop();
    expect(helpSections()[0].items.length).toBe(3);
  });
});

describe('kamus help (Requirement 16.4)', () => {
  const mod = MODULES.help;

  it('kunci id dan en identik, semuanya berprefiks help.', () => {
    expect(Object.keys(mod.en).sort()).toEqual(Object.keys(mod.id).sort());
    for (const key of Object.keys(mod.id)) expect(key.startsWith('help.')).toBe(true);
  });

  it('judul Pusat Bantuan dan teks bagian template', () => {
    expect(DICT.id['help.title']).toBe('Pusat Bantuan');
    expect(DICT.en['help.title']).toBe('Help Center');
    expect(DICT.id['help.template.open']).toBe('Buka template');
    expect(DICT.id['help.template.copy']).toBe('Salin link');
    expect(DICT.id['help.template.copied']).toBe('Link disalin');
    expect(DICT.id['help.template.2.b']).toContain('Siapa saja yang memiliki link');
  });
});

describe('satu bagian terbuka sekaligus (Requirement 16.1)', () => {
  it('toggleOpenId membuka bagian baru dan menutup yang lama', () => {
    const ids = helpSections().map((s) => s.id);
    let open: string | null = null;
    open = toggleOpenId(open, ids[0]);
    expect(open).toBe(ids[0]);
    open = toggleOpenId(open, ids[2]);
    expect(open).toBe(ids[2]);
    open = toggleOpenId(open, ids[2]);
    expect(open).toBeNull();
  });

  const src = read('screens/HelpCenterScreen.tsx');

  it('layar memakai toggleOpenId dengan satu state openId, tertutup bawaan', () => {
    expect(src).toMatch(/import \{ toggleOpenId \} from '\.\.\/utils\/accordion'/);
    expect(src).toMatch(/useState<string \| null>\(null\)/);
    expect(src).toMatch(/setOpenId\(\(prev\) => toggleOpenId\(prev, section\.id\)\)/);
    expect(src).toMatch(/expanded=\{openId === section\.id\}/);
  });

  it('header bagian memakai accessibilityRole, label, dan state expanded', () => {
    expect(src).toContain('accessibilityRole="button"');
    expect(src).toContain("t('help.section.a11y'");
    expect(src).toContain('accessibilityState={{ expanded }}');
  });
});

describe('HelpCenterScreen sumber (Requirement 16.2, 16.4)', () => {
  const src = read('screens/HelpCenterScreen.tsx');

  it('Buka template memakai Linking.openURL dan galat ditangani lewat snackbar', () => {
    expect(src).toContain('Linking.openURL(HELP_TEMPLATE_URL)');
    expect(src).toMatch(/catch \{[\s\S]*snackbar\.show\(t\('help\.template\.openFailed'\)\)/);
  });

  it('Salin link memakai Clipboard.setStringAsync dan snackbar "Link disalin"', () => {
    expect(src).toContain("import * as Clipboard from 'expo-clipboard'");
    expect(src).toContain('Clipboard.setStringAsync(HELP_TEMPLATE_URL)');
    expect(src).toContain("snackbar.show(t('help.template.copied'))");
  });

  it('tombol punya label aksesibilitas, AppBar punya judul dan tombol kembali', () => {
    expect(src).toContain("accessibilityLabel={t('help.template.openA11y')}");
    expect(src).toContain("accessibilityLabel={t('help.template.copyA11y')}");
    expect(src).toContain("<AppBar title={t('help.title')} onBack={onBack}");
  });

  it('daftar kolom wajib berasal dari REQUIRED_HEADERS dan kolom opsional dari TEMPLATE_FIELDS', () => {
    expect(src).toContain('REQUIRED_HEADERS.map');
    expect(src).toContain('TEMPLATE_FIELDS.jenis');
    expect(REQUIRED_HEADERS).toEqual([
      TEMPLATE_FIELDS.id,
      TEMPLATE_FIELDS.functionName,
      TEMPLATE_FIELDS.desc,
      TEMPLATE_FIELDS.expected,
      TEMPLATE_FIELDS.steps,
      TEMPLATE_FIELDS.testData,
    ]);
  });

  it('semua kunci t() literal ada di id dan en, mengikuti tema, tanpa Alert.alert', () => {
    const keys = [...src.matchAll(/t\('(help\.[^']+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(5);
    for (const key of keys) {
      expect([key, typeof DICT.id[key]]).toEqual([key, 'string']);
      expect([key, typeof DICT.en[key]]).toEqual([key, 'string']);
    }
    expect(src).toContain('makeStyles');
    expect(src).toContain('useTheme');
    expect(src).not.toContain('Alert.alert');
  });
});

describe('ProfileScreen memuat Pusat Bantuan (Requirement 16.1)', () => {
  const src = read('screens/ProfileScreen.tsx');

  it('baris Pusat Bantuan ber-ikon help-circle-outline dengan chevron, di bawah kartu PAT', () => {
    expect(src).toContain('name="help-circle-outline"');
    expect(src).toContain('name="chevron-forward"');
    expect(src).toContain("t('help.title')");
    expect(src.indexOf('<HelpMenuCard')).toBeGreaterThan(src.indexOf('<JiraSettingsCard'));
    expect(src).toContain('accessibilityRole="button"');
    expect(src).toContain("accessibilityLabel={t('help.menu.a11y')}");
  });

  it('membuka HelpCenterScreen dan back sistem menutupnya lewat OverlayStack', () => {
    expect(src).toContain("import HelpCenterScreen from './HelpCenterScreen'");
    expect(src).toContain('onPress={() => setHelpOpen(true)}');
    expect(src).toContain('useBackClosable(helpOpen, () => setHelpOpen(false))');
    expect(src).toContain('<HelpCenterScreen onBack={() => setHelpOpen(false)} />');
  });

  it('baris Pusat Bantuan punya CoachTarget prof.help (task 25.1) dan tanpa Alert.alert', () => {
    expect(src).toMatch(/<CoachTarget id="prof\.help">\s*<HelpMenuCard/);
    expect(src).not.toContain('Alert.alert');
  });
});
