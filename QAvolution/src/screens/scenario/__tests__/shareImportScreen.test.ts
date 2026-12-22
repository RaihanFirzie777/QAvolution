// Phase 11 task 11.1: layar Import dari Link, tombol Dashboard, dan langkah ScenarioFlow. Tes berbasis sumber.
// Validates: Requirements 8.1, 8.2, 8.5, 8.6, 8.8
import * as fs from 'fs';
import * as path from 'path';

import { COACH_STEPS_BY_MENU, DASHBOARD_MENU_TOUR } from '../../../constants/coachSteps';
import { DICT } from '../../../i18n/locales';

const src = path.resolve(__dirname, '..', '..', '..');
const read = (...parts: string[]): string => fs.readFileSync(path.resolve(src, ...parts), 'utf8');

const screen = read('screens', 'scenario', 'ScenarioShareImportScreen.tsx');
const flow = read('screens', 'scenario', 'ScenarioFlow.tsx');
const dashboard = read('screens', 'DashboardScreen.tsx');
const tabs = read('navigation', 'MainTabNavigator.tsx');
const store = read('store', 'StoreProvider.tsx');

// Part 3b task 31.1: tombol lama "Collab - Import From SC Page" diganti item Menu_New_Project Collab dan Restore.
describe('Dashboard: item menu Collab - Join Project dan Restore From SC Page (Creator)', () => {
  it('judul layar per mode identik di id dan en; kunci tombol lama dash.importLink dihapus', () => {
    for (const lang of ['id', 'en'] as const) {
      expect(DICT[lang]['dash.importLink']).toBeUndefined();
      expect(DICT[lang]['sc.shareImport.title']).toBe('Collab - Join Project');
      expect(DICT[lang]['sc.shareImport.restoreTitle']).toBe('Restore From SC Page (Creator)');
      expect(DICT[lang]['sc.shareImport.restoreIntro']).toBeTruthy();
    }
    expect(screen).toMatch(/<AppBar\s+title=\{t\(mode === 'restore' \? 'sc\.shareImport\.restoreTitle' : 'sc\.shareImport\.title'\)\}/);
  });

  it('item menu memicu callback flow dengan mode collab atau restore', () => {
    expect(dashboard).toMatch(/onStartShareImport\?: \(mode: 'collab' \| 'restore'\) => void/);
    expect(dashboard).toMatch(/onShareImport: \(mode\) => onStartShareImport\?\.\(mode\)/);
    expect(dashboard).not.toMatch(/t\('dash\.importLink'\)/);
  });

  it('Dashboard: tombol New Project dan item menunya punya CoachTarget sendiri (task 32.1)', () => {
    expect(dashboard).toContain('<CoachTarget id="dash.newProject">');
    expect(dashboard).not.toMatch(/dash\.(createManual|generate|collabImport)/);
  });

  it('tur Dashboard berhenti di tombol New Project; item menu dijelaskan tur mini yang berjalan saat tombol diketuk', () => {
    expect(COACH_STEPS_BY_MENU.dashboard.map((s) => s.targetId)).toEqual([
      'dash.product',
      'dash.newProject',
      'dash.recent',
      'dash.viewAll',
      'dash.sprint',
    ]);
    expect(DASHBOARD_MENU_TOUR.map((s) => s.targetId)).toEqual([
      'dash.menuManual',
      'dash.menuGenerate',
      'dash.menuCollab',
      'dash.menuRestore',
    ]);
  });

  it('MainTabNavigator membuka flow step shareImport (collab) atau restoreImport (restore)', () => {
    expect(tabs).toMatch(
      /onStartShareImport=\{\(mode\) =>\s*changeFlow\(\{ step: mode === 'restore' \? 'restoreImport' : 'shareImport', projectId: null \}\)/,
    );
  });
});

describe('ScenarioFlow langkah shareImport', () => {
  it('tipe step, layar, dan back Android', () => {
    expect(flow).toMatch(/ScenarioStep = [^;]*'shareImport'/);
    expect(flow).toMatch(/import ScenarioShareImportScreen from '\.\/ScenarioShareImportScreen'/);
    expect(flow).toMatch(/ScenarioStep = [^;]*'restoreImport'/);
    expect(flow).toMatch(/if \(step === 'shareImport' \|\| step === 'restoreImport'\) \{[\s\S]*?<ScenarioShareImportScreen/);
    expect(flow).toMatch(/mode=\{step === 'restoreImport' \? 'restore' : 'collab'\}/);
    expect(flow).toMatch(/case 'shareImport':\s*case 'restoreImport':/);
    // Dirender sebelum pemeriksaan project, karena langkah ini belum punya projectId.
    expect(flow.indexOf("step === 'shareImport'")).toBeLessThan(flow.indexOf('<MissingProject onClose'));
  });

  it('setelah import project baru dibuka di testing (run), project yang sudah ada dibuka sesuai statusnya', () => {
    expect(flow).toMatch(/onChange\(\{ step: 'run', projectId: openedId, from: 'dashboard' \}\)/);
    expect(flow).toMatch(/opened\?\.status === 'Draft'\) onChange\(\{ step: 'editor'/);
    expect(flow).toMatch(/opened\?\.status === 'Completed'\) onOpenProject\(openedId\)/);
  });
});

describe('ScenarioShareImportScreen per mode (task 30.2)', () => {
  it('prop mode diteruskan ke previewSharedLink; kolom kode hanya di mode collab', () => {
    expect(screen).toMatch(/mode: ShareImportMode;/);
    expect(screen).toMatch(/\n\s+code,\n\s+mode,\n\s+\);/);
    expect(screen).toMatch(/showCodeField = mode === 'collab' && needsCode/);
  });

  it('asCreator hanya pada mode restore', () => {
    expect(screen).toMatch(/mode === 'restore' && preview\.isCreator && \{ asCreator: true/);
  });

  it('DeleteLockStep memuat restoreImport', () => {
    expect(read('store', 'deletion.ts')).toMatch(/DeleteLockStep = [^;]*'restoreImport'/);
  });
});

describe('ScenarioShareImportScreen', () => {
  it('field link, tombol Tempel dari clipboard, dan Baca halaman', () => {
    expect(screen).toMatch(/from 'expo-clipboard'/);
    expect(screen).toMatch(/getStringAsync\(\)/);
    expect(screen).toMatch(/t\('sc\.shareImport\.paste'\)/);
    expect(screen).toMatch(/t\('sc\.shareImport\.read'\)/);
  });

  it('memakai previewSharedLink dengan cek PAT dan readScPageByLink', () => {
    expect(screen).toMatch(/previewSharedLink\(\s*link,/);
    expect(screen).toMatch(/confluenceCredentials\.load\(session\.personalNumber\)/);
    expect(screen).toMatch(/const publishDeps = makePublishDeps\(session, \(\) => undefined\)/);
    expect(screen).toMatch(/readScPageByLink\(url, publishDeps\)/);
  });

  // Requirement 12.4
  it('kode: dibaca dari link, kolom "Kode" 6 digit hanya bila link tanpa kode, diverifikasi lewat verifyShareCode', () => {
    expect(screen).toMatch(/import \{ readPageCreator, readScMeta, verifyShareCode \} from '\.\.\/\.\.\/services\/scCollab'/);
    expect(screen).toMatch(/needsCode && link\.trim\(\) !== '' && readShareInput\(link\)\.code === null/);
    expect(screen).toMatch(/showCodeField \? \(/);
    expect(screen).toMatch(/t\('sc\.shareImport\.codeLabel'\)/);
    expect(screen).toMatch(/maxLength=\{6\}/);
    expect(screen).toMatch(/keyboardType="number-pad"/);
    expect(screen).toMatch(/replace\(\/\\D\/g, ''\)\.slice\(0, 6\)/);
    expect(screen).toMatch(/verify: \(v\) => verifyShareCode\(\{ pageId: v\.pageId, folderUrl: v\.pageUrl, code: v\.code \}, publishDeps\)/);
    // kode ketikan diteruskan sebagai argumen ketiga, mode sebagai argumen keempat
    expect(screen).toMatch(/\},\s*\},\s*code,\s*mode,/);
  });

  it('pratinjau menampilkan pembuat ("Dibagikan oleh <nama> (<PN>)"), dan kode tidak pernah dicatat di log', () => {
    expect(screen).toMatch(/t\('sc\.shareImport\.sharedBy', \{ name: preview\.creator\.name\.trim\(\), pn: preview\.creator\.pn \}\)/);
    expect(screen).toMatch(/t\('sc\.shareImport\.sharedByPn', \{ pn: preview\.creator\.pn \}\)/);
    expect(screen).not.toMatch(/console\./);
  });

  it('pilihan produk bawaan produk aktif, wajib terpilih sebelum Import', () => {
    expect(screen).toMatch(/initialImportProductId\(state\.activeProductId, PRODUCT_APPS\)/);
    expect(screen).toMatch(/PRODUCT_APPS\.map\(/);
    expect(screen).toMatch(/disabled=\{busy \|\| productId === null\}/);
  });

  it('Import: loading dan nonaktif saat berjalan, satu aksi sekaligus, store dipanggil sekali', () => {
    expect(screen).toMatch(/loading=\{busyAction === 'import'\}/);
    expect(screen).toMatch(/runOnce\(busyRef/);
    expect(screen.match(/createProjectFromSharedPage\(/g)).toHaveLength(1);
    expect(screen).toMatch(/onOpened\(created\.projectId, created\.existing\)/);
  });

  it('tidak memanggil createProjectFromSharedPage sebelum pratinjau dan tidak menulis ke Confluence', () => {
    expect(screen).toMatch(/if \(!preview\) return;/);
    expect(screen).not.toMatch(/createScSkeleton|sendTcEvidence|publishRun/);
  });
});

describe('StoreProvider createProjectFromSharedPage', () => {
  it('aksi terdaftar, commit satu kali, dan memakai fungsi store murni', () => {
    expect(store).toMatch(/createProjectFromSharedPage: \(input: SharedProjectInput\) => SharedImportResult/);
    expect(store).toMatch(/createProjectFromSharedPageCommand\(stateRef\.current, input, new Date\(\), takeSeed\(\)\)/);
    const body = store.slice(store.indexOf('const createProjectFromSharedPage = useCallback'));
    const end = body.indexOf('[commit, takeSeed]');
    expect(body.slice(0, end).match(/commit\(/g)).toHaveLength(1);
    // Terdaftar di value dan dependensi useMemo.
    expect(store.match(/^\s+createProjectFromSharedPage,$/gm)).toHaveLength(2);
  });
});

// Phase 11 Part 3 task 27.2 (Requirement 19.1, 19.3 - 19.7): pembuat lewat kode, tanpa jalan "saya pembuat".
describe('layar import: pembuat halaman', () => {
  it('status pembuat hanya dari halaman: tanpa kontrol "saya pembuat", kode diminta setelah baca halaman', () => {
    expect(screen).not.toMatch(/sayaPembuat|iAmCreator|imCreator|isCreator\s*=\s*true/i);
    expect(screen).toMatch(/needsCode/);
    expect(screen).toMatch(/readCreator: \(v\) => readPageCreator\(/);
    expect(screen).toMatch(/asCreator: true/);
    expect(screen).toMatch(/preview\.isCreator &&/);
  });
  it('tanpa penulisan ke Jira atau halaman, tanpa Alert.alert, chip produk membungkus', () => {
    expect(screen).not.toMatch(/Alert\.alert|jiraClient|createPage|updatePageBody/);
    expect(screen).toMatch(/flexWrap: 'wrap'/);
  });
  it('teks pembuat id dan en terpasang', () => {
    for (const k of ['sc.shareImport.createdBy', 'sc.shareImport.youAreCreator', 'sc.shareImport.ownerMark']) {
      expect(DICT.id[k]).toBeTruthy();
      expect(DICT.en[k]).toBeTruthy();
    }
    expect(DICT.en['sc.shareImport.youAreCreator']).toBe('You are the creator of this page. No code is needed.');
    expect(screen).toMatch(/sc\.shareImport\.youAreCreator/);
  });
});
