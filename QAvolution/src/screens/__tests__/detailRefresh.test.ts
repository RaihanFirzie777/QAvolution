// Phase 13 task 117.3 (Requirement 119): tarik-untuk-segarkan di Detail Project. Tes sumber.
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../i18n/locales';
import { interpolate } from '../../i18n/I18nProvider';
import { translateMessage } from '../../i18n/messages';

const SRC = path.resolve(__dirname, '..', '..');
const read = (p: string) => fs.readFileSync(path.join(SRC, p), 'utf8');
const detail = read('screens/ProjectDetailScreen.tsx');
const count = (src: string, needle: string) => src.split(needle).length - 1;

/** Isi fungsi onPullRefresh. */
const handler = detail.slice(detail.indexOf('const onPullRefresh = async'), detail.indexOf('const cancelDeleteRequestNow'));
/** Blok <Content {...coachScroll} ... > utama. */
const mainStart = detail.indexOf('<Content\n        {...coachScroll}');
const mainContent = detail.slice(mainStart, detail.indexOf('>\n', detail.indexOf('progressBackgroundColor', mainStart)) + 1);
/** Blok if (!project) { ... } */
const notFound = detail.slice(detail.indexOf('if (!project) {'), mainStart);

describe('ProjectDetailScreen: RefreshControl (Requirement 119.1, 119.2)', () => {
  it('mengimpor RefreshControl dan pullRefreshResult', () => {
    expect(detail).toMatch(/import \{[^}]*\bRefreshControl\b[^}]*\} from 'react-native'/);
    expect(detail).toContain("import { pullRefreshResult } from '../utils/detailRefresh'");
  });

  it('Content utama memasang RefreshControl bertema tanpa literal warna', () => {
    expect(mainStart).toBeGreaterThan(0);
    expect(mainContent).toContain('{...coachScroll}');
    expect(mainContent).toContain('refreshControl={');
    expect(mainContent).toContain('<RefreshControl');
    expect(mainContent).toContain('refreshing={refreshing}');
    expect(mainContent).toContain('colors={[c.brand]}');
    expect(mainContent).toContain('tintColor={c.brand}');
    expect(mainContent).toContain('progressBackgroundColor={c.surface}');
  });

  it('hanya satu RefreshControl; layar tidak ditemukan tanpa RefreshControl', () => {
    expect(count(detail, '<RefreshControl')).toBe(1);
    expect(notFound).toContain('<Content>');
    expect(notFound).not.toContain('RefreshControl');
  });

  it('tanpa hex, rgba, atau Alert.alert', () => {
    expect(detail).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(detail).not.toContain('rgba(');
    expect(detail).not.toContain('Alert.alert');
  });

  it('Layar_Pengujian tidak punya tarik-segarkan', () => {
    const run = read('screens/scenario/ScenarioRunScreen.tsx');
    expect(run).not.toContain('RefreshControl');
    expect(run).not.toContain('refreshControl');
  });
});

describe('ProjectDetailScreen: handler tarik-segarkan (Requirement 119.3, 119.4, 119.8 sampai 119.10)', () => {
  it('menjalankan tiga sumber bersamaan lewat Promise.all', () => {
    const all = handler.slice(handler.indexOf('Promise.all('));
    expect(handler).toContain('Promise.all(');
    expect(all).toContain('sync.refreshNow()');
    expect(all).toContain('collab.refreshNow()');
    expect(all).toContain('inbox.refresh()');
  });

  it('menjaga konkurensi: return awal, set sebelum await, reset di finally', () => {
    const guard = handler.indexOf('if (refreshingRef.current) return;');
    const set = handler.indexOf('refreshingRef.current = true');
    const all = handler.indexOf('Promise.all(');
    const fin = handler.indexOf('finally');
    const reset = handler.indexOf('refreshingRef.current = false');
    expect(guard).toBeGreaterThan(-1);
    expect(set).toBeGreaterThan(guard);
    expect(all).toBeGreaterThan(set);
    expect(fin).toBeGreaterThan(all);
    expect(reset).toBeGreaterThan(fin);
  });

  it('snackbar memakai kunci yang tepat dan tm() untuk pesan; dijaga mountedRef', () => {
    expect(handler).toContain("t('ws.detail.refreshDone')");
    expect(handler).toContain("t('ws.detail.refreshFailed', { message: tm(");
    const guard = handler.indexOf('if (!mountedRef.current) return;');
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(handler.indexOf('snackbar.show('));
    expect(handler).toMatch(/if \(mountedRef\.current\) setRefreshing\(false\)/);
  });

  it('semua hook dipanggil sebelum return bersyarat (Requirement 119.12)', () => {
    const preview = detail.indexOf('if (previewOpen) {');
    const missing = detail.indexOf('if (!project) {');
    const hooks = [
      detail.indexOf('const [refreshing, setRefreshing] = useState(false)'),
      detail.indexOf('const collab = useCollaboratorRefresh(projectId, session)'),
      detail.indexOf('useSharedSync('),
    ];
    hooks.forEach((i) => {
      expect(i).toBeGreaterThan(-1);
      expect(i).toBeLessThan(preview);
      expect(i).toBeLessThan(missing);
    });
  });
});

describe('hook refreshNow (Requirement 119.5, 119.6, 119.13)', () => {
  it('useSharedSync mengembalikan refreshNow dan tetap punya checkNow', () => {
    const src = read('hooks/useSharedSync.ts');
    expect(src).toMatch(/refreshNow: \(\) => Promise<SyncOutcome \| null>/);
    expect(src).toMatch(/return \{[\s\S]*checkNow,\s*refreshNow,/);
    expect(src).toContain('checkNow');
  });

  it('useCollaboratorRefresh mengembalikan refreshNow tanpa timer', () => {
    const src = read('hooks/useCollaboratorRefresh.ts');
    expect(src).toContain('return { refreshNow }');
    expect(src).not.toMatch(/setInterval|setTimeout|createSyncScheduler/);
  });
});

describe('i18n tarik-segarkan (Requirement 119.8, 119.9, 119.11)', () => {
  it('teks id dan en sesuai spesifikasi dengan placeholder {message}', () => {
    expect(DICT.id['ws.detail.refreshDone']).toBe('Diperbarui');
    expect(DICT.en['ws.detail.refreshDone']).toBe('Updated');
    expect(DICT.id['ws.detail.refreshFailed']).toBe('Gagal memperbarui: {message}');
    expect(DICT.en['ws.detail.refreshFailed']).toBe('Could not refresh: {message}');
  });

  it('kedua kunci dipakai di layar dan set kunci ws.detail. id sama dengan en', () => {
    expect(detail).toContain("'ws.detail.refreshDone'");
    expect(detail).toContain("'ws.detail.refreshFailed'");
    const keys = (l: 'id' | 'en') => Object.keys(DICT[l]).filter((k) => k.startsWith('ws.detail.')).sort();
    expect(keys('id')).toEqual(keys('en'));
  });

  it('pesan gagal terformat lewat translateMessage dan interpolate', () => {
    const source = 'Tidak dapat terhubung ke Confluence. Periksa koneksi/VPN';
    expect(interpolate(DICT.id['ws.detail.refreshFailed'], { message: source })).toBe(
      'Gagal memperbarui: Tidak dapat terhubung ke Confluence. Periksa koneksi/VPN',
    );
    expect(interpolate(DICT.en['ws.detail.refreshFailed'], { message: translateMessage(source) })).toBe(
      'Could not refresh: Cannot reach Confluence. Check your connection/VPN',
    );
  });
});
