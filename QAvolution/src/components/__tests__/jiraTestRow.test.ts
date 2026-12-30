// Task 145.2: baris Jira Test di detail Test Case sebagai informasi biasa (Requirement 103).
// Pemeriksaan sumber ringan (tanpa react-native-testing-library) dan tes murni jiraTestLabel.
// Validates: Requirements 103.1, 103.2, 103.3, 103.4
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../i18n/locales';
import * as jira from '../../store/scenarioJira';
import { jiraTestLabel } from '../../store/scenarioJira';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('jiraTestLabel sebagai sumber key (Requirement 103.2, 103.3)', () => {
  it('mengembalikan key yang dipangkas', () => {
    expect(jiraTestLabel({ jiraTestKeys: { tc1: ' SQABRIMO26-9379 ' } }, 'tc1')).toBe('SQABRIMO26-9379');
  });

  it('null untuk key kosong, spasi, TC lain, tanpa peta, atau project null', () => {
    expect(jiraTestLabel({ jiraTestKeys: { tc1: '' } }, 'tc1')).toBeNull();
    expect(jiraTestLabel({ jiraTestKeys: { tc1: '   ' } }, 'tc1')).toBeNull();
    expect(jiraTestLabel({ jiraTestKeys: { tc1: 'X-1' } }, 'tc2')).toBeNull();
    expect(jiraTestLabel({}, 'tc1')).toBeNull();
    expect(jiraTestLabel(null, 'tc1')).toBeNull();
    expect(jiraTestLabel(undefined, 'tc1')).toBeNull();
  });

  it('tautan per TC sudah tidak ada, tautan Test Set tetap ada', () => {
    expect((jira as Record<string, unknown>)['testLinkFor']).toBeUndefined();
    expect(typeof jira.testSetLinkFor).toBe('function');
  });
});

describe('JiraTestRow berupa baris informasi (Requirement 103.1, 103.4)', () => {
  const row = read('components/JiraTestRow.tsx');

  it('memakai label i18n dan nilai teks key', () => {
    expect(row).toMatch(/t\('cmp\.tc\.jiraTest'\)/);
    expect(row).toMatch(/jiraTestKey/);
  });

  it('tidak memuat Linking, onPress, Pressable, role link, atau garis bawah', () => {
    expect(row).not.toMatch(/Linking/);
    expect(row).not.toMatch(/onPress/);
    expect(row).not.toMatch(/Pressable/);
    expect(row).not.toMatch(/accessibilityRole="link"/);
    expect(row).not.toMatch(/textDecorationLine/);
  });

  it('tidak dirender bila key kosong (Requirement 103.3)', () => {
    expect(row).toMatch(/key === ''\) return null/);
  });
});

describe('dropdown detail TC (Requirement 103.1, 103.3)', () => {
  it.each(['components/RunTestCaseDropdown.tsx'])(
    '%s merender JiraTestRow sebelum daftar baris detail dan tanpa alur tautan',
    (rel) => {
      const src = read(rel);
      const at = src.indexOf('<JiraTestRow');
      expect(at).toBeGreaterThan(-1);
      expect(at).toBeLessThan(src.indexOf('rows.map('));
      expect(src).toMatch(/<JiraTestRow jiraTestKey=\{jiraTestKey\}/);
      expect(src).not.toMatch(/jiraTestLink|onOpenJiraTest/);
    },
  );

  it('Run: baris pertama di rows adalah Function, jadi Jira Test tepat di atasnya', () => {
    expect(read('components/RunTestCaseDropdown.tsx')).toMatch(/Function: 'cmp\.tc\.function'/);
  });
});

describe('semua tempat detail TC menampilkan atau meneruskan key (Requirement 103.1)', () => {
  // Phase 13 Part 2: TcDropdown (hanya dipakai daftar TC Detail lama) dihapus; detail TC tampil di layar run dan
  // ScenarioTcFields.
  it.each([
    'components/RunTestCaseDropdown.tsx',
    'components/ScenarioTcDropdown.tsx',
  ])('%s memuat JiraTestRow', (rel) => {
    expect(read(rel)).toMatch(/<JiraTestRow jiraTestKey=/);
  });

  it('JiraTestRow berada sebelum baris Function pada ScenarioTcFields dan layar run', () => {
    expect(fs.existsSync(path.join(SRC, 'components/TcDropdown.tsx'))).toBe(false);
    const tc = read('components/RunTestCaseDropdown.tsx');
    expect(tc.indexOf('<JiraTestRow')).toBeLessThan(tc.indexOf('rows.map('));
    const fields = read('components/ScenarioTcDropdown.tsx');
    expect(fields.indexOf('<JiraTestRow')).toBeLessThan(fields.indexOf("t('sc.lbl.function')"));
  });

  // Phase 13 Draft Redesign: layar Review dihapus, jadi hanya editor yang merender ScenarioTcFields.
  it.each(['screens/scenario/ScenarioEditorScreen.tsx'])(
    '%s meneruskan key ke ScenarioTcFields',
    (rel) => {
      expect(read(rel)).toMatch(/<ScenarioTcFields tc=\{tc\} jiraTestKey=\{jiraTestLabel\(project, tc\.id\)\}/);
    },
  );

  it('layar run meneruskan key per TC ke RunTestCaseDropdown; Detail project tanpa daftar TC', () => {
    expect(read('screens/scenario/ScenarioRunScreen.tsx')).toMatch(/jiraTestKey=\{jiraTestLabel\(project, tc\.id\)\}/);
    expect(read('screens/ProjectDetailScreen.tsx')).not.toMatch(/jiraTestKeyOf|RunTcList/);
  });
});

describe('pemanggil tidak lagi membuka tautan Test per TC (Requirement 103.4)', () => {
  it.each(['screens/scenario/ScenarioRunScreen.tsx'])(
    '%s meneruskan jiraTestKey tanpa openJiraTest atau testLinkFor',
    (rel) => {
      const src = read(rel);
      expect(src).toMatch(/jiraTestKey=\{jiraTestLabel\(project, tc\.id\)\}/);
      expect(src).not.toMatch(/openJiraTest|onOpenJiraTest|testLinkFor|jiraTestLink/);
    },
  );

  it('ProjectDetailScreen tanpa openJiraTest atau testLinkFor', () => {
    expect(read('screens/ProjectDetailScreen.tsx')).not.toMatch(/openJiraTest|onOpenJiraTest|testLinkFor|jiraTestLink/);
  });
});

describe('header baris TC tanpa key Jira Test (Requirement 104.2, 104.3)', () => {
  it.each(['screens/ProjectDetailScreen.tsx'])(
    '%s tidak meneruskan jiraKey ke header',
    (rel) => {
      expect(read(rel)).not.toMatch(/jiraKey=/);
    },
  );
});

describe('i18n', () => {
  it('sc.run.reopen berbunyi Open App di id dan en (Requirement 104.1)', () => {
    expect(DICT.id['sc.run.reopen']).toBe('Open App');
    expect(DICT.en['sc.run.reopen']).toBe('Open App');
  });

  it('cmp.tc.jiraTest ada di id dan en', () => {
    expect(DICT.id['cmp.tc.jiraTest']).toBe('Jira Test');
    expect(DICT.en['cmp.tc.jiraTest']).toBe('Jira Test');
  });
});
