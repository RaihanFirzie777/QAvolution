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

// Phase 9, task 3.4: projectDetailOpen (Requirement 3)
// Validates: Requirements 3.1, 3.2, 3.3, 3.4
describe('resolveBackAction: projectDetailOpen (Phase 9)', () => {
  it('detail terbuka tanpa overlay dan tanpa flow menghasilkan closeProjectDetail di semua tab', () => {
    for (const tab of TABS) {
      expect(
        resolveBackAction({ flowOpen: false, openOverlays: 0, tab, projectDetailOpen: true }),
      ).toBe('closeProjectDetail');
    }
  });

  it('overlay menang atas detail', () => {
    for (const openOverlays of [1, 2]) {
      expect(
        resolveBackAction({ flowOpen: false, openOverlays, tab: 'workspace', projectDetailOpen: true }),
      ).toBe('closeTopOverlay');
    }
  });

  it('flow terbuka menang atas detail dan overlay', () => {
    expect(
      resolveBackAction({ flowOpen: true, openOverlays: 2, tab: 'workspace', projectDetailOpen: true }),
    ).toBe('none');
  });

  it('projectDetailOpen false atau tidak diberikan sama dengan perilaku lama', () => {
    expect(resolveBackAction({ flowOpen: false, openOverlays: 0, tab: 'workspace', projectDetailOpen: false })).toBe(
      'goDashboard',
    );
    expect(resolveBackAction({ flowOpen: false, openOverlays: 0, tab: 'dashboard', projectDetailOpen: false })).toBe(
      'openLogout',
    );
  });
});

describe('resolveBackAction: properti projectDetailOpen (Phase 9)', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const fc = require('fast-check');
  const tabArb = fc.constantFrom(...TABS);
  const overlaysArb = fc.integer({ min: 0, max: 10 });
  const opts = { numRuns: 100 };

  it('Property: detail terbuka tanpa overlay dan flow -> closeProjectDetail', () => {
    fc.assert(
      fc.property(tabArb, (tab: Tab) => {
        return (
          resolveBackAction({ flowOpen: false, openOverlays: 0, tab, projectDetailOpen: true }) ===
          'closeProjectDetail'
        );
      }),
      opts,
    );
  });

  it('Property: overlay menang atas detail', () => {
    fc.assert(
      fc.property(tabArb, fc.integer({ min: 1, max: 10 }), (tab: Tab, openOverlays: number) => {
        return (
          resolveBackAction({ flowOpen: false, openOverlays, tab, projectDetailOpen: true }) ===
          'closeTopOverlay'
        );
      }),
      opts,
    );
  });

  it('Property: flow terbuka menang atas segalanya', () => {
    fc.assert(
      fc.property(tabArb, overlaysArb, fc.boolean(), (tab: Tab, openOverlays: number, detail: boolean) => {
        return resolveBackAction({ flowOpen: true, openOverlays, tab, projectDetailOpen: detail }) === 'none';
      }),
      opts,
    );
  });

  it('Property: detail tertutup sama dengan perilaku lama', () => {
    fc.assert(
      fc.property(fc.boolean(), overlaysArb, tabArb, (flowOpen: boolean, openOverlays: number, tab: Tab) => {
        const expected = expectedAction(flowOpen, openOverlays, tab);
        return (
          resolveBackAction({ flowOpen, openOverlays, tab, projectDetailOpen: false }) === expected &&
          resolveBackAction({ flowOpen, openOverlays, tab }) === expected
        );
      }),
      opts,
    );
  });
});

// Phase 10, Requirement 16: back tab menu utama selalu ke Dashboard (tanpa riwayat tab)
// Validates: Requirements 16.1, 16.2, 16.3
describe('resolveBackAction: back ke Dashboard (Requirement 16)', () => {
  const base = { flowOpen: false, openOverlays: 0, projectDetailOpen: false };

  it('tab Workspace, History, Profil -> goDashboard', () => {
    for (const tab of ['workspace', 'history', 'profil'] as const) {
      expect(resolveBackAction({ ...base, tab })).toBe('goDashboard');
    }
  });

  it('dashboard -> openLogout', () => {
    expect(resolveBackAction({ ...base, tab: 'dashboard' })).toBe('openLogout');
  });

  it('prioritas flow, overlay, detail tetap di atas goDashboard', () => {
    expect(resolveBackAction({ ...base, flowOpen: true, openOverlays: 1, tab: 'history' })).toBe('none');
    expect(resolveBackAction({ ...base, openOverlays: 1, tab: 'history' })).toBe('closeTopOverlay');
    expect(resolveBackAction({ ...base, projectDetailOpen: true, tab: 'workspace' })).toBe('closeProjectDetail');
  });

  it('Property: tanpa flow/overlay/detail, hasil hanya ditentukan oleh tab', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const fc = require('fast-check');
    fc.assert(
      fc.property(fc.constantFrom(...TABS), (tab: Tab) => {
        const r = resolveBackAction({ ...base, tab });
        return r === (tab === 'dashboard' ? 'openLogout' : 'goDashboard');
      }),
      { numRuns: 100 },
    );
  });
});
