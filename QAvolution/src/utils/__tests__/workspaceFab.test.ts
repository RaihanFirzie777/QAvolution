// Phase 11 Part 4 task 34.1 (Requirement 25, 29.3): FAB Workspace dan pemindahan Doc Trasher dari Profile.
// Tes murni, properti, sumber, dan kamus (pola tes yang ada, tanpa react-native-testing-library).
// Phase 12 task 43.3 (Requirement 34.1 sampai 34.3, 34.9): item ketiga Export PDF, handler onExport, exportOpen.
// **Validates: Requirements 25.1, 25.2, 25.3, 25.4, 25.5, 29.3, 34.1, 34.2, 34.3, 34.9**
import * as fs from 'fs';
import * as path from 'path';
import * as fc from 'fast-check';

import { COACH_SCREEN_STEPS, COACH_STEPS_BY_MENU, COACH_WHATS_NEW_BY_MENU } from '../../constants/coachSteps';
import { DICT, MODULES } from '../../i18n/locales';
import {
  WORKSPACE_FAB_ITEMS,
  WORKSPACE_FAB_TARGET,
  WORKSPACE_FAB_Z,
  isFabVisible,
  runWorkspaceFabItem,
  toggleFabMenu,
  type WorkspaceFabHandlers,
  type WorkspaceFabKey,
} from '../workspaceFab';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const fab = read('components/WorkspaceFab.tsx');
// Phase 12 Part 2 task 55.1: menu inline, back, z-index, dan tur mini pindah ke ActionFab generik; WorkspaceFab
// tinggal pembungkus tipis (item, ikon, kunci i18n, handler).
const actionFab = read('components/ActionFab.tsx');
const ws = read('screens/WorkspaceScreen.tsx');
const profile = read('screens/ProfileScreen.tsx');

describe('logika murni Menu_FAB', () => {
  it('toggleFabMenu membalik status; dua ketukan kembali ke status awal', () => {
    expect(toggleFabMenu(false)).toBe(true);
    expect(toggleFabMenu(true)).toBe(false);
    fc.assert(fc.property(fc.boolean(), (open) => toggleFabMenu(toggleFabMenu(open)) === open));
  });

  it('tiga item berurutan: Doc Trasher, SQA Generate, lalu Export PDF, dengan target coachmark masing-masing (Requirement 34.1)', () => {
    expect(WORKSPACE_FAB_TARGET).toBe('ws.fab');
    expect(WORKSPACE_FAB_ITEMS.map((i) => i.key)).toEqual(['trasher', 'sqa', 'export']);
    expect(WORKSPACE_FAB_ITEMS.map((i) => i.targetId)).toEqual(['ws.fabTrasher', 'ws.fabSqa', 'ws.fabExport']);
    expect(WORKSPACE_FAB_ITEMS[2]).toEqual({
      key: 'export',
      targetId: 'ws.fabExport',
      labelKey: 'ws.fab.export',
      subtitleKey: 'ws.fab.export.subtitle',
      a11yKey: 'ws.fab.export.a11y',
    });
    expect(DICT.id['ws.fab.trasher']).toBe('Doc Trasher');
    expect(DICT.id['ws.fab.sqa']).toBe('SQA Generate');
    expect(DICT.id['ws.fab.export']).toBe('Export PDF');
    expect(DICT.en['ws.fab.export']).toBe('Export PDF');
    for (const i of WORKSPACE_FAB_ITEMS) {
      for (const key of [i.labelKey, i.subtitleKey, i.a11yKey]) {
        expect([key, Boolean(DICT.id[key]), Boolean(DICT.en[key])]).toEqual([key, true, true]);
      }
    }
  });

  it.each<[WorkspaceFabKey, keyof WorkspaceFabHandlers]>([
    ['trasher', 'onTrasher'],
    ['sqa', 'onSqa'],
    ['export', 'onExport'],
  ])('runWorkspaceFabItem(%s) hanya memanggil %s (Requirement 34.2)', (key, handler) => {
    const calls: string[] = [];
    const h: WorkspaceFabHandlers = {
      onTrasher: () => calls.push('onTrasher'),
      onSqa: () => calls.push('onSqa'),
      onExport: () => calls.push('onExport'),
    };
    runWorkspaceFabItem(key, h);
    expect(calls).toEqual([handler]);
  });

  it('setiap urutan pilihan memanggil tepat satu handler yang sesuai per pilihan', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom<WorkspaceFabKey>('trasher', 'sqa', 'export'), { maxLength: 20 }), (keys) => {
        const calls: WorkspaceFabKey[] = [];
        const h = {
          onTrasher: () => calls.push('trasher'),
          onSqa: () => calls.push('sqa'),
          onExport: () => calls.push('export'),
        };
        for (const k of keys) runWorkspaceFabItem(k, h);
        expect(calls).toEqual(keys);
      }),
    );
  });

  it('FAB tampil hanya bila tidak ada sub-layar Workspace yang terbuka: delapan kombinasi (Requirement 34.3)', () => {
    const combos: { trasherOpen: boolean; sqaOpen: boolean; exportOpen: boolean }[] = [];
    for (const trasherOpen of [false, true]) {
      for (const sqaOpen of [false, true]) {
        for (const exportOpen of [false, true]) combos.push({ trasherOpen, sqaOpen, exportOpen });
      }
    }
    expect(combos).toHaveLength(8);
    const visible = combos.filter((sub) => isFabVisible(sub));
    expect(visible).toEqual([{ trasherOpen: false, sqaOpen: false, exportOpen: false }]);
    for (const sub of combos) {
      expect([sub, isFabVisible(sub)]).toEqual([sub, !sub.trasherOpen && !sub.sqaOpen && !sub.exportOpen]);
    }
  });

  it('lapisan: penutup < menu < FAB, semuanya di bawah overlay coachmark (9999)', () => {
    expect(WORKSPACE_FAB_Z.backdrop).toBeLessThan(WORKSPACE_FAB_Z.menu);
    expect(WORKSPACE_FAB_Z.menu).toBeLessThan(WORKSPACE_FAB_Z.fab);
    expect(WORKSPACE_FAB_Z.fab).toBeLessThan(9999);
  });
});

describe('WorkspaceFab sumber (Requirement 25.1, 25.2, 25.5)', () => {
  it('menu inline (bukan Modal) dengan penutup transparan, back sistem, dan zIndex dari ACTION_FAB_Z (lewat ActionFab)', () => {
    expect(fab).not.toMatch(/<Modal/);
    expect(actionFab).not.toMatch(/<Modal/);
    expect(fab).toContain("import ActionFab, { type ActionFabEntry, type IconName } from './ActionFab';");
    expect(actionFab).toContain('useBackClosable(menuOpen, () => setMenuOpen(false))');
    // Penutup transparan menutup menu lewat closeMenu (diabaikan selama tur coachmark berjalan, Requirement 29.2).
    expect(actionFab).toMatch(/onPress=\{closeMenu\}\s+style=\{s\.backdrop\}/);
    expect(actionFab).toMatch(
      /const closeMenu = \(\) => \{\s*if \(coachBusyRef\.current\) return;\s*setMenuOpen\(false\);/,
    );
    expect(actionFab).toContain('zIndex: ACTION_FAB_Z.backdrop');
    expect(actionFab).toContain('zIndex: ACTION_FAB_Z.menu');
    expect(actionFab).toContain('zIndex: ACTION_FAB_Z.fab');
    expect(actionFab).not.toMatch(/zIndex: \d/);
    expect(fab).not.toMatch(/zIndex: \d/);
  });

  it('tombol bulat kanan bawah (position absolute) membalik menu dan punya CoachTarget ws.fab', () => {
    expect(actionFab).toMatch(/fabWrap: \{\s*position: 'absolute',\s*right: FAB_OFFSET,\s*bottom: FAB_OFFSET,/);
    expect(actionFab).toContain('borderRadius: FAB_SIZE / 2');
    // Ketukan membalik menu lewat toggleMenu (diabaikan selama tur coachmark berjalan, Requirement 29.2).
    expect(actionFab).toContain('onPress={toggleMenu}');
    expect(actionFab).toContain('setMenuOpen(toggleFabMenu(menuOpen));');
    expect(actionFab).toContain('<CoachTarget id={fabTargetId}>');
    expect(fab).toContain('fabTargetId={WORKSPACE_FAB_TARGET}');
  });

  it('item dirender dari WORKSPACE_FAB_ITEMS; pilihan menutup menu lalu menjalankan handler', () => {
    expect(fab).toContain('WORKSPACE_FAB_ITEMS.map');
    expect(fab).toContain('items={ENTRIES}');
    expect(actionFab).toContain('items.map');
    expect(actionFab).toContain('<CoachTarget key={item.key} id={item.targetId}>');
    expect(actionFab).toMatch(/setMenuOpen\(false\);\s*onPick\(key\);/);
    expect(fab).toContain('<ActionFab');
    expect(fab).toContain('onPick={pickItem}');
    expect(fab).toContain(
      'const pickItem = (key: WorkspaceFabKey) => runWorkspaceFabItem(key, { onTrasher, onSqa, onExport });',
    );
    expect(fab).toContain("trasher: 'trash-outline'");
    expect(fab).toContain("sqa: 'git-network-outline'");
    expect(fab).toContain("export: 'document-text-outline'");
    expect(actionFab).toContain('<Ionicons name={item.icon}');
  });

  it('aksesibilitas dan tema: role, label, state expanded, makeStyles dan useTheme, tanpa Alert.alert', () => {
    expect(actionFab).toContain('accessibilityRole="button"');
    expect(actionFab).toContain('accessibilityRole="menuitem"');
    expect(actionFab).toContain('accessibilityLabel={t(fabA11yKey)}');
    expect(actionFab).toContain('accessibilityLabel={t(closeA11yKey)}');
    expect(fab).toContain('fabA11yKey="ws.fab.a11y"');
    expect(fab).toContain('closeA11yKey="ws.fab.close"');
    expect(actionFab).toContain('accessibilityState={{ expanded: menuOpen }}');
    expect(actionFab).toContain('makeStyles');
    expect(actionFab).toContain('useTheme');
    // Warna latar dari palet tema, bukan literal.
    expect(actionFab).not.toMatch(/backgroundColor: '#/);
    expect(fab).not.toMatch(/backgroundColor: '#/);
    expect(actionFab).not.toContain('Alert.alert');
    expect(fab).not.toContain('Alert.alert');
  });
});

describe('WorkspaceScreen sumber (Requirement 25.1, 25.3)', () => {
  it('FAB dirender di dalam View root Workspace dan disembunyikan saat sub-layar terbuka', () => {
    expect(ws).toContain("import WorkspaceFab from '../components/WorkspaceFab'");
    expect(ws).toContain('<View style={s.root}>');
    expect(ws).toMatch(
      /\{isFabVisible\(\{ trasherOpen, sqaOpen, exportOpen \}\) \? \(\s*<WorkspaceFab onTrasher=\{openTrasher\} onSqa=\{openSqa\} onExport=\{openExport\} \/>\s*\) : null\}/,
    );
  });

  it('state trasherOpen dan sqaOpen terdaftar di OverlayStack sebelum return bersyarat', () => {
    expect(ws).toContain('useBackClosable(trasherOpen, () => setTrasherOpen(false))');
    expect(ws).toContain('useBackClosable(sqaOpen, () => setSqaOpen(false))');
    const firstReturn = ws.indexOf('if (trasherOpen && session !== null) {');
    expect(firstReturn).toBeGreaterThan(-1);
    expect(ws.indexOf('useBackClosable(trasherOpen')).toBeLessThan(firstReturn);
    expect(ws.indexOf('useBackClosable(sqaOpen')).toBeLessThan(firstReturn);
    // Semua hook (useMemo terakhir) dipanggil sebelum return bersyarat.
    expect(ws.lastIndexOf('useMemo(')).toBeLessThan(firstReturn);
  });

  it('tiga handler: Doc Trasher, SQA Generate, dan Export PDF membuka sub-layar masing-masing (butuh sesi)', () => {
    expect(ws).toMatch(/const openTrasher = \(\) => \{\s*if \(session !== null\) setTrasherOpen\(true\);\s*\};/);
    expect(ws).toMatch(/const openSqa = \(\) => \{\s*if \(session !== null\) setSqaOpen\(true\);\s*\};/);
    expect(ws).toMatch(/const openExport = \(\) => \{\s*if \(session !== null\) setExportOpen\(true\);\s*\};/);
    expect(ws).toContain('return <DocTrasherScreen session={session} onBack={() => setTrasherOpen(false)} />;');
    expect(ws).toContain('if (sqaOpen && session !== null) {');
    expect(ws).not.toContain('TODO(36.3)');
  });

  it('DocTrasherScreen tetap memakai hostOverlays 1 (satu entri dari useBackClosable(trasherOpen))', () => {
    expect(read('screens/DocTrasherScreen.tsx')).toContain(
      "useScreenTour('trasher', COACH_SCREEN_STEPS.trasher, patSaved !== null, 1)",
    );
    expect(COACH_SCREEN_STEPS.trasher).toHaveLength(3);
  });
});

describe('Profile tanpa Doc Trasher (Requirement 25.4, 29.3)', () => {
  it('ProfileScreen tidak memuat kartu, state, sub-layar, atau CoachTarget Doc Trasher', () => {
    for (const s of ['DocTrasherMenuCard', 'DocTrasherScreen', 'trasherOpen', 'prof.trasher', "t('trasher."]) {
      expect([s, profile.includes(s)]).toEqual([s, false]);
    }
  });

  it('tur lengkap dan "Fitur baru" Profile tanpa prof.trasher; "Fitur baru" tetap 3 langkah', () => {
    const full = COACH_STEPS_BY_MENU.profil.map((s) => s.targetId);
    const whatsNew = (COACH_WHATS_NEW_BY_MENU.profil ?? []).map((s) => s.targetId);
    expect(full).not.toContain('prof.trasher');
    expect(whatsNew).not.toContain('prof.trasher');
    expect(full.length).toBeGreaterThanOrEqual(3);
    expect(full.length).toBeLessThanOrEqual(4);
    expect(whatsNew).toHaveLength(3);
  });

  it('teks bantuan Doc Trasher menyebut FAB Workspace', () => {
    expect(DICT.id['help.trasher.1.b']).toMatch(/FAB/);
    expect(DICT.id['help.trasher.1.b']).toMatch(/Workspace/);
    expect(DICT.en['help.trasher.1.b']).toMatch(/FAB/);
    expect(DICT.en['help.trasher.1.b']).toMatch(/Workspace/);
  });
});

describe('kamus (Requirement 25.5)', () => {
  it('modul workspace: kunci id dan en identik, kunci ws.fab.* lengkap', () => {
    const mod = MODULES.workspace;
    expect(Object.keys(mod.en).sort()).toEqual(Object.keys(mod.id).sort());
    const fabKeys = Object.keys(mod.id).filter((k) => k.startsWith('ws.fab.')).sort();
    expect(fabKeys).toEqual(
      [
        'ws.fab.a11y',
        'ws.fab.close',
        'ws.fab.export',
        'ws.fab.export.a11y',
        'ws.fab.export.subtitle',
        'ws.fab.sqa',
        'ws.fab.sqa.a11y',
        'ws.fab.sqa.subtitle',
        'ws.fab.trasher',
      ].sort(),
    );
  });

  it('semua kunci i18n literal WorkspaceFab (prop *A11yKey dan t() di WorkspaceFab atau ActionFab) ada di id dan en', () => {
    const keys = [...`${fab}\n${actionFab}`.matchAll(/(?:t\('|A11yKey=")([a-z][\w.]+)['"]/g)].map((m) => m[1]);
    expect(keys).toEqual(expect.arrayContaining(['ws.fab.a11y', 'ws.fab.close']));
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      expect([key, typeof DICT.id[key], typeof DICT.en[key]]).toEqual([key, 'string', 'string']);
    }
  });
});
