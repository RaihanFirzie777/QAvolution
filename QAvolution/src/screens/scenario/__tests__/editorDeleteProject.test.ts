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
  // Phase 13 Draft Redesign (Requirement 91.2 sampai 91.5): hapus project pindah dari tombol di bawah daftar ke baris
  // Delete Draft di Sheet_Opsi_Draft (⋮ hanya untuk Draft), nonaktif dengan alasan saat deleteLocked.
  it('Delete Draft hanya lewat ⋮ (Draft) dan mengikuti deleteLocked', () => {
    expect(src).toMatch(/isDraft \? \(\s*<CoachTarget id="ed\.more">/);
    expect(src).toMatch(/<DraftOptionsSheet[\s\S]*?onDelete=\{\(\) => setProjectDeleteOpen\(true\)\}[\s\S]*?deleteLocked=\{deleteLocked\}/);
    expect(src).not.toMatch(/label=\{t\('hist\.project\.delete'\)\}/);
    const sheet = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'components', 'scenario', 'DraftOptionsSheet.tsx'), 'utf8');
    expect(sheet).toMatch(/disabled=\{deleteLocked\}\s*reason=\{deleteLocked \? t\('hist\.project\.locked'\) : null\}/);
  });
  it('menutup alur setelah hapus berhasil', () => {
    expect(src).toMatch(/projectDeleted[\s\S]*?onBack\?\.\(\)/);
  });
});

// Requirement 110.10 dan Phase 13 Draft Redesign (Requirement 94.1): tombol Review diganti Approve & Continue di footer.
describe('ScenarioEditorScreen tanpa tombol Back di bawah tombol utama (Requirement 110.10)', () => {
  it('tidak ada tombol Back ghost, dan tombol Review lama tidak ada', () => {
    expect(src).not.toMatch(/variant="ghost"/);
    expect(src).not.toMatch(/onReview|sc\.editor\.review/);
  });
  it('tombol Approve & Continue membuka pop-up konfirmasi', () => {
    expect(src).toMatch(/label=\{t\('sc\.editor\.approve'\)\}[\s\S]*?setApproveOpen\(true\);/);
  });
  it('AppBar tetap memakai onBack untuk navigasi back di kiri atas', () => {
    expect(src).toMatch(/onBack=\{onBack\}/);
  });
});

describe('i18n kunci hapus project', () => {
  it('kunci yang dipakai ada di id dan en, jumlah kunci id sama dengan en', () => {
    for (const key of ['ws.delete.title', 'ws.delete.message', 'sc.draft.options.delete', 'hist.project.locked']) {
      expect(DICT.id[key]).toBeTruthy();
      expect(DICT.en[key]).toBeTruthy();
    }
    expect(Object.keys(DICT.id).length).toBe(Object.keys(DICT.en).length);
  });
});
