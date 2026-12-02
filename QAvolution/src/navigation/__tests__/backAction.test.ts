// Feature: phase7-workspace-defect-navigation, Aturan Back_Handler (Ringkasan perilaku)
// Validates: Requirements 8.1, 8.2, 9.1, 9.7, 10.1, 10.3

import { BackAction, BackInput, resolveBackAction } from '../backAction';

type Tab = BackInput['tab'];

const FLOW_VALUES = [true, false] as const;
const OVERLAY_COUNTS = [0, 1, 2] as const;
const TABS: readonly Tab[] = ['dashboard', 'workspace', 'history', 'profil'];

// Hasil yang diharapkan, ditulis langsung dari tabel Ringkasan perilaku:
// flow terbuka -> none; overlay terbuka -> closeTopOverlay;
// tab bukan dashboard -> goDashboard; selain itu -> openLogout.
function expectedAction(flowOpen: boolean, openOverlays: number, tab: Tab): BackAction {
  if (flowOpen) return 'none';
  if (openOverlays > 0) return 'closeTopOverlay';
  if (tab !== 'dashboard') return 'goDashboard';
  return 'openLogout';
}

describe('resolveBackAction: enumerasi semua kombinasi', () => {
  const cases: Array<{ flowOpen: boolean; openOverlays: number; tab: Tab }> = [];
  for (const flowOpen of FLOW_VALUES) {
    for (const openOverlays of OVERLAY_COUNTS) {
      for (const tab of TABS) {
        cases.push({ flowOpen, openOverlays, tab });
      }
    }
  }

  it('mencakup 24 kombinasi (2 flowOpen x 3 openOverlays x 4 tab)', () => {
    expect(cases).toHaveLength(24);
  });

  it.each(cases)(
    'flowOpen=$flowOpen, openOverlays=$openOverlays, tab=$tab',
    ({ flowOpen, openOverlays, tab }) => {
      const result = resolveBackAction({ flowOpen, openOverlays, tab });
      expect(result).toBe(expectedAction(flowOpen, openOverlays, tab));
    },
  );

  it('tidak pernah menghasilkan nilai selain empat aksi yang didefinisikan', () => {
    const allowed: BackAction[] = ['none', 'closeTopOverlay', 'goDashboard', 'openLogout'];
    for (const c of cases) {
      expect(allowed).toContain(resolveBackAction(c));
    }
  });
});

describe('resolveBackAction: aturan per kondisi', () => {
  it('flow terbuka menghasilkan none, apa pun overlay dan tab-nya', () => {
    for (const openOverlays of OVERLAY_COUNTS) {
      for (const tab of TABS) {
        expect(resolveBackAction({ flowOpen: true, openOverlays, tab })).toBe('none');
      }
    }
  });

  it('overlay terbuka (1 atau 2) menghasilkan closeTopOverlay di semua tab', () => {
    for (const openOverlays of [1, 2]) {
      for (const tab of TABS) {
        expect(resolveBackAction({ flowOpen: false, openOverlays, tab })).toBe('closeTopOverlay');
      }
    }
  });

  it('tab bukan dashboard tanpa overlay menghasilkan goDashboard', () => {
    for (const tab of TABS.filter((t) => t !== 'dashboard')) {
      expect(resolveBackAction({ flowOpen: false, openOverlays: 0, tab })).toBe('goDashboard');
    }
  });

  it('dashboard tanpa overlay dan tanpa flow menghasilkan openLogout', () => {
    expect(resolveBackAction({ flowOpen: false, openOverlays: 0, tab: 'dashboard' })).toBe('openLogout');
  });
});
