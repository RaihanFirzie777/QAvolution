// Phase 10 task 42.2: definisi langkah tur coachmark (Requirement 42.3).
// Phase 11 Part 2 task 25.1: tur "Fitur baru" per menu dan tur mini per layar (Requirement 17.1 sampai 17.4).
import * as fc from 'fast-check';

import { DICT } from '../../i18n/locales';
import { helpSections } from '../help';
import {
  COACH_MENUS,
  SCREEN_TOUR_IDS,
  WHATS_NEW_MENUS,
  resolveSteps,
  type CoachStep,
} from '../../utils/coachmark';
import {
  COACH_SCREEN_STEPS,
  COACH_STEPS_BY_MENU,
  COACH_WHATS_NEW_BY_MENU,
  DASHBOARD_MENU_SCOPE,
  DASHBOARD_MENU_TOUR,
  DEFECT_FAB_SCOPE,
  DEFECT_FAB_TOUR,
  WORKSPACE_FAB_SCOPE,
  WORKSPACE_FAB_TOUR,
  tourStepsFor,
} from '../coachSteps';
import { DEFECT_FAB_ITEMS, DEFECT_FAB_TARGET } from '../../utils/defectFab';
import { WORKSPACE_FAB_ITEMS, WORKSPACE_FAB_TARGET } from '../../utils/workspaceFab';

type Tour = { name: string; steps: CoachStep[]; keyPrefix: (n: number, step: CoachStep) => string[] };

const menuTours: Tour[] = COACH_MENUS.map((menu) => ({
  name: `menu ${menu}`,
  steps: COACH_STEPS_BY_MENU[menu],
  // Kunci teks mengikuti id langkah: coach.<id>. (langkah fitur baru yang dipakai bersama: coach.<menu>.new.<n>.).
  keyPrefix: (_n, step) => [`coach.${step.id}.`],
}));
const whatsNewTours: Tour[] = WHATS_NEW_MENUS.map((menu) => ({
  name: `fitur baru ${menu}`,
  steps: COACH_WHATS_NEW_BY_MENU[menu] ?? [],
  keyPrefix: (n) => [`coach.${menu}.new.${n}.`],
}));
const screenTours: Tour[] = SCREEN_TOUR_IDS.map((id) => ({
  name: `layar ${id}`,
  steps: COACH_SCREEN_STEPS[id],
  // Kunci per nomor urut, atau mengikuti id langkah bila langkah disisipkan tanpa menomori ulang langkah lama
  // (Phase 12: screen.projectDetail.preview di depan screen.projectDetail.1 sampai .3).
  keyPrefix: (n, step) => [`coach.screen.${id}.${n}.`, `coach.${step.id}.`],
}));
// Tur mini item menu "+ New Project" (Phase 11 Part 3 findings): kunci teks coach.dashboard.menu.<n>.
const menuMiniTour: Tour = {
  name: 'menu baru Dashboard',
  steps: DASHBOARD_MENU_TOUR,
  keyPrefix: (n) => [`coach.dashboard.menu.${n}.`],
};
// Tur mini Menu_FAB Workspace (Phase 11 Part 4, Requirement 29.2): kunci teks coach.workspace.fab.<n>. Aturan jumlah
// langkah sama dengan tur lain (3 sampai 4): tombol FAB lalu ketiga item menu (Phase 12, Requirement 39.3).
const fabMiniTour: Tour = {
  name: 'menu FAB Workspace',
  steps: WORKSPACE_FAB_TOUR,
  keyPrefix: (n) => [`coach.workspace.fab.${n}.`],
};
// Tur mini FAB Defect Tracker (Phase 12 Part 2, Requirement 57.3): kunci teks coach.history.fab.<n>, aturan jumlah
// langkah 3 sampai 4 seperti tur lain.
const defectFabMiniTour: Tour = {
  name: 'menu FAB Defect',
  steps: DEFECT_FAB_TOUR,
  keyPrefix: (n) => [`coach.history.fab.${n}.`],
};
const tours: Tour[] = [...menuTours, ...whatsNewTours, ...screenTours, menuMiniTour, fabMiniTour, defectFabMiniTour];

describe('jumlah langkah dan sasaran per tur (Requirement 17.3)', () => {
  // Requirement 24.2 dan 30.3: 3 sampai 4 langkah untuk tur lain, maksimum 6 untuk tur lengkap Dashboard, maksimum 5
  // untuk tur Pusat Bantuan `help` dan `helpMore`. Phase 13 (Requirement 80.1): maksimum 5 juga untuk tur Detail
  // project (ringkasan, tombol split, Jira, Collaborator, Hapus; disetujui user).
  it.each(tours.map((t) => [t.name, t] as const))('%s: jumlah langkah dalam batas', (name, tour) => {
    // Phase 13 Part 2 (Requirement 89.1, 89.2): projectDetail tetap 5 langkah; run 4 langkah (dalam batas 4).
    const five = ['layar help', 'layar helpMore', 'layar projectDetail'];
    const max = name === 'menu dashboard' ? 6 : five.includes(name) ? 5 : 4;
    expect(tour.steps.length).toBeGreaterThanOrEqual(3);
    expect(tour.steps.length).toBeLessThanOrEqual(max);
  });

  it.each(tours.map((t) => [t.name, t] as const))('%s: id langkah dan targetId unik dalam tur', (_name, tour) => {
    const ids = tour.steps.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const targets = tour.steps.map((s) => s.targetId).filter((t): t is string => t !== null);
    expect(new Set(targets).size).toBe(targets.length);
  });

  it('setiap langkah di semua tur menyorot elemen (tanpa kartu tengah)', () => {
    for (const tour of tours) {
      tour.steps.forEach((s) => expect(s.targetId).toBeTruthy());
    }
  });

  it('id langkah unik secara global untuk langkah yang berbeda (langkah bersama hanya berupa objek yang sama)', () => {
    const distinct = new Map<string, CoachStep>();
    for (const tour of tours) {
      for (const s of tour.steps) {
        const prev = distinct.get(s.id);
        if (prev) expect(prev).toBe(s);
        else distinct.set(s.id, s);
      }
    }
  });

  it('sasaran tur lengkap menu tidak bentrok antarmenu', () => {
    const owner = new Map<string, string>();
    for (const menu of COACH_MENUS) {
      for (const s of COACH_STEPS_BY_MENU[menu]) {
        if (s.targetId === null) continue;
        expect(owner.get(s.targetId) ?? menu).toBe(menu);
        owner.set(s.targetId, menu);
      }
    }
  });
});

describe('isi tur', () => {
  it('Dashboard: tur lengkap berhenti di tombol New Project dan TIDAK membuka menu (Requirement 24.2)', () => {
    const steps = COACH_STEPS_BY_MENU.dashboard;
    expect(steps.map((s) => s.targetId)).toEqual([
      'dash.product',
      'dash.newProject',
      'dash.recent',
      'dash.viewAll',
      'dash.sprint',
    ]);
    expect(steps.length).toBeLessThanOrEqual(6);
    // Tanpa aksi buka/tutup menu dan tanpa langkah item menu di tur utama.
    for (const s of steps) {
      expect(s.before).toBeUndefined();
      expect(s.after).toBeUndefined();
      expect(s.targetId).not.toMatch(/^dash\.menu/);
    }
    expect(DICT.id['coach.dashboard.new.1.body']).toMatch(/Setelah tur ini, ketuk tombol ini/);
    expect(DICT.en['coach.dashboard.new.1.body']).toMatch(/After this tour, tap this button/);
  });

  it('Dashboard "Fitur baru": tombol New Project, tabel project terbaru, tautan Workspace, tanpa membuka menu (Requirement 24.3)', () => {
    const steps = COACH_WHATS_NEW_BY_MENU.dashboard ?? [];
    expect(steps.map((s) => s.targetId)).toEqual(['dash.newProject', 'dash.recent', 'dash.viewAll']);
    for (const s of steps) {
      expect(s.before).toBeUndefined();
      expect(s.after).toBeUndefined();
    }
    expect(DICT.id['coach.dashboard.new.2.title']).toBe('Project terbaru');
    expect(DICT.en['coach.dashboard.new.2.title']).toBe('Recent projects');
    expect(DICT.id['coach.dashboard.new.3.body']).toMatch(/Workspace/);
    expect(DICT.en['coach.dashboard.new.3.body']).toMatch(/Workspace/);
  });

  it('tur mini menu: empat item (Manual, Generate, Collab, Restore), menu dibuka saat langkah item dan ditutup di akhir (Requirement 24.1)', () => {
    expect(DASHBOARD_MENU_SCOPE).toBe('dashboard.menu');
    expect(DASHBOARD_MENU_TOUR.map((s) => s.targetId)).toEqual([
      'dash.menuManual',
      'dash.menuGenerate',
      'dash.menuCollab',
      'dash.menuRestore',
    ]);
    expect(DASHBOARD_MENU_TOUR.map((s) => s.before)).toEqual(['openMenu', 'openMenu', 'openMenu', 'openMenu']);
    expect(DASHBOARD_MENU_TOUR.map((s) => s.after)).toEqual([undefined, undefined, undefined, 'closeMenu']);
    expect(DICT.id['coach.dashboard.menu.1.title']).toBe('Manual');
    expect(DICT.id['coach.dashboard.menu.2.title']).toBe('Generate');
    expect(DICT.id['coach.dashboard.menu.3.title']).toBe('Collab - Join Project');
    expect(DICT.id['coach.dashboard.menu.4.title']).toBe('Restore From SC Page (Creator)');
    expect(DICT.en['coach.dashboard.menu.1.body']).toMatch(/manual/i);
    expect(DICT.en['coach.dashboard.menu.2.body']).toMatch(/CSV/);
    expect(DICT.en['coach.dashboard.menu.2.body']).toMatch(/Google Spreadsheet/);
    // Join memakai link berkode 6 digit; restore tanpa kode.
    expect(DICT.id['coach.dashboard.menu.3.body']).toMatch(/6 digit/);
    expect(DICT.en['coach.dashboard.menu.3.body']).toMatch(/6-digit/);
    expect(DICT.id['coach.dashboard.menu.4.body']).toMatch(/tanpa kode/);
    expect(DICT.en['coach.dashboard.menu.4.body']).toMatch(/no code/);
  });

  it('tur mini tidak termasuk tur menu atau "Fitur baru" (penanda v1/v3 Dashboard tidak ikut tersimpan)', () => {
    const inMenuTours = JSON.stringify([COACH_STEPS_BY_MENU, COACH_WHATS_NEW_BY_MENU]);
    for (const s of DASHBOARD_MENU_TOUR) expect(inMenuTours).not.toContain(s.id);
    for (const s of WORKSPACE_FAB_TOUR) expect(inMenuTours).not.toContain(`"${s.id}"`);
    for (const s of DEFECT_FAB_TOUR) expect(inMenuTours).not.toContain(`"${s.id}"`);
  });

  it('Workspace: tur lengkap memuat FAB, 3 sampai 4 langkah, dan TIDAK membuka Menu_FAB (Requirement 29.1)', () => {
    const steps = COACH_STEPS_BY_MENU.workspace;
    expect(steps.map((s) => s.targetId)).toEqual(['ws.summary', 'ws.projects', WORKSPACE_FAB_TARGET, 'tab.dashboard']);
    expect(steps.length).toBeGreaterThanOrEqual(3);
    expect(steps.length).toBeLessThanOrEqual(4);
    for (const s of steps) {
      expect(s.before).toBeUndefined();
      expect(s.after).toBeUndefined();
    }
    const itemIds = WORKSPACE_FAB_ITEMS.map((i) => i.targetId);
    for (const s of steps) expect(itemIds).not.toContain(s.targetId);
    expect(DICT.id['coach.workspace.3.body']).toMatch(/Doc Trasher/);
    expect(DICT.id['coach.workspace.3.body']).toMatch(/SQA Generate/);
    expect(DICT.en['coach.workspace.3.body']).toMatch(/Doc Trasher/);
    expect(DICT.en['coach.workspace.3.body']).toMatch(/SQA Generate/);
    expect(DICT.id['coach.workspace.3.body']).toMatch(/Export PDF/);
    expect(DICT.en['coach.workspace.3.body']).toMatch(/Export PDF/);
  });

  it('tur mini Menu_FAB: tombol FAB, Doc Trasher, SQA Generate, Export PDF; menu dibuka di tiap langkah dan ditutup di akhir (Requirement 29.2, 39.3)', () => {
    expect(WORKSPACE_FAB_SCOPE).toBe('workspace.fab');
    expect(WORKSPACE_FAB_TOUR.map((s) => s.targetId)).toEqual([
      WORKSPACE_FAB_TARGET,
      ...WORKSPACE_FAB_ITEMS.map((i) => i.targetId),
    ]);
    expect(WORKSPACE_FAB_TOUR.map((s) => s.targetId)).toEqual(['ws.fab', 'ws.fabTrasher', 'ws.fabSqa', 'ws.fabExport']);
    expect(WORKSPACE_FAB_TOUR[3].id).toBe('workspace.fab.4');
    // Langkah tombol juga memakai openMenu, agar teardown menutup menu bila tur dilewati di langkah pertama.
    expect(WORKSPACE_FAB_TOUR.map((s) => s.before)).toEqual(['openMenu', 'openMenu', 'openMenu', 'openMenu']);
    // closeMenu hanya di langkah terakhir (Export PDF).
    expect(WORKSPACE_FAB_TOUR.map((s) => s.after)).toEqual([undefined, undefined, undefined, 'closeMenu']);
    expect(DICT.id['coach.workspace.fab.2.title']).toBe('Doc Trasher');
    expect(DICT.id['coach.workspace.fab.3.title']).toBe('SQA Generate');
    expect(DICT.en['coach.workspace.fab.2.title']).toBe('Doc Trasher');
    expect(DICT.en['coach.workspace.fab.3.title']).toBe('SQA Generate');
    for (const lang of ['id', 'en'] as const) {
      expect(DICT[lang]['coach.workspace.fab.3.body']).toMatch(/Epic/);
      expect(DICT[lang]['coach.workspace.fab.3.body']).toMatch(/Test Set/);
      expect(DICT[lang]['coach.workspace.fab.4.title']).toBe('Export PDF');
      expect(DICT[lang]['coach.workspace.fab.4.body']).toMatch(/PDF/);
      expect(DICT[lang]['coach.workspace.fab.4.body']).toMatch(/SC Page/);
    }
  });

  it('Tur_FAB_Defect: tombol FAB, Manual, Generate; menu dibuka di tiap langkah dan ditutup hanya di akhir (Requirement 57.3)', () => {
    expect(DEFECT_FAB_SCOPE).toBe('history.fab');
    expect(DEFECT_FAB_TOUR).toHaveLength(3);
    expect(DEFECT_FAB_TOUR.map((s) => s.id)).toEqual(['history.fab.1', 'history.fab.2', 'history.fab.3']);
    expect(DEFECT_FAB_TOUR.map((s) => s.targetId)).toEqual([
      DEFECT_FAB_TARGET,
      ...DEFECT_FAB_ITEMS.map((i) => i.targetId),
    ]);
    expect(DEFECT_FAB_TOUR.map((s) => s.targetId)).toEqual(['hist.fab', 'hist.fabManual', 'hist.fabGenerate']);
    // Langkah tombol juga memakai openMenu, agar teardown menutup menu bila tur dilewati di langkah pertama.
    expect(DEFECT_FAB_TOUR.map((s) => s.before)).toEqual(['openMenu', 'openMenu', 'openMenu']);
    expect(DEFECT_FAB_TOUR.map((s) => s.after)).toEqual([undefined, undefined, 'closeMenu']);
    // Teks dua bahasa dengan kunci id dan en identik (Requirement 57.8).
    for (const s of DEFECT_FAB_TOUR) {
      for (const key of [s.titleKey, s.bodyKey]) {
        expect([key, typeof DICT.id[key], typeof DICT.en[key]]).toEqual([key, 'string', 'string']);
      }
    }
  });

  it('Tur_History: FAB Defect, Filter, grafik (scroll), tabel (scroll); tanpa membuka menu FAB dan tanpa hist.create (Requirement 57.1)', () => {
    const steps = COACH_STEPS_BY_MENU.history;
    expect(steps).toHaveLength(4);
    expect(steps.map((s) => s.id)).toEqual(['history.1', 'history.2', 'history.3', 'history.4']);
    expect(steps.map((s) => s.targetId)).toEqual([DEFECT_FAB_TARGET, 'hist.actions', 'hist.charts', 'hist.table']);
    expect(steps.map((s) => !!s.scroll)).toEqual([false, false, true, true]);
    // Menu FAB tidak dibuka di tur lengkap: item hist.fabManual dan hist.fabGenerate hanya ada di Tur_FAB_Defect.
    const itemIds = DEFECT_FAB_ITEMS.map((i) => i.targetId);
    for (const s of steps) {
      expect(s.before).toBeUndefined();
      expect(s.after).toBeUndefined();
      expect(itemIds).not.toContain(s.targetId);
    }
    const allTargets = tours.flatMap((t) => t.steps.map((s) => s.targetId));
    expect(allTargets).not.toContain('hist.create');
    // Teks diperbarui (Requirement 57.8): history.1 menyebut Manual dan Generate, history.2 hanya Filter dan tarik
    // untuk refresh.
    for (const lang of ['id', 'en'] as const) {
      expect(DICT[lang]['coach.history.1.body']).toMatch(/Manual/);
      expect(DICT[lang]['coach.history.1.body']).toMatch(/Generate/);
      expect(DICT[lang]['coach.history.2.title']).toBe('Filter');
    }
    expect(DICT.id['coach.history.2.body']).toMatch(/Tarik layar ke bawah/);
    expect(DICT.en['coach.history.2.body']).toMatch(/Pull the screen down/);
  });

  it('teks langkah tabel Workspace menyebut tombol Filter di kanan atas tabel (Requirement 64)', () => {
    const key = 'coach.workspace.2.body';
    expect(DICT.id[key]).toMatch(/tombol Filter/);
    expect(DICT.id[key]).toMatch(/kanan atas/);
    expect(DICT.en[key]).toMatch(/Filter button/);
    expect(DICT.en[key]).toMatch(/top right/);
  });

  it('teks Filter Defect Tracker menyebut kolom pencarian, tombol Filter di sebelahnya, dan tarik untuk refresh; id, target, dan urutan langkah history tetap (Requirement 71.2, 71.4)', () => {
    const id = DICT.id['coach.history.2.body'];
    const en = DICT.en['coach.history.2.body'];
    expect(id).toMatch(/kolom pencarian/);
    expect(id).toMatch(/tombol Filter/);
    expect(id).toMatch(/Tarik layar ke bawah/);
    expect(id).not.toMatch(/kanan atas/);
    expect(en).toMatch(/search box/);
    expect(en).toMatch(/Filter button/);
    expect(en).toMatch(/Pull the screen down/);
    expect(en).not.toMatch(/top right/);
    for (const lang of ['id', 'en'] as const) {
      expect(DICT[lang]['coach.history.2.title']).toBe('Filter');
    }
    const steps = COACH_STEPS_BY_MENU.history;
    expect(steps.map((s) => s.id)).toEqual(['history.1', 'history.2', 'history.3', 'history.4']);
    expect(steps[1].targetId).toBe('hist.actions');
    expect(steps[1].titleKey).toBe('coach.history.2.title');
    expect(steps[1].bodyKey).toBe('coach.history.2.body');
  });

  it('teks grafik Defect Tracker tidak lagi menyebut grafik "Dibuat oleh" (Requirement 71.3, 71.4)', () => {
    for (const lang of ['id', 'en'] as const) {
      const body = DICT[lang]['coach.history.3.body'];
      expect(typeof body).toBe('string');
      expect(body).not.toMatch(/Dibuat oleh/i);
      expect(body).not.toMatch(/Created by/i);
      // Phase 13 (task 100.1, Requirement 102.1): Kategori_Status, rumus Defect Rate baru, dan Cakupan_Bawaan.
      for (const word of [/Open, In Progress, Done/, /Defect Rate/, /÷/, /× 100/, /In Progress/, /Done/]) {
        expect(body).toMatch(word);
      }
      expect(body).not.toMatch(/terbuka|open defect/i);
    }
    expect(DICT.id['coach.history.3.body']).toMatch(/semua defect ÷ jumlah scenario × 100/);
    expect(DICT.id['coach.history.3.body']).toMatch(/project Done yang dibuat di sprint ini/);
    expect(DICT.en['coach.history.3.body']).toMatch(/all defects ÷ scenarios × 100/);
    expect(DICT.en['coach.history.3.body']).toMatch(/Done projects created this sprint/);
    const step = COACH_STEPS_BY_MENU.history[2];
    expect(step.id).toBe('history.3');
    expect(step.targetId).toBe('hist.charts');
    expect(step.bodyKey).toBe('coach.history.3.body');
  });

  it('New Project: folder, epic, Jira Task, lalu tombol; screen.newProject.4 disisipkan tanpa menomori ulang (Requirement 57.6)', () => {
    const steps = COACH_SCREEN_STEPS.newProject;
    expect(steps).toHaveLength(4);
    expect(steps.map((s) => s.targetId)).toEqual(['np.folder', 'np.epic', 'np.jiraTask', 'np.actions']);
    expect(steps.map((s) => s.id)).toEqual([
      'screen.newProject.1',
      'screen.newProject.2',
      'screen.newProject.4',
      'screen.newProject.3',
    ]);
    expect(steps[2].titleKey).toBe('coach.screen.newProject.4.title');
    expect(steps[2].bodyKey).toBe('coach.screen.newProject.4.body');
    for (const s of steps) {
      expect(s.before).toBeUndefined();
      expect(s.after).toBeUndefined();
    }
    for (const lang of ['id', 'en'] as const) {
      expect(DICT[lang]['coach.screen.newProject.4.title']).toBe('Jira Task');
      expect(DICT[lang]['coach.screen.newProject.4.body']).toMatch(/Jira Task/);
      expect(DICT[lang]['coach.screen.newProject.4.body']).toMatch(/Defect Tracker/);
    }
  });

  it('SQA Generate: link SC Page tanpa Jira, project key yang bisa diubah, dan Generate yang menulis balik (Requirement 29.4)', () => {
    expect(COACH_SCREEN_STEPS.sqaGenerate).toHaveLength(3);
    expect(DICT.id['coach.screen.sqaGenerate.1.body']).toMatch(/belum punya Jira/);
    expect(DICT.en['coach.screen.sqaGenerate.1.body']).toMatch(/no Jira yet/);
    expect(DICT.id['coach.screen.sqaGenerate.2.body']).toMatch(/SQABRIMO26/);
    expect(DICT.id['coach.screen.sqaGenerate.2.body']).toMatch(/bisa Anda ubah/);
    expect(DICT.en['coach.screen.sqaGenerate.2.body']).toMatch(/SQABRIMO26/);
    expect(DICT.en['coach.screen.sqaGenerate.2.body']).toMatch(/you can change it/);
    for (const lang of ['id', 'en'] as const) {
      const body = DICT[lang]['coach.screen.sqaGenerate.3.body'];
      for (const word of [/Epic/, /Test Set/, /Test/, /SC/]) expect(body).toMatch(word);
    }
    expect(DICT.id['coach.screen.sqaGenerate.3.body']).toMatch(/kembali ke halaman SC/);
    expect(DICT.en['coach.screen.sqaGenerate.3.body']).toMatch(/back to the SC page/);
  });

  it('Pusat Bantuan: help (lima bagian pertama) lalu helpMore (sisanya) menyorot tiap bagian sekali, urut tampil (Requirement 30.2, 30.3)', () => {
    const sectionIds = helpSections().map((s) => s.id);
    expect(sectionIds).toHaveLength(10);
    // Sasaran bagian: help.<id bagian>, kecuali bagian start yang memakai id lama help.sections.
    const targetOf = (id: string) => (id === 'start' ? 'help.sections' : `help.${id}`);
    expect(COACH_SCREEN_STEPS.help.map((s) => s.targetId)).toEqual(sectionIds.slice(0, 5).map(targetOf));
    expect(COACH_SCREEN_STEPS.helpMore.map((s) => s.targetId)).toEqual(sectionIds.slice(5).map(targetOf));
    // Bagian yang bisa di luar layar digulir dulu: semua kecuali bagian pertama.
    expect(COACH_SCREEN_STEPS.help.map((s) => !!s.scroll)).toEqual([false, true, true, true, true]);
    expect(COACH_SCREEN_STEPS.helpMore.every((s) => s.scroll === true)).toBe(true);
    for (const s of [...COACH_SCREEN_STEPS.help, ...COACH_SCREEN_STEPS.helpMore]) {
      expect(s.before).toBeUndefined();
      expect(s.after).toBeUndefined();
    }
    for (const lang of ['id', 'en'] as const) {
      expect(DICT[lang]['coach.screen.helpMore.3.title']).toBe('SQA Generate');
      expect(DICT[lang]['coach.screen.helpMore.3.body']).toMatch(/Epic/);
      expect(DICT[lang]['coach.screen.helpMore.3.body']).toMatch(/Workspace/);
      expect(DICT[lang]['coach.screen.helpMore.2.body']).toMatch(/FAB/);
    }
  });

  // Phase 13 Draft Redesign (Requirement 96.1, 96.2): daftar, tambah, ⋮, lalu Approve & Continue (footer, tanpa gulir).
  it('Editor: daftar, tambah, ⋮, Approve & Continue; kunci Tinjau dan tur Review dihapus', () => {
    const steps = COACH_SCREEN_STEPS.editor;
    expect(steps.map((s) => s.id)).toEqual(['screen.editor.1', 'screen.editor.2', 'screen.editor.more', 'screen.editor.approve']);
    expect(steps.map((s) => s.scroll === true)).toEqual([false, true, false, false]);
    for (const lang of ['id', 'en'] as const) {
      expect(DICT[lang]['coach.screen.editor.approve.title']).toBe('Approve & Continue');
      expect(DICT[lang]['coach.screen.editor.approve.body']).toContain('Approve & Start');
      expect(DICT[lang]['coach.screen.editor.more.body']).toMatch(/Jira Xray Epic/);
      expect(DICT[lang]['coach.screen.help.2.body']).toContain('Approve & Continue');
      for (const gone of ['editor.3.title', 'editor.3.body', 'review.1.title', 'review.2.body', 'review.3.title']) {
        expect(DICT[lang][`coach.screen.${gone}`]).toBeUndefined();
      }
    }
  });

  // Phase 13 (Requirement 80.1, 80.6) dan Phase 13 Part 2 (Requirement 89.1): ringkasan, tombol Continue, ⋮ di header,
  // chip, lalu aktivitas. Langkah baru memakai kunci berdasarkan id.
  it('Detail project: ringkasan, Continue, ⋮, chip, aktivitas; 5 langkah (Requirement 89.1)', () => {
    const steps = COACH_SCREEN_STEPS.projectDetail;
    expect(steps.map((s) => s.targetId)).toEqual(['pd.summary', 'pd.continue', 'pd.more', 'pd.chips', 'pd.activity']);
    expect(steps).toHaveLength(5);
    expect(steps.map((s) => s.id)).toEqual([
      'screen.projectDetail.summary',
      'screen.projectDetail.continue',
      'screen.projectDetail.more',
      'screen.projectDetail.chips',
      'screen.projectDetail.activity',
    ]);
    expect(steps.map((s) => s.titleKey)).toEqual([
      'coach.screen.projectDetail.summary.title',
      'coach.screen.projectDetail.continue.title',
      'coach.screen.projectDetail.more.title',
      'coach.screen.projectDetail.chips.title',
      'coach.screen.projectDetail.activity.title',
    ]);
    expect(steps.map((s) => s.scroll === true)).toEqual([false, false, false, true, true]);
    for (const s of steps) {
      expect(s.before).toBeUndefined();
      expect(s.after).toBeUndefined();
    }
    // Langkah ⋮ menjelaskan isi Sheet_Aksi_Proyek; langkah Continue tidak lagi menyebut panah.
    for (const lang of ['id', 'en'] as const) {
      const body = DICT[lang]['coach.screen.projectDetail.more.body'];
      for (const word of ['Mark as done', 'Preview SC Page', 'Share Project & Code']) expect(body).toContain(word);
      expect(DICT[lang]['coach.screen.projectDetail.continue.body']).not.toMatch(/panah|arrow/i);
      expect(DICT[lang]['coach.screen.projectDetail.chips.body']).toMatch(/Jira Test Set/);
    }
    expect(DICT.id['coach.screen.projectDetail.summary.body']).toMatch(/Lihat di Confluence/);
    expect(DICT.en['coach.screen.projectDetail.summary.body']).toMatch(/View in Confluence/);
    expect(DICT.id['coach.screen.projectDetail.more.body']).toMatch(/Hapus/);
    expect(DICT.id['coach.screen.projectDetail.chips.body']).toMatch(/kode/);
    // Kunci langkah lama (Preview, Share, card link Run, Section_Jira, Collaborators, Hapus) dihapus.
    for (const gone of [
      'coach.screen.projectDetail.preview.title',
      'coach.screen.projectDetail.preview.body',
      'coach.screen.projectDetail.1.title',
      'coach.screen.projectDetail.1.body',
      'coach.screen.projectDetail.jira.title',
      'coach.screen.projectDetail.jira.body',
      'coach.screen.projectDetail.2.title',
      'coach.screen.projectDetail.2.body',
      'coach.screen.projectDetail.3.title',
      'coach.screen.projectDetail.3.body',
      'coach.screen.run.2.title',
      'coach.screen.run.2.body',
    ]) {
      expect(DICT.id[gone]).toBeUndefined();
      expect(DICT.en[gone]).toBeUndefined();
    }
  });

  it('tidak ada rujukan ke target Dashboard lama (Requirement 24.4)', () => {
    const all = JSON.stringify([COACH_STEPS_BY_MENU, COACH_WHATS_NEW_BY_MENU, COACH_SCREEN_STEPS]);
    for (const old of ['dash.createManual', 'dash.generate', 'dash.collabImport']) expect(all).not.toContain(old);
  });

  it('teks coach.* tidak menyebut tombol Dashboard lama (Requirement 24.4)', () => {
    for (const lang of ['id', 'en'] as const) {
      for (const [k, v] of Object.entries(DICT[lang])) {
        if (!k.startsWith('coach.')) continue;
        expect(v).not.toMatch(/Create Project Manual|Generate Project|Collab - Import From SC Page/);
      }
    }
  });

  it('Profile: tur lengkap memuat kedua PAT lalu Pusat Bantuan; prof.pat dan prof.trasher tidak dipakai (Requirement 48.1, 29.3)', () => {
    expect(COACH_STEPS_BY_MENU.profil.map((s) => s.targetId)).toEqual([
      'prof.patConfluence',
      'prof.patJira',
      'prof.help',
    ]);
    const allTargets = tours.flatMap((t) => t.steps.map((s) => s.targetId));
    expect(allTargets).not.toContain('prof.pat');
    expect(allTargets).not.toContain('prof.trasher');
    expect(DICT.id['coach.profil.1.body']).toMatch(/Confluence/);
    expect(DICT.id['coach.profil.1.body']).toMatch(/diuji/);
    expect(DICT.id['coach.profil.2.body']).toMatch(/Jira/);
    expect(DICT.id['coach.profil.2.body']).toMatch(/diuji/);
    expect(DICT.en['coach.profil.1.body']).toMatch(/Confluence/);
    expect(DICT.en['coach.profil.1.body']).toMatch(/tested/);
    expect(DICT.en['coach.profil.2.body']).toMatch(/Jira/);
    expect(DICT.en['coach.profil.2.body']).toMatch(/tested/);
  });

  it('Profile "Fitur baru": tetap 3 langkah, Pusat Bantuan, PAT Confluence, dan PAT Jira, tanpa Doc Trasher (Requirement 29.3)', () => {
    const steps = COACH_WHATS_NEW_BY_MENU.profil ?? [];
    expect(steps).toHaveLength(3);
    expect(steps.map((s) => s.targetId)).toEqual(['prof.help', 'prof.patConfluence', 'prof.patJira']);
    expect(DICT.id['coach.profil.new.1.title']).toBe('Pusat Bantuan');
    expect(DICT.id['coach.profil.new.2.body']).toMatch(/diuji/);
    expect(DICT.en['coach.profil.new.2.body']).toMatch(/tested/);
    expect(DICT.id['coach.profil.new.3.title']).toBe('PAT Jira');
    expect(DICT.en['coach.profil.new.3.title']).toBe('Jira PAT');
  });

  it('teks coach.profil.* yang menyebut Doc Trasher mengarah ke FAB Workspace (Requirement 25.4)', () => {
    for (const lang of ['id', 'en'] as const) {
      for (const [k, v] of Object.entries(DICT[lang])) {
        if (!k.startsWith('coach.profil.') || !v.includes('Doc Trasher')) continue;
        expect([k, /FAB/.test(v) && /Workspace/.test(v)]).toEqual([k, true]);
      }
    }
    expect(DICT.id['coach.profil.new.3.body']).toMatch(/Doc Trasher/);
    expect(DICT.en['coach.profil.new.3.body']).toMatch(/Doc Trasher/);
  });

  it('tur layar menyorot elemen yang dipasang di layarnya', () => {
    const targets = (id: (typeof SCREEN_TOUR_IDS)[number]) => COACH_SCREEN_STEPS[id].map((s) => s.targetId);
    expect(targets('help')).toEqual(['help.sections', 'help.project', 'help.template', 'help.collab', 'help.defect']);
    expect(targets('helpMore')).toEqual(['help.evidence', 'help.trasher', 'help.sqa', 'help.delete', 'help.faq']);
    expect(targets('trasher')).toEqual(['trasher.intro', 'trasher.epic', 'trasher.search']);
    expect(targets('shareImport')).toEqual(['si.link', 'si.paste', 'si.read']);
    expect(targets('restoreImport')).toEqual(['si.link', 'si.paste', 'si.read']);
    expect(targets('projectDetail')).toEqual(['pd.summary', 'pd.continue', 'pd.more', 'pd.chips', 'pd.activity']);
    expect(targets('newProject')).toEqual(['np.folder', 'np.epic', 'np.jiraTask', 'np.actions']);
    expect(targets('projectImport')).toEqual(['imp.form', 'imp.file', 'imp.link']);
    // Phase 13 Draft Redesign (Requirement 96.1): Tinjau diganti ⋮ dan Approve & Continue; tur review dihapus.
    expect(targets('editor')).toEqual(['ed.list', 'ed.add', 'ed.more', 'ed.approve']);
    expect((COACH_SCREEN_STEPS as Record<string, unknown>).review).toBeUndefined();
    expect(targets('run')).toEqual(['run.progress', 'run.search', 'run.tc', 'run.sendAll']);
    expect(targets('sqaGenerate')).toEqual(['sqa.link', 'sqa.key', 'sqa.generate']);
  });

  it('tur lengkap dan "Fitur baru" berbagi objek langkah yang sama, bukan salinan teks', () => {
    const dash = COACH_STEPS_BY_MENU.dashboard;
    const dashNew = COACH_WHATS_NEW_BY_MENU.dashboard ?? [];
    expect([dash[1], dash[2], dash[3]]).toEqual(dashNew);
    expect(dash[1]).toBe(dashNew[0]);
    expect(dash[2]).toBe(dashNew[1]);
    expect(dash[3]).toBe(dashNew[2]);
    expect(COACH_STEPS_BY_MENU.profil[2]).toBe((COACH_WHATS_NEW_BY_MENU.profil ?? [])[0]);
  });

  it('tourStepsFor mengikuti keputusan planTour', () => {
    expect(tourStepsFor('dashboard', 'full')).toBe(COACH_STEPS_BY_MENU.dashboard);
    expect(tourStepsFor('dashboard', 'whatsNew')).toBe(COACH_WHATS_NEW_BY_MENU.dashboard);
    expect(tourStepsFor('profil', 'whatsNew')).toBe(COACH_WHATS_NEW_BY_MENU.profil);
    expect(tourStepsFor('dashboard', 'none')).toEqual([]);
    // Menu tanpa fitur baru tidak punya tur "Fitur baru".
    expect(tourStepsFor('workspace', 'whatsNew')).toEqual([]);
    expect(tourStepsFor('history', 'whatsNew')).toEqual([]);
    expect(tourStepsFor('workspace', 'full')).toBe(COACH_STEPS_BY_MENU.workspace);
  });
});

describe('teks langkah (Requirement 17.4)', () => {
  it.each(tours.map((t) => [t.name, t] as const))('%s: kunci mengikuti pola dan ada di id dan en', (_name, tour) => {
    tour.steps.forEach((s, i) => {
      const prefixes = tour.keyPrefix(i + 1, s);
      for (const [key, suffix] of [
        [s.titleKey, 'title'],
        [s.bodyKey, 'body'],
      ] as const) {
        expect(prefixes.some((p) => key.startsWith(p) && key.endsWith(`.${suffix}`))).toBe(true);
        expect(DICT.id[key]).toBeTruthy();
        expect(DICT.en[key]).toBeTruthy();
      }
    });
  });

  it('locale id dan en punya kunci coach.* identik dan tanpa kata SIT', () => {
    const keys = (d: Record<string, string>) => Object.keys(d).filter((k) => k.startsWith('coach.')).sort();
    expect(keys(DICT.id)).toEqual(keys(DICT.en));
    keys(DICT.id).forEach((k) => {
      expect(DICT.id[k]).not.toMatch(/\bSIT\b/);
      expect(DICT.en[k]).not.toMatch(/\bSIT\b/);
    });
  });

  it('setiap kunci langkah coach.* dipakai sebuah langkah (tanpa kunci yatim)', () => {
    const used = new Set<string>(['coach.next', 'coach.done', 'coach.skip', 'coach.stepOf']);
    for (const t of tours) {
      for (const s of t.steps) {
        used.add(s.titleKey);
        used.add(s.bodyKey);
      }
    }
    const unused = Object.keys(DICT.id).filter((k) => k.startsWith('coach.') && !used.has(k));
    expect(unused).toEqual([]);
  });
});

describe('resolveSteps dengan subset sasaran', () => {
  it('menjaga urutan langkah dan hanya memuat sasaran yang terdaftar', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...tours),
        // Panjang 6 = jumlah langkah terbanyak (tur lengkap Dashboard).
        fc.array(fc.boolean(), { minLength: 6, maxLength: 6 }),
        (tour, mask) => {
          const steps = tour.steps;
          const present = new Set(steps.filter((_, i) => mask[i]).map((s) => s.targetId));
          const resolved = resolveSteps(steps, (id) => present.has(id));
          const expected = steps.filter((s) => s.targetId === null || present.has(s.targetId));
          expect(resolved.map((s) => s.id)).toEqual(expected.map((s) => s.id));
        },
      ),
    );
  });
});
