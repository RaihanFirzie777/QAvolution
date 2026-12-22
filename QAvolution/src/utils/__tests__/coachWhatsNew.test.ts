// Phase 11 Part 2 task 25.1: tur "Fitur baru" per menu (penanda v2) dan tur mini per layar (Requirement 17.1 sampai 17.4).
// **Validates: Requirements 17.1, 17.2, 17.3, 17.4**
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as fc from 'fast-check';

import {
  COACH_MENUS,
  SCREEN_TOUR_IDS,
  WHATS_NEW_MENUS,
  coachKey,
  coachKeyV2,
  coachKeyV3,
  hasWhatsNew,
  loadCoachSeen,
  loadCoachSeenV2,
  loadCoachSeenV3,
  loadScreenSeen,
  planTour,
  saveTourSeen,
  screenCoachKey,
  screenScope,
  tourSaveKeys,
  type TourKind,
} from '../coachmark';
import { DASHBOARD_MENU_SCOPE } from '../../constants/coachSteps';

afterEach(() => {
  jest.restoreAllMocks();
});

describe('kunci penanda', () => {
  it('v2 per menu dan penanda per layar mengikuti format', () => {
    expect(coachKeyV2('dashboard')).toBe('qavolution.coach.dashboard.v2');
    expect(coachKeyV2('profil')).toBe('qavolution.coach.profil.v2');
    expect(coachKeyV3('dashboard')).toBe('qavolution.coach.dashboard.v3');
    expect([...SCREEN_TOUR_IDS]).toEqual([
      'help',
      'trasher',
      'shareImport',
      'restoreImport',
      'projectDetail',
      'newProject',
      'projectImport',
      'editor',
      'review',
      'run',
    ]);
    for (const id of SCREEN_TOUR_IDS) expect(screenCoachKey(id)).toBe(`qavolution.coach.screen.${id}.v1`);
    expect(screenScope('help')).toBe('screen.help');
  });

  it('kunci v1, v2, dan layar tidak pernah sama (termasuk penanda tur mini menu)', () => {
    const keys = [
      ...COACH_MENUS.flatMap((m) => [coachKey(m), coachKeyV2(m), coachKeyV3(m)]),
      ...SCREEN_TOUR_IDS.map((id) => screenCoachKey(id)),
      coachKey(DASHBOARD_MENU_SCOPE),
    ];
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('tur mini menu "+ New Project": penanda sendiri qavolution.coach.dashboard.menu.v1, tanpa v1/v2/v3 Dashboard', () => {
    expect(DASHBOARD_MENU_SCOPE).toBe('dashboard.menu');
    expect(coachKey(DASHBOARD_MENU_SCOPE)).toBe('qavolution.coach.dashboard.menu.v1');
    expect(hasWhatsNew(DASHBOARD_MENU_SCOPE)).toBe(false);
    expect(tourSaveKeys(DASHBOARD_MENU_SCOPE, 'screen')).toEqual(['qavolution.coach.dashboard.menu.v1']);
    expect(tourSaveKeys(DASHBOARD_MENU_SCOPE, 'screen')).not.toContain(coachKey('dashboard'));
    expect(tourSaveKeys(DASHBOARD_MENU_SCOPE, 'screen')).not.toContain(coachKeyV3('dashboard'));
  });

  it('hanya Dashboard dan Profile yang punya fitur baru', () => {
    expect([...WHATS_NEW_MENUS]).toEqual(['dashboard', 'profil']);
    expect(COACH_MENUS.filter(hasWhatsNew)).toEqual(['dashboard', 'profil']);
  });
});

describe('planTour', () => {
  const flags: Array<boolean | null> = [false, true, null];

  it('Profile: semua kombinasi v1 dan v2 (penanda fitur baru v2)', () => {
    const expected = (v1: boolean | null, v2: boolean | null) => {
      if (v1 === null) return 'none';
      if (!v1) return 'full';
      return v2 === false ? 'whatsNew' : 'none';
    };
    for (const v1 of flags) {
      for (const v2 of flags) {
        expect(planTour({ menu: 'profil', seenV1: v1, seenV2: v2 })).toBe(expected(v1, v2));
      }
    }
  });

  it('Dashboard: penanda fitur baru v3 menentukan tur; v2 tidak berpengaruh (Requirement 24.3)', () => {
    for (const v1 of flags) {
      for (const v2 of flags) {
        for (const v3 of flags) {
          const plan = planTour({ menu: 'dashboard', seenV1: v1, seenV2: v2, seenV3: v3 });
          if (v1 === null) expect(plan).toBe('none');
          else if (!v1) expect(plan).toBe('full');
          else expect(plan).toBe(v3 === false ? 'whatsNew' : 'none');
        }
      }
    }
  });

  it('Dashboard: pengguna lama (v1 dan v2 selesai, v3 belum) melihat fitur baru sekali; pengguna baru tur lengkap', () => {
    expect(planTour({ menu: 'dashboard', seenV1: true, seenV2: true, seenV3: false })).toBe('whatsNew');
    expect(planTour({ menu: 'dashboard', seenV1: true, seenV2: false, seenV3: false })).toBe('whatsNew');
    expect(planTour({ menu: 'dashboard', seenV1: true, seenV2: true, seenV3: true })).toBe('none');
    expect(planTour({ menu: 'dashboard', seenV1: false, seenV2: false, seenV3: false })).toBe('full');
  });

  it('menu tanpa fitur baru: v2 tidak berpengaruh', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('workspace', 'history'),
        fc.constantFrom<boolean | null>(false, true, null),
        fc.constantFrom<boolean | null>(false, true, null),
        (menu, v1, v2) => {
          const plan = planTour({ menu, seenV1: v1, seenV2: v2 });
          expect(plan).toBe(v1 === false ? 'full' : 'none');
        },
      ),
    );
  });

  it('tidak pernah whatsNew bila v1 belum dilihat atau belum terbaca', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...COACH_MENUS),
        fc.constantFrom<boolean | null>(false, null),
        fc.constantFrom<boolean | null>(false, true, null),
        fc.constantFrom<boolean | null>(false, true, null),
        (menu, v1, v2, v3) => {
          expect(planTour({ menu, seenV1: v1, seenV2: v2, seenV3: v3 })).not.toBe('whatsNew');
        },
      ),
    );
  });
});

describe('penanda yang disimpan saat tur selesai', () => {
  it('Dashboard: lengkap menyimpan v1, v2, v3; fitur baru menyimpan v2 dan v3; Profile v1+v2 atau v2; layar hanya penanda layar', () => {
    expect(tourSaveKeys('dashboard', 'full')).toEqual([
      'qavolution.coach.dashboard.v1',
      'qavolution.coach.dashboard.v2',
      'qavolution.coach.dashboard.v3',
    ]);
    expect(tourSaveKeys('dashboard', 'whatsNew')).toEqual(['qavolution.coach.dashboard.v2', 'qavolution.coach.dashboard.v3']);
    expect(tourSaveKeys('profil', 'full')).toEqual(['qavolution.coach.profil.v1', 'qavolution.coach.profil.v2']);
    expect(tourSaveKeys('profil', 'whatsNew')).toEqual(['qavolution.coach.profil.v2']);
    expect(tourSaveKeys('workspace', 'full')).toEqual(['qavolution.coach.workspace.v1']);
    expect(tourSaveKeys(screenScope('help'), 'screen')).toEqual([screenCoachKey('help')]);
  });

  it('saveTourSeen menulis "true" ke setiap kunci', async () => {
    const set = jest.spyOn(AsyncStorage, 'setItem').mockResolvedValue(undefined);
    await saveTourSeen('dashboard', 'full');
    expect(set).toHaveBeenCalledWith('qavolution.coach.dashboard.v1', 'true');
    expect(set).toHaveBeenCalledWith('qavolution.coach.dashboard.v2', 'true');
    expect(set).toHaveBeenCalledWith('qavolution.coach.dashboard.v3', 'true');
    set.mockClear();
    await saveTourSeen('profil', 'whatsNew');
    expect(set.mock.calls).toEqual([['qavolution.coach.profil.v2', 'true']]);
    set.mockClear();
    await saveTourSeen(screenScope('shareImport'), 'screen');
    expect(set.mock.calls).toEqual([['qavolution.coach.screen.shareImport.v1', 'true']]);
  });

  it('galat menyimpan ditelan dan kunci berikutnya tetap dicoba', async () => {
    const set = jest.spyOn(AsyncStorage, 'setItem');
    // AsyncStorage di jest.setup sudah berupa jest.fn: panggilan dari tes lain ikut terhitung bila tidak dibersihkan.
    set.mockClear();
    set.mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined);
    await expect(saveTourSeen('dashboard', 'full')).resolves.toBeUndefined();
    expect(set).toHaveBeenCalledTimes(3);
    set.mockRejectedValue(new Error('boom'));
    for (const kind of ['full', 'whatsNew', 'screen'] as TourKind[]) {
      await expect(saveTourSeen('profil', kind)).resolves.toBeUndefined();
    }
  });
});

describe('membaca penanda', () => {
  it('true hanya bila nilai "true"; gagal baca dianggap sudah dilihat (tur tidak tampil)', async () => {
    const get = jest.spyOn(AsyncStorage, 'getItem');
    for (const load of [
      () => loadCoachSeenV2('dashboard'),
      () => loadCoachSeenV3('dashboard'),
      () => loadScreenSeen('help'),
      () => loadCoachSeen('dashboard'),
    ]) {
      get.mockResolvedValueOnce(null);
      expect(await load()).toBe(false);
      get.mockResolvedValueOnce('true');
      expect(await load()).toBe(true);
      get.mockRejectedValueOnce(new Error('boom'));
      expect(await load()).toBe(true);
    }
  });

  it('membaca kunci yang benar', async () => {
    const get = jest.spyOn(AsyncStorage, 'getItem');
    get.mockClear();
    get.mockResolvedValue(null);
    await loadCoachSeenV2('profil');
    await loadCoachSeenV3('dashboard');
    await loadScreenSeen('projectDetail');
    expect(get.mock.calls.map((c) => c[0])).toEqual([
      'qavolution.coach.profil.v2',
      'qavolution.coach.dashboard.v3',
      'qavolution.coach.screen.projectDetail.v1',
    ]);
  });
});
