// Phase 11 Part 3b task 32.1 (Requirement 24.1): aksi before/after langkah coachmark (buka dan tutup Menu_New_Project).
// Phase 11 Part 3 findings: aksi hanya dipakai tur mini item menu (DASHBOARD_MENU_TOUR); tur Dashboard dan "Fitur baru"
// berhenti di tombol dan tidak membuka menu.
// Phase 11 Part 4 task 37.1: tur mini Menu_FAB Workspace (WORKSPACE_FAB_TOUR) memakai aksi yang sama.
// Phase 12 Part 2 task 57.2: Tur_FAB_Defect (DEFECT_FAB_TOUR, lingkup history.fab) memakai aksi yang sama.
// **Validates: Requirements 24.1, 24.2, 24.3, 29.1, 29.2, 57.1, 57.3**
import {
  COACH_STEPS_BY_MENU,
  COACH_WHATS_NEW_BY_MENU,
  DASHBOARD_MENU_TOUR,
  DEFECT_FAB_SCOPE,
  DEFECT_FAB_TOUR,
  WORKSPACE_FAB_TOUR,
} from '../../constants/coachSteps';
import { createActionTracker, pollUntil, type CoachAction } from '../coachActions';
import { resolveSteps, type CoachStep } from '../coachmark';

function setup() {
  const log: string[] = [];
  const tracker = createActionTracker({
    run: (a: CoachAction) => log.push(`run:${a}`),
    waitTarget: async (id) => {
      log.push(`wait:${id}`);
      return true;
    },
  });
  return { log, tracker };
}

/** Jalankan tur seperti Provider: enter tiap langkah, leave saat lanjut, leave + teardown di akhir. */
async function runTour(steps: CoachStep[], stopAt: number | 'end') {
  const { log, tracker } = setup();
  const last = stopAt === 'end' ? steps.length - 1 : stopAt;
  for (let i = 0; i <= last; i += 1) {
    await tracker.enter(steps[i]);
    if (i < last) tracker.leave(steps[i]);
  }
  tracker.leave(steps[last]);
  tracker.teardown();
  return log;
}

describe('createActionTracker', () => {
  it('tur mini: membuka menu sekali sebelum langkah item pertama, menunggu sasarannya, menutup setelah langkah terakhir', async () => {
    const log = await runTour(DASHBOARD_MENU_TOUR, 'end');
    expect(log).toEqual([
      'run:openMenu',
      'wait:dash.menuManual',
      'wait:dash.menuGenerate',
      'wait:dash.menuCollab',
      'wait:dash.menuRestore',
      'run:closeMenu',
    ]);
  });

  it('tur Dashboard dan "Fitur baru" tidak menjalankan aksi apa pun: menu tidak dibuka otomatis', async () => {
    const full = await runTour(COACH_STEPS_BY_MENU.dashboard, 'end');
    expect(full.filter((l) => l.startsWith('run:'))).toEqual([]);
    const whatsNew = await runTour(COACH_WHATS_NEW_BY_MENU.dashboard ?? [], 'end');
    expect(whatsNew.filter((l) => l.startsWith('run:'))).toEqual([]);
  });

  it('dilewati atau ditutup di tengah item: menu ditutup tepat sekali lewat teardown', async () => {
    const steps = DASHBOARD_MENU_TOUR;
    for (const stopAt of [0, 1, 2]) {
      const { log, tracker } = setup();
      for (let i = 0; i <= stopAt; i += 1) {
        await tracker.enter(steps[i]);
        if (i < stopAt) tracker.leave(steps[i]);
      }
      // Skip, selesai, atau back sistem pada langkah ini: Provider memanggil leave (langkah ini) lalu teardown.
      tracker.leave(steps[stopAt]);
      tracker.teardown();
      tracker.teardown();
      expect(log.filter((l) => l === 'run:openMenu')).toHaveLength(1);
      expect(log.filter((l) => l === 'run:closeMenu')).toHaveLength(1);
      expect(log[log.length - 1]).toBe('run:closeMenu');
    }
  });

  it('tur mini Menu_FAB: membuka menu sekali, menunggu FAB dan ketiga item, menutup setelah langkah terakhir (Requirement 29.2, 39.3)', async () => {
    const log = await runTour(WORKSPACE_FAB_TOUR, 'end');
    expect(log).toEqual([
      'run:openMenu',
      'wait:ws.fab',
      'wait:ws.fabTrasher',
      'wait:ws.fabSqa',
      'wait:ws.fabExport',
      'run:closeMenu',
    ]);
  });

  it('tur mini Menu_FAB dilewati atau ditutup dengan back di langkah mana pun: menu ditutup tepat sekali', async () => {
    const steps = WORKSPACE_FAB_TOUR;
    for (const stopAt of [0, 1, 2, 3]) {
      const { log, tracker } = setup();
      for (let i = 0; i <= stopAt; i += 1) {
        await tracker.enter(steps[i]);
        if (i < stopAt) tracker.leave(steps[i]);
      }
      tracker.leave(steps[stopAt]);
      tracker.teardown();
      tracker.teardown();
      expect(log.filter((l) => l === 'run:openMenu')).toHaveLength(1);
      expect(log.filter((l) => l === 'run:closeMenu')).toHaveLength(1);
      expect(log[log.length - 1]).toBe('run:closeMenu');
    }
  });

  it('Tur_FAB_Defect (lingkup history.fab): membuka menu sekali, menunggu FAB dan kedua item, menutup setelah langkah terakhir (Requirement 57.3)', async () => {
    expect(DEFECT_FAB_SCOPE).toBe('history.fab');
    const log = await runTour(DEFECT_FAB_TOUR, 'end');
    expect(log).toEqual([
      'run:openMenu',
      'wait:hist.fab',
      'wait:hist.fabManual',
      'wait:hist.fabGenerate',
      'run:closeMenu',
    ]);
  });

  it('Tur_FAB_Defect dilewati atau ditutup dengan back di langkah mana pun: menu ditutup tepat sekali', async () => {
    const steps = DEFECT_FAB_TOUR;
    for (const stopAt of [0, 1, 2]) {
      const { log, tracker } = setup();
      for (let i = 0; i <= stopAt; i += 1) {
        await tracker.enter(steps[i]);
        if (i < stopAt) tracker.leave(steps[i]);
      }
      tracker.leave(steps[stopAt]);
      tracker.teardown();
      tracker.teardown();
      expect(log.filter((l) => l === 'run:openMenu')).toHaveLength(1);
      expect(log.filter((l) => l === 'run:closeMenu')).toHaveLength(1);
      expect(log[log.length - 1]).toBe('run:closeMenu');
    }
  });

  it('Tur_History lengkap tidak menjalankan aksi apa pun: menu FAB Defect tidak dibuka otomatis (Requirement 57.1)', async () => {
    const log = await runTour(COACH_STEPS_BY_MENU.history, 'end');
    expect(log.filter((l) => l.startsWith('run:'))).toEqual([]);
  });

  it('tur lengkap Workspace tidak menjalankan aksi apa pun: Menu_FAB tidak dibuka otomatis (Requirement 29.1)', async () => {
    const log = await runTour(COACH_STEPS_BY_MENU.workspace, 'end');
    expect(log.filter((l) => l.startsWith('run:'))).toEqual([]);
  });

  it('enter berulang untuk langkah yang sama (ukur ulang) tidak membuka menu dua kali', async () => {
    const { log, tracker } = setup();
    const step = DASHBOARD_MENU_TOUR[0];
    await tracker.enter(step);
    await tracker.enter(step);
    expect(log.filter((l) => l === 'run:openMenu')).toHaveLength(1);
  });

  it('teardown tanpa aksi terbuka tidak melakukan apa pun', () => {
    const { log, tracker } = setup();
    tracker.teardown();
    expect(log).toEqual([]);
  });
});

describe('resolveSteps dengan aksi', () => {
  const has = (ids: string[]) => (id: string) => ids.includes(id);
  it('langkah item menu dipertahankan bila aksi openMenu terdaftar walau sasarannya belum terpasang', () => {
    const steps = DASHBOARD_MENU_TOUR;
    const kept = resolveSteps(steps, has([]), (a) => a === 'openMenu');
    expect(kept.map((s) => s.targetId)).toEqual(steps.map((s) => s.targetId));
  });
  it('tanpa aksi terdaftar (Dashboard tidak terpasang), langkah item menu dibuang seperti sebelumnya', () => {
    const kept = resolveSteps(DASHBOARD_MENU_TOUR, has([]));
    expect(kept).toEqual([]);
  });
  it('tur Dashboard utama tidak bergantung pada aksi: semua sasarannya terpasang tanpa menu terbuka', () => {
    const steps = COACH_STEPS_BY_MENU.dashboard;
    const kept = resolveSteps(steps, has(steps.map((s) => s.targetId as string)));
    expect(kept.map((s) => s.targetId)).toEqual(steps.map((s) => s.targetId));
  });
});

describe('pollUntil', () => {
  it('berhenti segera saat benar dan menyerah setelah batas percobaan', async () => {
    const sleeps: number[] = [];
    const sleep = async (ms: number) => void sleeps.push(ms);
    let n = 0;
    await expect(pollUntil(async () => ++n >= 3, 10, 5, sleep)).resolves.toBe(true);
    expect(n).toBe(3);
    expect(sleeps).toEqual([5, 5]);
    await expect(pollUntil(async () => false, 4, 1, sleep)).resolves.toBe(false);
  });
});
