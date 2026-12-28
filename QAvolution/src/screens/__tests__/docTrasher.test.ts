// Phase 11 Part 2 task 22.2 (Requirement 14.1 sampai 14.6): Doc Trasher. Pemeriksaan sumber layar, dialog,
// baris menu Profile, dan kamus id/en (pola tes yang ada, tanpa react-native-testing-library).
// **Validates: Requirements 14.1, 14.2, 14.3, 14.4, 14.5, 14.6**
import * as fs from 'fs';
import * as path from 'path';

import { DICT, MODULES } from '../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('DocTrasherScreen (Requirement 14.1 sampai 14.6)', () => {
  const src = read('screens/DocTrasherScreen.tsx');

  it('mencari Test Set lewat searchTestSetsByEpic lalu menghitung Test dengan konkurensi kecil', () => {
    expect(src).toContain('client.searchTestSetsByEpic(epic.key)');
    expect(src).toContain('client.countTestsInTestSet(item.key)');
    expect(src).toContain('mapLimit(found.value, COUNT_CONCURRENCY');
  });

  it('memvalidasi link epic seperti form project dan mencegah pencarian tanpa PAT', () => {
    expect(src).toContain('epicState(epicLink)');
    expect(src).toContain("t('trasher.pat.missing')");
    expect(src).toContain('jiraCredentials.load(pn)');
    expect(src).toContain('canSearch({ patSaved, epicOk: epic.ok, busy: formBusy })');
    expect(src).toContain('disabled={!searchEnabled}');
  });

  it('menawarkan dua mode hapus dan ringkasan sebelum menghapus', () => {
    expect(src).toContain("'trasher.mode.testsOnly'");
    expect(src).toContain("'trasher.mode.testsAndSet'");
    expect(src).toContain("t('trasher.summary.testsAndSet'");
    expect(src).toContain("t('trasher.summary.testsOnly'");
  });

  it('meminta mengetik HAPUS lewat TypeConfirmDialog sebelum runCleanup', () => {
    expect(src).toContain('<TypeConfirmDialog');
    expect(src).toContain('matches={isDeleteConfirmed(confirmText)}');
    expect(src).toContain('if (!isDeleteConfirmed(confirmText)) return;');
    // runCleanup hanya dijalankan lewat execute, yang dipanggil dari confirmDelete dan retryFailed.
    expect(src.match(/runCleanup\(/g)?.length).toBe(1);
    expect(src).toContain('void execute(selected, null);');
  });

  it('menjalankan runCleanup dengan token pembatalan, progres, dan tombol Hentikan', () => {
    expect(src).toContain('createCancelToken()');
    expect(src).toContain('signal: token');
    expect(src).toContain('onProgress');
    expect(src).toContain("label={t('trasher.running.stop')}");
    expect(src).toContain('onPress={requestStop}');
    expect(src).toContain('<ProgressBar');
  });

  it('menahan sesi dan back saat berjalan (operationBusy + back meminta Hentikan)', () => {
    expect(src).toContain('setOperationBusy(DOC_TRASHER_BUSY_NAME, true)');
    expect(src).toContain('setOperationBusy(DOC_TRASHER_BUSY_NAME, false)');
    expect(src).toContain('useBackClosable(running && !stopping, requestStop)');
    expect(src).toContain('onBack={handleBack}');
    expect(src).toContain('cancelRef.current?.cancel()');
  });

  it('menonaktifkan kontrol saat tidak di fase form', () => {
    expect(src).toContain("const formBusy = phase !== 'form' || searching");
    expect(src).toContain("disabled={phase !== 'form'}");
    expect(src).toContain('editable={!formBusy}');
  });

  it('menampilkan hasil, tombol Ulangi yang gagal, dan Selesai; galat izin punya pesan jelas', () => {
    expect(src).toContain("label={t('trasher.result.retry')}");
    expect(src).toContain('onPress={retryFailed}');
    expect(src).toContain('resultView(summary).remaining');
    expect(src).toContain('mergeSummaries(previous, result)');
    expect(src).toContain("label={t('trasher.result.done')}");
    expect(src).toContain("t('trasher.auth')");
    expect(src).toContain("t('trasher.result.stopped.auth')");
  });

  it('tanpa Alert.alert, tanpa hex, mengikuti tema, dan semua kunci t() ada di id dan en', () => {
    expect(src).not.toContain('Alert.alert');
    expect(src).not.toMatch(/#[0-9A-Fa-f]{6}\b/);
    expect(src).toContain('useTheme');
    const keys = [...src.matchAll(/'(trasher\.[A-Za-z0-9.]+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(20);
    for (const key of keys) {
      expect([key, typeof DICT.id[key]]).toEqual([key, 'string']);
      expect([key, typeof DICT.en[key]]).toEqual([key, 'string']);
    }
  });
});

describe('TypeConfirmDialog', () => {
  const src = read('components/TypeConfirmDialog.tsx');

  it('modal bergaya ConfirmDialog dengan Input dan tombol konfirmasi nonaktif sampai cocok', () => {
    expect(src).toContain('<Modal');
    expect(src).toContain('<Input');
    expect(src).toContain('disabled={!matches}');
    expect(src).toContain('onRequestClose={onCancel}');
    expect(src).not.toContain('Alert.alert');
  });
});

describe('Doc Trasher dibuka dari FAB Workspace, bukan Profile (Requirement 14.1, 25.3, 25.4)', () => {
  const profile = read('screens/ProfileScreen.tsx');
  const workspace = read('screens/WorkspaceScreen.tsx');
  const fab = read('components/WorkspaceFab.tsx');

  it('Profile tidak lagi memuat baris atau sub-layar Doc Trasher; Pusat Bantuan tetap ada', () => {
    expect(profile).not.toContain('DocTrasherMenuCard');
    expect(profile).not.toContain('DocTrasherScreen');
    expect(profile).not.toContain('trasherOpen');
    expect(profile).not.toContain('prof.trasher');
    expect(profile).toContain('<HelpMenuCard onPress={() => setHelpOpen(true)} />');
    expect(profile).toContain('<HelpCenterScreen onBack={() => setHelpOpen(false)} />');
    expect(profile).not.toContain('Alert.alert');
  });

  it('item Doc Trasher di Menu_FAB ber-ikon trash-outline dengan label aksesibilitas trasher.menu.a11y', () => {
    expect(fab).toContain("trasher: 'trash-outline'");
    // Item dirender ActionFab generik (Phase 12 Part 2 task 55.1) dari entri WorkspaceFab.
    expect(fab).toContain('items={ENTRIES}');
    expect(read('components/ActionFab.tsx')).toContain('accessibilityLabel={t(item.a11yKey)}');
  });

  it('Workspace membuka DocTrasherScreen dan back sistem menutupnya lewat OverlayStack', () => {
    expect(workspace).toContain("import DocTrasherScreen from './DocTrasherScreen'");
    expect(workspace).toContain('useBackClosable(trasherOpen, () => setTrasherOpen(false))');
    expect(workspace).toContain('<DocTrasherScreen session={session} onBack={() => setTrasherOpen(false)} />');
    expect(workspace).not.toContain('Alert.alert');
  });
});

describe('kamus Doc Trasher (Requirement 14.6)', () => {
  const mod = MODULES.docTrasher;

  it('id dan en punya kunci identik berprefiks trasher., tanpa nilai kosong', () => {
    const idKeys = Object.keys(mod.id).sort();
    const enKeys = Object.keys(mod.en).sort();
    expect(idKeys).toEqual(enKeys);
    expect(idKeys.length).toBeGreaterThan(40);
    for (const key of idKeys) {
      expect(key.startsWith('trasher.')).toBe(true);
      expect([key, mod.id[key].trim().length > 0]).toEqual([key, true]);
      expect([key, mod.en[key].trim().length > 0]).toEqual([key, true]);
    }
  });

  it('placeholder {x} sama di id dan en untuk tiap kunci', () => {
    const params = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of Object.keys(mod.id)) {
      expect([key, params(mod.id[key])]).toEqual([key, params(mod.en[key])]);
    }
  });

  it('menyebut teks wajib: PAT belum ada, HAPUS, dan dua mode', () => {
    expect(DICT.id['trasher.pat.missing']).toBe('PAT Jira belum ada. Tambahkan di halaman Profil.');
    expect(DICT.id['trasher.epic.label']).toBe('Link Jira Xray Epic');
    expect(DICT.id['trasher.mode.testsOnly']).toBe('Hapus Test saja');
    expect(DICT.id['trasher.mode.testsAndSet']).toBe('Hapus Test + Test Set');
    expect(DICT.id['trasher.running.stop']).toBe('Hentikan');
    expect(DICT.id['trasher.result.retry']).toBe('Ulangi yang gagal');
  });
});
