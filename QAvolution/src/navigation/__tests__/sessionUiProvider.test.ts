// Phase 12 Enhancement 2 (task 64.6): tes sumber SessionUiProvider dan pemasangannya di MainTabNavigator.
// Provider tidak dirender di Jest, jadi tes memeriksa isi berkas.
// **Validates: Requirements 66.2, 66.3, 66.4, 66.5, 66.11, 66.12**
import * as fs from 'fs';
import * as path from 'path';

const NAV = path.resolve(__dirname, '..');
const read = (name: string) => fs.readFileSync(path.join(NAV, name), 'utf8').replace(/\r\n/g, '\n');

describe('SessionUiProvider (navigation/SessionUiState.tsx)', () => {
  const src = read('SessionUiState.tsx');

  it('Context dimulai dari null dan hook melempar Error yang menyebut SessionUiProvider (Requirement 66.4)', () => {
    expect(src).toContain('createContext<SessionUiValue | null>(null)');
    const thrown = src.match(/throw new Error\('([^']*)'\)/);
    expect(thrown).not.toBeNull();
    expect(thrown![1]).toContain('SessionUiProvider');
    expect(src).toContain('if (value === null) throw new Error(');
  });

  it('state dimulai dari INITIAL_SESSION_UI (Requirement 66.1)', () => {
    expect(src).toContain('useState<SessionUiState>(INITIAL_SESSION_UI)');
  });

  it('Sanitasi_Produk dilewati selama store memuat dan berjalan saat project atau Produk_Aktif berubah (Requirement 66.12)', () => {
    const guard = src.indexOf('if (loading) return;');
    const sanitize = src.indexOf('sanitizeForProduct(s, state.projects, state.activeProductId)');
    expect(guard).toBeGreaterThan(-1);
    expect(sanitize).toBeGreaterThan(guard);
    expect(src).toContain('[loading, state.projects, state.activeProductId]');
  });

  it('kelima setter memakai patchSessionUi dan setWorkspaceFilter menerima fungsi pembaru (Requirement 66.3, 66.5)', () => {
    expect(src.match(/patchSessionUi\(/g)?.length).toBe(5);
    for (const field of ['defectFilters', 'defectSearch', 'workspaceFilter', 'workspacePage', 'workspacePageSize']) {
      expect([field, src.includes(`patchSessionUi(s, '${field}', `)]).toEqual([field, true]);
    }
    for (const setter of [
      'setDefectFilters',
      'setDefectSearch',
      'setWorkspaceFilter',
      'setWorkspacePage',
      'setWorkspacePageSize',
    ]) {
      expect([setter, src.includes(`${setter}: (next`)]).toEqual([setter, true]);
    }
    expect(src).toContain("typeof next === 'function'");
  });

  it('hanya di memori: tanpa AsyncStorage, SecureStore, maupun Alert.alert (Requirement 66.11)', () => {
    expect(src).not.toContain('AsyncStorage');
    expect(src).not.toContain('SecureStore');
    expect(src).not.toContain('Alert.alert');
  });
});

describe('MainTabNavigator memasang SessionUiProvider (Requirement 66.2)', () => {
  const nav = read('MainTabNavigator.tsx');

  it('SessionUiProvider di dalam CoachmarkProvider dan membungkus MainTabContent', () => {
    const pos = ['<CoachmarkProvider>', '<SessionUiProvider>', '<MainTabContent', '</SessionUiProvider>', '</CoachmarkProvider>'].map(
      (s) => nav.indexOf(s),
    );
    for (const p of pos) expect(p).toBeGreaterThan(-1);
    expect(pos).toEqual([...pos].sort((a, b) => a - b));
    expect(nav).toContain("import { SessionUiProvider } from './SessionUiState';");
  });
});
