// Phase 11 Part 2 task 25.1: tur "Fitur baru" per menu (penanda v2) dan tur mini per layar (Requirement 17.1 sampai 17.4).
// **Validates: Requirements 17.1, 17.2, 17.3, 17.4**
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as fc from 'fast-check';

import {
  COACH_MENUS,
  SCREEN_TOUR_IDS,
  SCREEN_TOUR_VERSIONS,
  WHATS_NEW_MENUS,
  coachKey,
  coachKeyV2,
  coachKeyV3,
  followUpTourReady,
  hasWhatsNew,
  loadCoachSeen,
  loadCoachSeenV2,
  loadCoachSeenV3,
  loadScreenSeen,
  planTour,
  saveTourSeen,
  screenCoachKey,
  screenScope,
  tourEnded,
  tourSaveKeys,
  type TourKind,
} from '../coachmark';
import { DASHBOARD_MENU_SCOPE, DEFECT_FAB_SCOPE, WORKSPACE_FAB_SCOPE } from '../../constants/coachSteps';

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
      'run',
      'sqaGenerate',
      'helpMore',
    ]);
    // Phase 12 (Requirement 39.2, 57.7): newProject naik ke v2. Phase 13 (Requirement 80.5): projectDetail naik ke v3
    // dan run ke v2. Phase 13 Part 2 (Requirement 89.3): projectDetail ke v4 dan run ke v3. Phase 13 Draft Redesign
    // (Requirement 96.1): tur review dihapus dan editor ke v2. Layar lain tetap v1.
    expect(SCREEN_TOUR_VERSIONS).toEqual({ projectDetail: 4, newProject: 2, run: 3, editor: 2 });
    expect(screenCoachKey('projectDetail')).toBe('qavolution.coach.screen.projectDetail.v4');
    expect(screenCoachKey('newProject')).toBe('qavolution.coach.screen.newProject.v2');
    expect(screenCoachKey('run')).toBe('qavolution.coach.screen.run.v3');
    expect(screenCoachKey('editor')).toBe('qavolution.coach.screen.editor.v2');
    for (const id of SCREEN_TOUR_IDS) {
      if (id === 'projectDetail' || id === 'newProject' || id === 'run' || id === 'editor') continue;
      expect(screenCoachKey(id)).toBe(`qavolution.coach.screen.${id}.v1`);
    }
    expect(screenScope('help')).toBe('screen.help');
  });

  it('tur projectDetail: penanda v4 disimpan untuk lingkup screen.projectDetail, bukan v1 sampai v3 (Requirement 39.2, 89.3)', () => {
    expect(tourSaveKeys(screenScope('projectDetail'), 'screen')).toEqual(['qavolution.coach.screen.projectDetail.v4']);
    for (const old of ['v1', 'v2', 'v3']) {
      expect(tourSaveKeys(screenScope('projectDetail'), 'screen')).not.toContain(`qavolution.coach.screen.projectDetail.${old}`);
    }
    expect(tourSaveKeys(screenScope('run'), 'screen')).toEqual(['qavolution.coach.screen.run.v3']);
    expect(tourSaveKeys(screenScope('run'), 'screen')).not.toContain('qavolution.coach.screen.run.v2');
    // Setiap tur layar menyimpan penanda yang sama dengan yang dibaca loadScreenSeen.
    for (const id of SCREEN_TOUR_IDS) expect(tourSaveKeys(screenScope(id), 'screen')).toEqual([screenCoachKey(id)]);
  });

  it('kunci v1, v2, dan layar tidak pernah sama (termasuk penanda tur mini menu)', () => {
    const keys = [
      ...COACH_MENUS.flatMap((m) => [coachKey(m), coachKeyV2(m), coachKeyV3(m)]),
      ...SCREEN_TOUR_IDS.map((id) => screenCoachKey(id)),
      coachKey(DASHBOARD_MENU_SCOPE),
      coachKey(WORKSPACE_FAB_SCOPE),
      coachKey(DEFECT_FAB_SCOPE),
      // Penanda versi lama tur lengkap history tetap tidak boleh sama dengan penanda versi baru.
      'qavolution.coach.history.v1',
    ];
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('Tur_History versi 2: penanda qavolution.coach.history.full.v2, bukan .v1 dan bukan penanda "Fitur baru" .v2 (Requirement 57.2)', () => {
    expect(coachKey('history')).toBe('qavolution.coach.history.full.v2');
    expect(coachKey('history')).not.toBe('qavolution.coach.history.v1');
    expect(coachKey('history')).not.toBe(coachKeyV2('history'));
    // Menu lain dan tur mini FAB Defect tetap v1.
    for (const menu of COACH_MENUS) {
      if (menu === 'history') continue;
      expect(coachKey(menu)).toBe(`qavolution.coach.${menu}.v1`);
    }
    expect(DEFECT_FAB_SCOPE).toBe('history.fab');
    expect(coachKey(DEFECT_FAB_SCOPE)).toBe('qavolution.coach.history.fab.v1');
    // Tur lengkap menyimpan penanda baru saja; tur mini FAB Defect menyimpan penandanya sendiri.
    expect(tourSaveKeys('history', 'full')).toEqual(['qavolution.coach.history.full.v2']);
    expect(tourSaveKeys(DEFECT_FAB_SCOPE, 'screen')).toEqual(['qavolution.coach.history.fab.v1']);
    expect(tourSaveKeys(DEFECT_FAB_SCOPE, 'screen')).not.toContain(coachKey('history'));
  });

  it('Tur_History: pengguna yang hanya punya penanda v1 lama mendapat tur lengkap sekali lagi (Requirement 57.2)', async () => {
    const store = new Map<string, string>([['qavolution.coach.history.v1', 'true']]);
    const get = jest.spyOn(AsyncStorage, 'getItem').mockImplementation(async (k: string) => store.get(k) ?? null);
    jest.spyOn(AsyncStorage, 'setItem').mockImplementation(async (k: string, v: string) => void store.set(k, v));
    const seenV1 = await loadCoachSeen('history');
    expect(get).toHaveBeenLastCalledWith('qavolution.coach.history.full.v2');
    expect(planTour({ menu: 'history', seenV1, seenV2: false })).toBe('full');
    await saveTourSeen('history', 'full');
    expect(planTour({ menu: 'history', seenV1: await loadCoachSeen('history'), seenV2: false })).toBe('none');
  });

  it('tur mini Menu_FAB: penanda sendiri qavolution.coach.workspace.fab.v1, tanpa penanda v1 Workspace (Requirement 29.2)', () => {
    expect(WORKSPACE_FAB_SCOPE).toBe('workspace.fab');
    expect(coachKey(WORKSPACE_FAB_SCOPE)).toBe('qavolution.coach.workspace.fab.v1');
    expect(hasWhatsNew(WORKSPACE_FAB_SCOPE)).toBe(false);
    expect(tourSaveKeys(WORKSPACE_FAB_SCOPE, 'screen')).toEqual(['qavolution.coach.workspace.fab.v1']);
    expect(tourSaveKeys(WORKSPACE_FAB_SCOPE, 'screen')).not.toContain(coachKey('workspace'));
    expect(screenCoachKey('sqaGenerate')).toBe('qavolution.coach.screen.sqaGenerate.v1');
  });

  it('tur lanjutan Pusat Bantuan: penanda helpMore terpisah dari penanda help (Requirement 30.3)', () => {
    expect(screenCoachKey('helpMore')).toBe('qavolution.coach.screen.helpMore.v1');
    expect(screenCoachKey('help')).toBe('qavolution.coach.screen.help.v1');
    expect(tourSaveKeys(screenScope('helpMore'), 'screen')).toEqual(['qavolution.coach.screen.helpMore.v1']);
    expect(tourSaveKeys(screenScope('help'), 'screen')).not.toContain(screenCoachKey('helpMore'));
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

// **Validates: Requirements 30.3**
describe('pemicu tur lanjutan helpMore', () => {
  const HELP = screenScope('help');
  const scopes = fc.constantFrom<string | null>(null, HELP, screenScope('helpMore'), 'dashboard', screenScope('trasher'));

  it('tourEnded hanya pada perubahan dari lingkup help ke lingkup lain atau tanpa tur', () => {
    expect(tourEnded(HELP, null, HELP)).toBe(true);
    expect(tourEnded(null, HELP, HELP)).toBe(false);
    expect(tourEnded(HELP, HELP, HELP)).toBe(false);
    expect(tourEnded(null, null, HELP)).toBe(false);
    expect(tourEnded('dashboard', null, HELP)).toBe(false);
    fc.assert(
      fc.property(scopes, scopes, (prev, next) => {
        expect(tourEnded(prev, next, HELP)).toBe(prev === HELP && next !== HELP);
      }),
    );
  });

  it('followUpTourReady: help sudah dilihat saat dibuka atau berakhir di pembukaan ini, dan tidak ada tur aktif', () => {
    // Pengguna lama (help sudah dilihat): langsung siap.
    expect(followUpTourReady({ firstSeenAtOpen: true, firstEnded: false, tourActive: false })).toBe(true);
    // Pengguna baru: belum siap selama help berjalan, siap setelah help selesai atau dilewati.
    expect(followUpTourReady({ firstSeenAtOpen: false, firstEnded: false, tourActive: true })).toBe(false);
    expect(followUpTourReady({ firstSeenAtOpen: false, firstEnded: false, tourActive: false })).toBe(false);
    expect(followUpTourReady({ firstSeenAtOpen: false, firstEnded: true, tourActive: false })).toBe(true);
    // Penanda belum terbaca: tunggu.
    expect(followUpTourReady({ firstSeenAtOpen: null, firstEnded: false, tourActive: false })).toBe(false);
    fc.assert(
      fc.property(
        fc.constantFrom<boolean | null>(true, false, null),
        fc.boolean(),
        fc.boolean(),
        (firstSeenAtOpen, firstEnded, tourActive) => {
          const ready = followUpTourReady({ firstSeenAtOpen, firstEnded, tourActive });
          expect(ready).toBe(!tourActive && (firstSeenAtOpen === true || firstEnded));
        },
      ),
    );
  });

  it('urutan lingkup tur aktif pada satu pembukaan: helpMore siap tepat setelah help berakhir', () => {
    // Simulasi efek di HelpCenterScreen: helpEnded menjadi true pada transisi screen.help -> null dan tetap true.
    fc.assert(
      fc.property(fc.array(scopes, { maxLength: 12 }), (seq) => {
        let prev: string | null = null;
        let ended = false;
        seq.forEach((next, i) => {
          if (tourEnded(prev, next, HELP)) ended = true;
          prev = next;
          const ready = followUpTourReady({ firstSeenAtOpen: false, firstEnded: ended, tourActive: next !== null });
          // Siap tepat bila tur help pernah aktif lalu berakhir sebelum langkah ini, dan saat ini tidak ada tur.
          const helpEndedBefore = seq.slice(0, i + 1).some((s, j) => s === HELP && j < i && seq[j + 1] !== HELP);
          expect(ready).toBe(next === null && helpEndedBefore);
        });
      }),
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
    await loadScreenSeen('run');
    await loadScreenSeen('editor');
    expect(get.mock.calls.map((c) => c[0])).toEqual([
      'qavolution.coach.profil.v2',
      'qavolution.coach.dashboard.v3',
      'qavolution.coach.screen.projectDetail.v4',
      'qavolution.coach.screen.run.v3',
      'qavolution.coach.screen.editor.v2',
    ]);
  });
});
