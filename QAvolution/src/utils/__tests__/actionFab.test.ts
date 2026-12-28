// Phase 12 Part 2 task 55.2 (Requirement 54.5, 54.6): FAB generik ActionFab.
// Tes murni (canPickFabItem, toggleFabMenu, ACTION_FAB_Z) dan tes sumber components/ActionFab.tsx (pola tes yang ada,
// tanpa react-native-testing-library).
// **Validates: Requirements 54.5, 54.6**
import * as fs from 'fs';
import * as path from 'path';

import { ACTION_FAB_Z, canPickFabItem, toggleFabMenu } from '../actionFab';
import { WORKSPACE_FAB_Z, toggleFabMenu as workspaceToggleFabMenu } from '../workspaceFab';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string): string => fs.readFileSync(path.join(SRC, rel), 'utf8').replace(/\r\n/g, '\n');
const src = read('components/ActionFab.tsx');

describe('logika murni ActionFab', () => {
  it('canPickFabItem: item hanya boleh dijalankan bila tidak sedang tur dan tidak nonaktif', () => {
    expect(canPickFabItem({ coachBusy: false, disabled: false })).toBe(true);
    expect(canPickFabItem({ coachBusy: true, disabled: false })).toBe(false);
    expect(canPickFabItem({ coachBusy: false, disabled: true })).toBe(false);
    expect(canPickFabItem({ coachBusy: true, disabled: true })).toBe(false);
  });

  it('toggleFabMenu membalik status menu', () => {
    expect(toggleFabMenu(false)).toBe(true);
    expect(toggleFabMenu(true)).toBe(false);
    expect(toggleFabMenu(toggleFabMenu(false))).toBe(false);
  });

  it('ACTION_FAB_Z: penutup < menu < FAB < overlay coachmark (9999); dipakai ulang oleh FAB Workspace', () => {
    expect(ACTION_FAB_Z.backdrop).toBeLessThan(ACTION_FAB_Z.menu);
    expect(ACTION_FAB_Z.menu).toBeLessThan(ACTION_FAB_Z.fab);
    expect(ACTION_FAB_Z.fab).toBeLessThan(9999);
    expect(WORKSPACE_FAB_Z).toBe(ACTION_FAB_Z);
    expect(workspaceToggleFabMenu).toBe(toggleFabMenu);
  });
});

describe('ActionFab sumber (Requirement 54.5, 54.6)', () => {
  it('menu inline tanpa Modal; back sistem menutup menu lewat OverlayStack', () => {
    expect(src).not.toMatch(/<Modal/);
    expect(src).toContain('useBackClosable(menuOpen, () => setMenuOpen(false))');
  });

  it('penutup transparan menutup menu lewat closeMenu', () => {
    expect(src).toMatch(/onPress=\{closeMenu\}\s+style=\{s\.backdrop\}/);
    expect(src).toMatch(/backdrop: \{\s*position: 'absolute',\s*top: 0,\s*left: 0,\s*right: 0,\s*bottom: 0,/);
  });

  it('semua lapisan memakai ACTION_FAB_Z, tanpa zIndex literal', () => {
    expect(src).toContain('zIndex: ACTION_FAB_Z.backdrop');
    expect(src).toContain('zIndex: ACTION_FAB_Z.menu');
    expect(src).toContain('zIndex: ACTION_FAB_Z.fab');
    expect(src).not.toMatch(/zIndex: \d/);
  });

  it('tur mini memakai lingkup dan langkah dari props', () => {
    expect(src).toContain('registerCoachActions(tourScope');
    expect(src).toContain('loadCoachSeen(tourScope)');
    expect(src).toContain("startTour(tourScope, tour, 'screen')");
  });

  it('tombol FAB dan item dirender dari props', () => {
    expect(src).toContain('<CoachTarget id={fabTargetId}>');
    expect(src).toContain('items.map');
    expect(src).toContain('<CoachTarget key={item.key} id={item.targetId}>');
    expect(src).toMatch(/setMenuOpen\(false\);\s*onPick\(key\);/);
  });

  it('item nonaktif: state aksesibilitas disabled dan warna c.ink3', () => {
    expect(src).toContain('accessibilityState={disabled ? { disabled: true } : undefined}');
    expect(src).toContain('color={disabled ? c.ink3 : c.brand}');
    expect(src).toContain('disabled && { color: c.ink3 }');
  });

  it('tanpa Alert.alert; warna dari tema (makeStyles dan useTheme), bukan literal hex', () => {
    expect(src).not.toContain('Alert.alert');
    expect(src).toContain('makeStyles((c) =>');
    expect(src).toContain('const { c } = useTheme();');
    expect(src).not.toMatch(/\b(?:color|backgroundColor|borderColor): '#/);
    expect(src).not.toMatch(/color="#/);
  });
});
