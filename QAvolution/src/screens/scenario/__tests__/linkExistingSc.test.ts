// Phase 11 task 5.1: layar pembuatan project memanggil penautan SC setelah project tersimpan.
// Tes berbasis sumber dan i18n.
// Validates: Requirements 1.1, 1.2, 1.3
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';

const read = (file: string): string => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const store = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'store', 'StoreProvider.tsx'), 'utf8');

/** Potongan sumber dari pemanggilan createXxx sampai akhir handler, dipakai untuk memeriksa urutan. */
function after(source: string, marker: string): string {
  const at = source.indexOf(marker);
  expect(at).toBeGreaterThanOrEqual(0);
  return source.slice(at);
}

describe('penautan SC saat project dibuat', () => {
  const newProject = read('NewProjectScreen.tsx');
  const importScreen = read('ScenarioImportScreen.tsx');

  it('form manual (Simpan dan Simpan ke Draft): dipanggil setelah createProject berhasil dan setelah navigasi', () => {
    expect(newProject).toMatch(/linkExistingScForProject\s*\}\s*=\s*useStore\(\)/);
    const tail = after(newProject, 'const result = createProject(');
    const nav = tail.indexOf('onCreated(result.value.id)');
    const link = tail.indexOf('linkExistingScForProject(result.value.id, session)');
    expect(nav).toBeGreaterThan(0);
    expect(link).toBeGreaterThan(nav);
    expect(tail.indexOf('if (result.ok)')).toBeLessThan(link);
    expect(tail.indexOf('} else {', link)).toBeGreaterThan(link);
  });

  it('layar impor (Lanjut ke review dan Simpan ke Draft): dipanggil setelah createProjectFromImport berhasil', () => {
    expect(importScreen).toMatch(/linkExistingScForProject\s*\}\s*=\s*useStore\(\)/);
    const tail = after(importScreen, 'const saved = createProjectFromImport(');
    const fail = tail.indexOf('if (!saved.ok)');
    const nav = tail.indexOf('onImported(saved.value.projectId)');
    const link = tail.indexOf('linkExistingScForProject(saved.value.projectId, session)');
    expect(fail).toBeGreaterThan(0);
    expect(nav).toBeGreaterThan(fail);
    expect(link).toBeGreaterThan(nav);
  });

  it('kedua layar tidak menunggu pencarian dan tidak menampilkan galat saat gagal', () => {
    for (const src of [newProject, importScreen]) {
      expect(src).toMatch(/void linkExistingScForProject\(/);
      expect(src).not.toMatch(/await linkExistingScForProject/);
      expect(src).toMatch(/\.catch\(\(\) => undefined\)/);
      expect(src).toMatch(/out\.status === 'linked'\)\s*snackbar\.show\(t\('sc\.snack\.scLinkedExisting'\)\)/);
    }
  });

  it('sesi lengkap (Session) diteruskan karena PAT dibaca lewat sesi', () => {
    for (const src of [newProject, importScreen]) {
      expect(src).toMatch(/session\?: Session \| null/);
    }
  });

  it('StoreProvider mengekspos linkExistingScForProject dengan dependensi store', () => {
    expect(store).toMatch(/linkExistingScForProject: \(projectId: string, session: Session\) => Promise<LinkExistingScOutcome>/);
    expect(store).toMatch(/getState: \(\) => stateRef\.current/);
  });

  it('teks info id dan en tersedia', () => {
    expect(DICT.id['sc.snack.scLinkedExisting']).toBe('Project ditautkan ke SC yang sudah ada');
    expect(DICT.en['sc.snack.scLinkedExisting']).toBe('Project linked to the existing SC');
  });
});
