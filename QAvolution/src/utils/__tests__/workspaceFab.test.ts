// Phase 11 Part 4 task 34.1 (Requirement 25, 29.3): FAB Workspace dan pemindahan Doc Trasher dari Profile.
// Tes murni, properti, sumber, dan kamus (pola tes yang ada, tanpa react-native-testing-library).
// **Validates: Requirements 25.1, 25.2, 25.3, 25.4, 25.5, 29.3**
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
  type WorkspaceFabKey,
} from '../workspaceFab';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const fab = read('components/WorkspaceFab.tsx');
const ws = read('screens/WorkspaceScreen.tsx');
const profile = read('screens/ProfileScreen.tsx');

describe('logika murni Menu_FAB', () => {
  it('toggleFabMenu membalik status; dua ketukan kembali ke status awal', () => {
    expect(toggleFabMenu(false)).toBe(true);
    expect(toggleFabMenu(true)).toBe(false);
    fc.assert(fc.property(fc.boolean(), (open) => toggleFabMenu(toggleFabMenu(open)) === open));
  });

  it('dua item berurutan: Doc Trasher lalu SQA Generate, dengan target coachmark ws.fabTrasher dan ws.fabSqa', () => {
    expect(WORKSPACE_FAB_TARGET).toBe('ws.fab');
    expect(WORKSPACE_FAB_ITEMS.map((i) => i.key)).toEqual(['trasher', 'sqa']);
    expect(WORKSPACE_FAB_ITEMS.map((i) => i.targetId)).toEqual(['ws.fabTrasher', 'ws.fabSqa']);
    expect(DICT.id['ws.fab.trasher']).toBe('Doc Trasher');
    expect(DICT.id['ws.fab.sqa']).toBe('SQA Generate');
    for (const i of WORKSPACE_FAB_ITEMS) {
      for (const key of [i.labelKey, i.subtitleKey, i.a11yKey]) {
        expect([key, Boolean(DICT.id[key]), Boolean(DICT.en[key])]).toEqual([key, true, true]);
      }
    }
  });

  it('setiap urutan pilihan memanggil tepat satu handler yang sesuai per pilihan', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom<WorkspaceFabKey>('trasher', 'sqa'), { maxLength: 20 }), (keys) => {
        const calls: WorkspaceFabKey[] = [];
        const h = { onTrasher: () => calls.push('trasher'), onSqa: () => calls.push('sqa') };
        for (const k of keys) runWorkspaceFabItem(k, h);
        expect(calls).toEqual(keys);
      }),
    );
  });

  it('FAB tampil hanya bila tidak ada sub-layar Workspace yang terbuka', () => {
    expect(isFabVisible({ trasherOpen: false, sqaOpen: false })).toBe(true);
    fc.assert(
      fc.property(fc.boolean(), fc.boolean(), (trasherOpen, sqaOpen) => {
        expect(isFabVisible({ trasherOpen, sqaOpen })).toBe(!trasherOpen && !sqaOpen);
      }),
    );
  });

  it('lapisan: penutup < menu < FAB, semuanya di bawah overlay coachmark (9999)', () => {
    expect(WORKSPACE_FAB_Z.backdrop).toBeLessThan(WORKSPACE_FAB_Z.menu);
    expect(WORKSPACE_FAB_Z.menu).toBeLessThan(WORKSPACE_FAB_Z.fab);
    expect(WORKSPACE_FAB_Z.fab).toBeLessThan(9999);
  });
});

describe('WorkspaceFab sumber (Requirement 25.1, 25.2, 25.5)', () => {
  it('menu inline (bukan Modal) dengan penutup transparan, back sistem, dan zIndex dari WORKSPACE_FAB_Z', () => {
    expect(fab).not.toMatch(/<Modal/);
    expect(fab).toContain('useBackClosable(menuOpen, () => setMenuOpen(false))');
    // Penutup transparan menutup menu lewat closeMenu (diabaikan selama tur coachmark berjalan, Requirement 29.2).
    expect(fab).toMatch(/onPress=\{closeMenu\}\s+style=\{s\.backdrop\}/);
    expect(fab).toMatch(/const closeMenu = \(\) => \{\s*if \(coachBusyRef\.current\) return;\s*setMenuOpen\(false\);/);
    expect(fab).toContain('zIndex: WORKSPACE_FAB_Z.backdrop');
    expect(fab).toContain('zIndex: WORKSPACE_FAB_Z.menu');
    expect(fab).toContain('zIndex: WORKSPACE_FAB_Z.fab');
    expect(fab).not.toMatch(/zIndex: \d/);
  });

  it('tombol bulat kanan bawah (position absolute) membalik menu dan punya CoachTarget ws.fab', () => {
    expect(fab).toMatch(/fabWrap: \{\s*position: 'absolute',\s*right: FAB_OFFSET,\s*bottom: FAB_OFFSET,/);
    expect(fab).toContain('borderRadius: FAB_SIZE / 2');
    // Ketukan membalik menu lewat toggleMenu (diabaikan selama tur coachmark berjalan, Requirement 29.2).
    expect(fab).toContain('onPress={toggleMenu}');
    expect(fab).toContain('setMenuOpen(toggleFabMenu(menuOpen));');
    expect(fab).toContain('<CoachTarget id={WORKSPACE_FAB_TARGET}>');
  });

  it('item dirender dari WORKSPACE_FAB_ITEMS; pilihan menutup menu lalu menjalankan handler', () => {
    expect(fab).toContain('WORKSPACE_FAB_ITEMS.map');
    expect(fab).toContain('<CoachTarget key={item.key} id={item.targetId}>');
    expect(fab).toMatch(/setMenuOpen\(false\);\s*runWorkspaceFabItem\(key, \{ onTrasher, onSqa \}\);/);
  });

  it('aksesibilitas dan tema: role, label, state expanded, makeStyles dan useTheme, tanpa Alert.alert', () => {
    expect(fab).toContain('accessibilityRole="button"');
    expect(fab).toContain('accessibilityRole="menuitem"');
    expect(fab).toContain("accessibilityLabel={t('ws.fab.a11y')}");
    expect(fab).toContain("accessibilityLabel={t('ws.fab.close')}");
    expect(fab).toContain('accessibilityState={{ expanded: menuOpen }}');
    expect(fab).toContain('makeStyles');
    expect(fab).toContain('useTheme');
    // Warna latar dari palet tema, bukan literal.
    expect(fab).not.toMatch(/backgroundColor: '#/);
    expect(fab).not.toContain('Alert.alert');
  });
});

describe('WorkspaceScreen sumber (Requirement 25.1, 25.3)', () => {
  it('FAB dirender di dalam View root Workspace dan disembunyikan saat sub-layar terbuka', () => {
    expect(ws).toContain("import WorkspaceFab from '../components/WorkspaceFab'");
    expect(ws).toContain('<View style={s.root}>');
    expect(ws).toContain(
      '{isFabVisible({ trasherOpen, sqaOpen }) ? <WorkspaceFab onTrasher={openTrasher} onSqa={openSqa} /> : null}',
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

  it('dua handler: Doc Trasher dan SQA Generate membuka sub-layar masing-masing (butuh sesi)', () => {
    expect(ws).toMatch(/const openTrasher = \(\) => \{\s*if \(session !== null\) setTrasherOpen\(true\);\s*\};/);
    expect(ws).toMatch(/const openSqa = \(\) => \{\s*if \(session !== null\) setSqaOpen\(true\);\s*\};/);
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
      ['ws.fab.a11y', 'ws.fab.close', 'ws.fab.sqa', 'ws.fab.sqa.a11y', 'ws.fab.sqa.subtitle', 'ws.fab.trasher'].sort(),
    );
  });

  it('semua kunci t() literal di WorkspaceFab ada di id dan en', () => {
    const keys = [...fab.matchAll(/t\('([a-z][\w.]+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      expect([key, typeof DICT.id[key], typeof DICT.en[key]]).toEqual([key, 'string', 'string']);
    }
  });
});
