// Phase 11 Part 3b task 31.1 (Requirement 22): menu "+ New Project" di Dashboard. Tes murni, sumber, dan kamus.
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../i18n/locales';
import { NEW_PROJECT_MENU_ITEMS, runNewProjectMenuItem, toggleMenu } from '../newProjectMenu';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const dash = read('screens/DashboardScreen.tsx');
const nav = read('navigation/MainTabNavigator.tsx');

describe('logika murni menu', () => {
  it('toggleMenu membalik status buka/tutup', () => {
    expect(toggleMenu(false)).toBe(true);
    expect(toggleMenu(true)).toBe(false);
  });

  it('empat item berurutan dengan target coachmark dan kunci label', () => {
    expect(NEW_PROJECT_MENU_ITEMS.map((i) => i.key)).toEqual(['manual', 'generate', 'collab', 'restore']);
    expect(NEW_PROJECT_MENU_ITEMS.map((i) => i.targetId)).toEqual([
      'dash.menuManual',
      'dash.menuGenerate',
      'dash.menuCollab',
      'dash.menuRestore',
    ]);
    for (const i of NEW_PROJECT_MENU_ITEMS) {
      expect(DICT.id[i.labelKey]).toBeTruthy();
      expect(DICT.en[i.labelKey]).toBeTruthy();
    }
  });

  it('setiap item memanggil tepat satu handler yang sesuai', () => {
    const calls: string[] = [];
    const h = {
      onManual: () => calls.push('manual'),
      onGenerate: () => calls.push('generate'),
      onShareImport: (m: 'collab' | 'restore') => calls.push(`share:${m}`),
    };
    for (const i of NEW_PROJECT_MENU_ITEMS) runNewProjectMenuItem(i.key, h);
    expect(calls).toEqual(['manual', 'generate', 'share:collab', 'share:restore']);
  });
});

describe('DashboardScreen sumber', () => {
  it('tombol + New Project dengan panah dibungkus CoachTarget dash.newProject di SectionLabel', () => {
    expect(dash).toContain('<CoachTarget id="dash.newProject">');
    expect(dash).toContain("t('dash.newProject')} \\u25BE");
    expect(dash).toMatch(/<SectionLabel\s+text=\{t\('dash\.scenarioTitle'\)\}\s+right=/);
  });

  it('tiga tombol lama dan CoachTarget-nya tidak ada lagi', () => {
    for (const s of ['dash.createManual', 'dash.collabImport', 'id="dash.generate"', "t('dash.generate')", "t('dash.importLink')", "t('dash.newScenario')"]) {
      expect(dash).not.toContain(s);
    }
  });

  it('dropdown inline (bukan Modal) dengan backdrop, back sistem, dan zIndex di bawah overlay coachmark', () => {
    expect(dash).not.toMatch(/<Modal/);
    expect(dash).toContain('useBackClosable(menuOpen, () => setMenuOpen(false))');
    expect(dash.indexOf('useBackClosable(menuOpen')).toBeLessThan(dash.indexOf('if (selectOpen)'));
    expect(dash).toMatch(/onPress=\{\(\) => setMenuOpen\(false\)\}\s+style=\{\{ position: 'absolute'/);
    expect(dash).toContain('NEW_PROJECT_MENU_ITEMS.map');
    expect(dash).toContain('<CoachTarget key={item.key} id={item.targetId}>');
    const zs = [...dash.matchAll(/zIndex: (\d+)/g)].map((m) => Number(m[1]));
    expect(zs.length).toBeGreaterThan(0);
    for (const z of zs) expect(z).toBeLessThan(9999); // overlay coachmark: zIndex 9999
  });

  it('pilihan menutup menu lalu menjalankan handler; Manual tetap lewat handleStartScenario (pendingStart)', () => {
    expect(dash).toMatch(/setMenuOpen\(false\);\s*runNewProjectMenuItem\(key, \{/);
    expect(dash).toContain('onManual: handleStartScenario');
    expect(dash).toContain('onGenerate: handleGenerate');
    expect(dash).toContain('onShareImport: (mode) => onStartShareImport?.(mode)');
    expect(dash).toMatch(/setPendingStart\(true\);\s*setSelectOpen\(true\);/);
    expect(dash).toContain("onStartShareImport?: (mode: 'collab' | 'restore') => void;");
  });
});

describe('MainTabNavigator dan kamus', () => {
  it("'collab' membuka shareImport dan 'restore' membuka restoreImport", () => {
    expect(nav).toContain("mode === 'restore' ? 'restoreImport' : 'shareImport'");
  });

  it('kunci dash.* id dan en identik dan memuat tombol serta empat item', () => {
    const keys = (l: 'id' | 'en') => Object.keys(DICT[l]).filter((k) => k.startsWith('dash.')).sort();
    expect(keys('id')).toEqual(keys('en'));
    for (const k of ['dash.newProject', 'dash.menuManual', 'dash.menuGenerate', 'dash.menuCollab', 'dash.menuRestore']) {
      expect(keys('id')).toContain(k);
    }
  });

  it('teks help.* tidak lagi menyebut nama tombol lama', () => {
    for (const lang of ['id', 'en'] as const) {
      const help = Object.entries(DICT[lang]).filter(([k]) => k.startsWith('help.'));
      for (const [, v] of help) expect(v).not.toMatch(/Create Project Manual|Generate Project|Collab - Import From SC Page/);
      expect(DICT[lang]['help.collab.2.b']).toContain('+ New Project');
    }
  });
});
