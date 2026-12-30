// Phase 10 task 52.1: label Jira Xray Epic, tombol Simpan ke Draft tidak terpotong, dan form test case
// tanpa field Jira link. Tes berbasis sumber dan i18n.
// Validates: Requirements 51.1, 51.2, 51.3, 51.4, 51.5
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';
import { KNOWN_MESSAGES, translateMessage } from '../../../i18n/messages';
import { JIRA_EPIC_LINK_MESSAGES } from '../../../utils/jiraEpicLink';

const read = (file: string): string => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');

const newProject = read('NewProjectScreen.tsx');
const importScreen = read('ScenarioImportScreen.tsx');
const editor = read('ScenarioEditorScreen.tsx');

describe('label Jira Xray Epic (Requirement 51.1)', () => {
  it('kunci sc.new.epic memakai Jira Xray Epic di id dan en', () => {
    expect(DICT.id['sc.new.epic']).toBe('Jira Xray Epic');
    expect(DICT.en['sc.new.epic']).toBe('Jira Xray Epic');
  });

  it('form manual dan layar impor sama-sama memakai kunci sc.new.epic', () => {
    expect(newProject).toMatch(/t\('sc\.new\.epic'\)/);
    expect(importScreen).toMatch(/t\('sc\.new\.epic'\)/);
  });

  it('pesan wajib diisi dan teks informasi Jira mengikuti istilah baru', () => {
    expect(JIRA_EPIC_LINK_MESSAGES.blank).toBe('Jira Xray Epic wajib diisi');
    expect(KNOWN_MESSAGES).toContain('Jira Xray Epic wajib diisi');
    expect(KNOWN_MESSAGES).not.toContain('Link epic Jira wajib diisi');
    expect(translateMessage('Jira Xray Epic wajib diisi')).toBe('Jira Xray Epic is required');
    for (const lang of ['id', 'en'] as const) {
      expect(DICT[lang]['sc.run.jiraNoEpic']).toContain('Jira Xray Epic');
      expect(DICT[lang]['sc.jira.syncSkipped']).toContain('Jira Xray Epic');
    }
  });

  it('kunci Profile prof.disc.* sudah dihapus bersama JiraDiscoveryCard (Phase 13 Cleanup)', () => {
    expect(Object.keys(DICT.id).filter((k) => k.startsWith('prof.disc.'))).toEqual([]);
    expect(Object.keys(DICT.en).filter((k) => k.startsWith('prof.disc.'))).toEqual([]);
  });
});

describe('tombol Simpan ke Draft (Requirement 51.2)', () => {
  it('tombol tidak ada di baris wrap dua kolom flex: 1 sempit', () => {
    expect(newProject).not.toMatch(/flexWrap:\s*'wrap'/);
    expect(newProject).not.toMatch(/minWidth:\s*120/);
    expect(newProject).not.toMatch(/flex:\s*1,\s*minWidth/);
  });

  it('tombol Draft, Simpan, dan Cancel lebar penuh dalam satu kolom', () => {
    const draft = newProject.match(/<Button\s+block\s+label=\{t\('sc\.draft\.save'\)\}/);
    expect(draft).not.toBeNull();
    const group = newProject.match(/<View style=\{\{ gap: 10 \}\}>[\s\S]*?sc\.draft\.save[\s\S]*?common\.cancel[\s\S]*?<\/View>/);
    expect(group).not.toBeNull();
    expect(group![0]).not.toMatch(/flexDirection:\s*'row'/);
    expect(group![0].match(/<Button\s+block/g)).toHaveLength(3);
  });

  it('layar tidak memotong label dengan numberOfLines', () => {
    expect(newProject).not.toMatch(/numberOfLines/);
  });

  it('label tombol Draft penuh di id dan en', () => {
    expect(DICT.id['sc.draft.save']).toBe('Simpan ke Draft');
    expect(DICT.en['sc.draft.save']).toBe('Save to Draft');
  });
});

describe('form test case tanpa field Jira link (Requirement 51.3, 51.4)', () => {
  it('label, placeholder, dan galat jiraKey tidak lagi dirender', () => {
    expect(editor).not.toMatch(/sc\.editor\.jira/);
    expect(editor).not.toMatch(/err\('jiraKey'\)/);
    expect(editor).not.toMatch(/errors\.jiraKey/);
    expect(editor).not.toMatch(/value=\{jiraKey\}/);
    expect(editor).not.toMatch(/onChangeText=\{[^}]*setJiraKey/);
  });

  it('kunci locale label dan placeholder Jira link sudah dihapus dan id/en tetap sepadan', () => {
    expect(DICT.id['sc.editor.jira']).toBeUndefined();
    expect(DICT.en['sc.editor.jira']).toBeUndefined();
    expect(DICT.id['sc.editor.jiraPh']).toBeUndefined();
    expect(DICT.en['sc.editor.jiraPh']).toBeUndefined();
    expect(Object.keys(DICT.id).sort()).toEqual(Object.keys(DICT.en).sort());
  });

  it('jiraKey lama dibawa dari TC saat Ubah dan diteruskan saat simpan', () => {
    expect(editor).toMatch(/setJiraKey\(tc\.jiraKey \?\? ''\)/);
    expect(editor).toMatch(/const input = \{\s*jiraKey,/);
  });

  it('TC baru dari form tidak punya tautan: jiraKey dikosongkan di resetForm', () => {
    expect(editor).toMatch(/const resetForm = \(\) => \{[\s\S]*?setJiraKey\(''\);[\s\S]*?\};/);
  });

  it('key Jira Test tetap tampil di detail TC', () => {
    expect(editor).toMatch(/\{tc\.jiraKey \? \([\s\S]*?<Tag label=\{tc\.jiraKey\} mono \/>/);
  });
});
