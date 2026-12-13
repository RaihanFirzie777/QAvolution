// Task 149.1: tombol hapus project di editor Draft. Tes berbasis sumber dan i18n.
// Validates: Requirements 110.2, 110.3, 110.4
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';

const src = fs.readFileSync(path.resolve(__dirname, '..', 'ScenarioEditorScreen.tsx'), 'utf8');

describe('ScenarioEditorScreen hapus project', () => {
  it('memuat HapusDialog dan memanggil deleteScenarioProject', () => {
    expect(src).toMatch(/import HapusDialog from/);
    expect(src).toMatch(/deleteScenarioProject\(projectId\)/);
  });
  it('tombol hapus project hanya tampil untuk Draft dan mengikuti deleteLocked', () => {
    expect(src).toMatch(/\{isDraft \? \(\s*<>[\s\S]*?hist\.project\.delete'[\s\S]*?disabled=\{deleteLocked\}/);
  });
  it('menutup alur setelah hapus berhasil', () => {
    expect(src).toMatch(/projectDeleted[\s\S]*?onBack\?\.\(\)/);
  });
});

describe('ScenarioEditorScreen tanpa tombol Back di bawah Review (Requirement 110.10)', () => {
  it('tidak ada tombol Back ghost sesudah tombol Review', () => {
    expect(src).not.toMatch(/variant="ghost"/);
    expect(src).not.toMatch(/sc\.editor\.review'\)\} onPress=\{onReview\} \/>\s*\{onBack \?/);
  });
  it('tombol Review tetap ada dan memanggil onReview', () => {
    expect(src).toMatch(/label=\{t\('sc\.editor\.review'\)\} onPress=\{onReview\}/);
  });
  it('AppBar tetap memakai onBack untuk navigasi back di kiri atas', () => {
    expect(src).toMatch(/onBack=\{onBack\}/);
  });
});

describe('i18n kunci hapus project', () => {
  it('kunci yang dipakai ada di id dan en, jumlah kunci id sama dengan en', () => {
    for (const key of ['ws.delete.title', 'ws.delete.message', 'hist.project.delete', 'hist.project.locked']) {
      expect(DICT.id[key]).toBeTruthy();
      expect(DICT.en[key]).toBeTruthy();
    }
    expect(Object.keys(DICT.id).length).toBe(Object.keys(DICT.en).length);
  });
});
