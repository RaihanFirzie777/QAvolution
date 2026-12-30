// Phase 11 Part 2 task 23.2 (Requirement 15.1, 15.2, 15.3, 15.4, 15.6, 15.7): UI hapus project bersama.
// Tes berbasis sumber (tanpa merender React Native) dan kunci locale.
// Validates: Requirements 15.1, 15.3, 15.4, 15.6
import * as fs from 'fs';
import * as path from 'path';

import { DICT } from '../../i18n/locales';
import collabDelete from '../../i18n/locales/collabDelete';

const SRC = path.resolve(__dirname, '..', '..');
const read = (...parts: string[]): string => fs.readFileSync(path.join(SRC, ...parts), 'utf8');
/** Sumber tanpa baris komentar (komentar boleh menyebut Alert.alert). */
const codeOf = (source: string): string =>
  source
    .split('\n')
    .filter((line) => !line.trim().startsWith('//') && !line.trim().startsWith('*') && !line.trim().startsWith('/*'))
    .join('\n');

const detail = read('screens', 'ProjectDetailScreen.tsx');
const tabs = read('navigation', 'MainTabNavigator.tsx');
const banner = read('components', 'DeleteRequestBanner.tsx');
const card = read('components', 'DeleteRequestCard.tsx');
const dialogs = read('components', 'DeleteFlowDialogs.tsx');
const inboxHook = read('hooks', 'useCollabInbox.ts');
const runnerHook = read('hooks', 'useSharedDeletion.ts');
const editor = read('screens', 'scenario', 'ScenarioEditorScreen.tsx');

describe('ProjectDetailScreen: pilihan hapus (Requirement 15.1)', () => {
  it('memakai ChoiceDialog dengan dua pilihan dan Batal', () => {
    expect(detail).toMatch(/import ChoiceDialog from/);
    expect(detail).toMatch(/<ChoiceDialog\s/);
    expect(detail).toMatch(/label: t\('cdel\.choice\.local'\)/);
    expect(detail).toMatch(/label: t\('cdel\.choice\.all'\)/);
    expect(detail).toMatch(/cancelLabel=\{t\('common\.cancel'\)\}/);
  });

  it('"Hapus di workspace saya saja" memakai jalur hapus lokal yang ada (HapusDialog)', () => {
    const local = detail.slice(detail.indexOf("label: t('cdel.choice.local')"), detail.indexOf("label: t('cdel.choice.all')"));
    expect(local).toMatch(/setPendingDelete\(\{ projectId, title: project\.title, runCount: runs\.length \}\)/);
    expect(local).not.toMatch(/runner\./);
    expect(detail).toMatch(/<HapusDialog/);
    expect(detail).toMatch(/deleteScenarioProject\(pendingDelete\.projectId\)/);
  });

  it('"Hapus semua" menjalankan alur bersama (runner.start) dan tidak membuat permintaan kedua bila sudah ada yang aktif', () => {
    const all = detail.slice(detail.indexOf("label: t('cdel.choice.all')"), detail.indexOf('cancelLabel={t(\'common.cancel\')}'));
    expect(all).toMatch(/variant: 'danger'/);
    expect(all).toMatch(/deleteRequestActive/);
    expect(all).toMatch(/cdel\.snack\.existing/);
    expect(all).toMatch(/runner\.start\(projectId\)/);
  });

  it('pilihan hanya untuk project Approved yang punya SC Page; Draft dan Completed tetap HapusDialog', () => {
    expect(detail).toMatch(
      /const sharedDeletable = project\.status === 'Approved' && \(project\.scPage\?\.pageId \?\? ''\)\.trim\(\) !== ''/,
    );
    expect(detail).toMatch(
      /sharedDeletable\s*\? setChoiceOpen\(true\)\s*: setPendingDelete\(\{ projectId, title: project\.title, runCount: runs\.length \}\)/,
    );
  });

  it('memasang kartu status permintaan, dialog alur, dan tidak memakai Alert.alert untuk hapus', () => {
    expect(detail).toMatch(/<DeleteRequestCard/);
    expect(detail).toMatch(/inbox\.cancelRequest\(projectId\)/);
    expect(detail).toMatch(/<DeleteFlowDialogs runner=\{runner\} \/>/);
    for (const file of [banner, card, dialogs, runnerHook, inboxHook]) expect(codeOf(file)).not.toMatch(/Alert\.alert/);
  });

  // Phase 13 Draft Redesign: editor kini memakai ChoiceDialog untuk selisih TC saat approve (sc.review.diff.*), bukan
  // untuk hapus. Hapus Draft tetap HapusDialog tanpa pilihan hapus bersama.
  it('alur Draft di ScenarioEditorScreen tidak berubah (tanpa pilihan hapus bersama)', () => {
    expect(editor).toMatch(/import HapusDialog from/);
    expect(editor).not.toMatch(/cdel\./);
    expect(editor.match(/<ChoiceDialog/g)).toHaveLength(1);
    expect(editor).toMatch(/<ChoiceDialog\s+visible=\{approve\.review !== null\}\s+title=\{t\('sc\.review\.diff\.title'\)\}/);
  });
});

describe('MainTabNavigator memasang kotak masuk dan banner (Requirement 15.3)', () => {
  it('memanggil useCollabInbox dengan session dan tab aktif, dan membagikannya lewat context', () => {
    expect(tabs).toMatch(/useCollabInbox\(session, tab\)/);
    expect(tabs).toMatch(/<CollabInboxContext\.Provider value=\{collabInbox\}>/);
  });

  it('memasang DeleteRequestBanner di atas tab bar, tidak menutupnya, dan menghormati tur coachmark', () => {
    expect(tabs).toMatch(/<DeleteRequestBanner/);
    expect(tabs.indexOf('<DeleteRequestBanner')).toBeLessThan(tabs.indexOf('<MainTabBar'));
    expect(tabs).toMatch(/visible=\{!flow && !loading && coachActive === null\}/);
    expect(tabs).toMatch(/blockedRef\.current = flow !== null \|\| logoutOpen \|\| viewingProjectId !== null \|\| bannerShown/);
  });
});

describe('hook dan banner', () => {
  it('hook memakai penjadwal 30 detik, AppState, dan pemicu tab Dashboard atau Workspace', () => {
    expect(inboxHook).toMatch(/createSyncScheduler\(/);
    expect(inboxHook).toMatch(/AppState\.addEventListener\('change'/);
    expect(inboxHook).toMatch(/CHECK_TABS[^=]*= \['dashboard', 'workspace'\]/);
    expect(inboxHook).toMatch(/schedulerRef\.current\?\.checkNow\(\)/);
    expect(inboxHook).toMatch(/scheduler\.stop\(\)/);
  });

  it('banner memuat aksi Setujui, Tolak, hapus sekarang, OK, dan salinan lokal; dialog modal terdaftar di OverlayStack', () => {
    for (const key of [
      'cdel.banner.approve',
      'cdel.banner.reject',
      'cdel.banner.readyAction',
      'cdel.banner.ok',
      'cdel.banner.deleteLocal',
      'cdel.banner.later',
      'cdel.ready.title',
    ]) {
      expect(banner).toContain(`'${key}'`);
    }
    expect(banner).toMatch(/useBackClosable\(confirmFor !== null/);
    expect(banner).toMatch(/inbox\.decide\(item, decision\)/);
    expect(banner).toMatch(/runner\.execute\(pending\.projectId\)/);
    expect(banner).toMatch(/tone="danger"/);
  });

  it('galat jaringan atau PAT tidak ditampilkan oleh hook (tanpa snackbar atau dialog)', () => {
    expect(codeOf(inboxHook)).not.toMatch(/snackbar|useSnackbar|Alert/i);
  });
});

describe('kunci locale cdel', () => {
  const keysOf = (lang: 'id' | 'en') => Object.keys(collabDelete[lang]).sort();

  it('id dan en memiliki kunci identik, semuanya berprefix cdel. dan tidak kosong', () => {
    expect(keysOf('id')).toEqual(keysOf('en'));
    expect(keysOf('id').length).toBeGreaterThan(50);
    for (const key of keysOf('id')) {
      expect(key.startsWith('cdel.')).toBe(true);
      expect(DICT.id[key]?.trim()).toBeTruthy();
      expect(DICT.en[key]?.trim()).toBeTruthy();
    }
  });

  it('placeholder {param} sama di id dan en', () => {
    const params = (s: string) => (s.match(/\{[a-zA-Z]+\}/g) ?? []).sort().join(',');
    for (const key of keysOf('id')) expect(params(collabDelete.id[key as never])).toBe(params(collabDelete.en[key as never]));
  });

  it('semua kunci cdel yang dipakai kode ada', () => {
    const used = new Set<string>();
    for (const file of [detail, banner, card, dialogs, runnerHook, read('store', 'collabDelete.ts')]) {
      for (const m of file.matchAll(/'(cdel\.[A-Za-z.]+)'/g)) used.add(m[1]);
    }
    // Kunci dinamis: cdel.fail.stage.<stage>, cdel.report.testSet.<status>, cdel.report.page.<status>.
    for (const s of ['tests', 'testSet', 'page']) used.add(`cdel.fail.stage.${s}`);
    for (const s of ['deleted', 'notFound', 'skipped', 'failed', 'none']) used.add(`cdel.report.testSet.${s}`);
    for (const s of ['deleted', 'notFound', 'skipped', 'failed']) used.add(`cdel.report.page.${s}`);
    expect(used.size).toBeGreaterThan(30);
    for (const key of used) {
      expect(DICT.id[key]).toBeTruthy();
      expect(DICT.en[key]).toBeTruthy();
    }
  });

  it('teks id sesuai spesifikasi', () => {
    expect(DICT.id['cdel.choice.local']).toBe('Hapus di workspace saya saja');
    expect(DICT.id['cdel.choice.all']).toBe('Hapus semua (Test, Test Set, SC Page)');
    expect(DICT.id['cdel.card.pending']).toBe('Menunggu persetujuan ({n} dari {m})');
    expect(DICT.id['cdel.card.cancel']).toBe('Batalkan permintaan');
    expect(DICT.id['cdel.banner.approval']).toBe('{name} mengajukan hapus project {title}');
    expect(DICT.id['cdel.banner.rejected']).toBe('{name} menolak penghapusan project {title}');
    expect(DICT.id['cdel.banner.deleted']).toBe('Project {title} dihapus oleh {name}');
    expect(DICT.id['cdel.ready.title']).toBe('Semua setuju, hapus sekarang?');
    expect(DICT.id['cdel.banner.deleteLocal']).toBe('Hapus salinan lokal');
  });

  it('jumlah kunci id sama dengan en di seluruh kamus', () => {
    expect(Object.keys(DICT.id).length).toBe(Object.keys(DICT.en).length);
  });
});
