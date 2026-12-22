// Phase 11 Part 3 findings, Task 4: tabel 3 project terbaru di bagian "Scenario Projects" Dashboard.
// Layar tidak dirender (tanpa react-native-testing-library): logika murni diuji langsung, tampilan lewat sumber.
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../i18n/locales';
import { RECENT_PROJECTS_LIMIT } from '../../store/projectActivity';
import { formatLastActivity } from '../../utils/lastActivityLabel';
import { recentOpenTarget } from '../../utils/recentProjectOpen';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const dash = read('screens/DashboardScreen.tsx');
const table = read('components/RecentProjectsTable.tsx');
const nav = read('navigation/MainTabNavigator.tsx');

describe('recentOpenTarget', () => {
  it('Draft ke editor, Approved ke run, Completed ke detail', () => {
    expect(recentOpenTarget('Draft')).toBe('editor');
    expect(recentOpenTarget('Approved')).toBe('run');
    expect(recentOpenTarget('Completed')).toBe('detail');
  });
});

describe('formatLastActivity', () => {
  it('memisahkan tanggal dan jam', () => {
    const label = formatLastActivity('2025-01-05T14:30:00.000Z', 'id');
    expect(label.date).toMatch(/2025/);
    expect(label.time).toMatch(/\d{2}[.:]\d{2}/);
  });

  it('stempel tidak terbaca dikembalikan apa adanya dengan jam kosong', () => {
    expect(formatLastActivity('bukan tanggal', 'en')).toEqual({ date: 'bukan tanggal', time: '' });
  });
});

describe('RecentProjectsTable (berbasis sumber)', () => {
  it('tinggi mengikuti isi: tanpa tinggi tetap, tiap baris punya padding, paling banyak RECENT_PROJECTS_LIMIT baris', () => {
    expect(RECENT_PROJECTS_LIMIT).toBe(3);
    expect(table).toMatch(/rows\.slice\(0, RECENT_PROJECTS_LIMIT\)/);
    // Tidak ada tinggi tetap pada baris, isi, atau area kosong; ruang kosong tidak disisakan.
    expect(table).not.toMatch(/\bheight:/);
    expect(table).not.toMatch(/RECENT_ROW_HEIGHT|RECENT_HEAD_HEIGHT/);
    expect(table).toMatch(/paddingVertical: RECENT_ROW_PADDING/);
    const padding = Number(/RECENT_ROW_PADDING = (\d+)/.exec(table)?.[1]);
    expect(padding).toBeGreaterThanOrEqual(12);
  });

  it('belum ada project: pesan kosong tampil di dalam tabel dengan padding, tanpa baris', () => {
    expect(table).toMatch(/shown\.length === 0 \?/);
    expect(table).toMatch(/empty: \{[^}]*paddingVertical: \d+/);
    expect(table).toMatch(/\{emptyText\}/);
  });

  it('tiga kolom Judul, Status, Terakhir diakses tanpa scroll horizontal', () => {
    for (const key of ['dash.recent.colTitle', 'dash.recent.colStatus', 'dash.recent.colLast']) {
      expect(table).toContain(`t('${key}')`);
    }
    expect(table).not.toMatch(/<ScrollView|import \{[^}]*ScrollView/);
    expect(table).not.toMatch(/\shorizontal(\s|=|>)/); // prop JSX; komentar "scroll horizontal." tidak ikut cocok
  });

  it('status memakai pemetaan dan label yang sama dengan Workspace', () => {
    expect(table).toMatch(/statusGroup\(project\.status\)/);
    expect(table).toMatch(/t\(`ws\.status\.\$\{group\}`\)/);
  });

  it('baris memakai lastActivityAt dengan cadangan createdAt dan memanggil onOpen', () => {
    expect(table).toMatch(/project\.lastActivityAt \?\? project\.createdAt/);
    expect(table).toMatch(/onPress=\{\(\) => onOpen\(project\)\}/);
  });
});

describe('DashboardScreen: bagian Scenario Projects (berbasis sumber)', () => {
  it('"My Scenarios" digabung: tidak ada lagi bagian, target, atau kunci lama', () => {
    expect(dash).not.toContain('dash.myScenarios');
    expect(dash).not.toMatch(/projectsForResume/);
    expect(dash).not.toMatch(/resumable/);
    for (const lang of ['id', 'en'] as const) expect(DICT[lang]['dash.myScenarios']).toBeUndefined();
  });

  it('tabel memakai recentProjects produk aktif di dalam CoachTarget dash.recent', () => {
    expect(dash).toMatch(/activeProduct \? recentProjects\(state, activeProduct\.id\) : \[\]/);
    expect(dash).toContain('<CoachTarget id="dash.recent">');
    expect(dash).toContain('<RecentProjectsTable');
  });

  it('keadaan kosong: pesan berbeda tanpa produk aktif dan tanpa project', () => {
    expect(dash).toMatch(/activeProduct \? t\('dash\.recent\.empty'\) : t\('dash\.recent\.noProduct'\)/);
  });

  it('tujuan baris: Draft ke editor, Approved ke run lewat onResumeScenario, Completed ke detail', () => {
    expect(dash).toMatch(/recentOpenTarget\(project\.status\)/);
    expect(dash).toMatch(/if \(target === 'detail'\) onOpenProjectDetail\?\.\(project\.id\);/);
    expect(dash).toMatch(/else onResumeScenario\?\.\(project\.id, target\);/);
  });

  it('tautan ke Workspace selalu tampil, di dalam CoachTarget dash.viewAll', () => {
    expect(dash).toContain('<CoachTarget id="dash.viewAll">');
    expect(dash).toMatch(/onPress=\{\(\) => onOpenWorkspace\?\.\(\)\}/);
    expect(dash).toMatch(/accessibilityRole="link"/);
    // Tautan tidak bergantung pada ada atau tidaknya project/produk aktif.
    const link = dash.indexOf('<CoachTarget id="dash.viewAll">');
    const before = dash.slice(Math.max(0, link - 400), link);
    expect(before).not.toMatch(/activeProduct &&|recent\.length/);
  });

  it('tautan "Lihat semua di Workspace" tanpa underline, tetap berwarna brand', () => {
    expect(dash).not.toMatch(/textDecorationLine/);
    const link = dash.slice(dash.indexOf('<CoachTarget id="dash.viewAll">'));
    expect(link).toMatch(/color: c\.brand/);
  });

  it('prop baru onOpenProjectDetail dan onOpenWorkspace', () => {
    expect(dash).toMatch(/onOpenProjectDetail\?: \(projectId: string\) => void;/);
    expect(dash).toMatch(/onOpenWorkspace\?: \(\) => void;/);
  });
});

describe('MainTabNavigator: handler tabel Dashboard (berbasis sumber)', () => {
  it('Completed membuka Detail project di tab Workspace', () => {
    expect(nav).toMatch(/onOpenProjectDetail=\{\(projectId\) => \{\s*setTab\('workspace'\);\s*setViewingProjectId\(projectId\);\s*openProject\(projectId\);/);
  });

  it('tautan membuka daftar Workspace dan menutup detail yang masih terbuka', () => {
    expect(nav).toMatch(/onOpenWorkspace=\{\(\) => \{\s*setViewingProjectId\(null\);\s*setTab\('workspace'\);/);
  });
});

describe('teks tabel (id dan en)', () => {
  const keys = [
    'dash.recent.colTitle',
    'dash.recent.colStatus',
    'dash.recent.colLast',
    'dash.recent.rowLabel',
    'dash.recent.empty',
    'dash.recent.noProduct',
    'dash.viewAll',
  ];
  it('kunci ada di kedua bahasa dan tidak kosong', () => {
    for (const lang of ['id', 'en'] as const) {
      for (const key of keys) expect((DICT[lang][key] ?? '').trim()).not.toBe('');
    }
  });
  it('kunci dash.* id dan en identik', () => {
    const only = (l: 'id' | 'en') => Object.keys(DICT[l]).filter((k) => k.startsWith('dash.')).sort();
    expect(only('id')).toEqual(only('en'));
  });
  it('label baris menyertakan judul, status, dan tanggal di kedua bahasa', () => {
    for (const lang of ['id', 'en'] as const) {
      const text = DICT[lang]['dash.recent.rowLabel'];
      for (const v of ['{title}', '{status}', '{date}']) expect(text).toContain(v);
    }
  });
  it('pesan kosong menyebut + New Project dan memilih produk', () => {
    expect(DICT.id['dash.recent.empty']).toContain('+ New Project');
    expect(DICT.en['dash.recent.empty']).toContain('+ New Project');
  });
});
