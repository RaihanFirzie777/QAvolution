// Langkah tur coachmark per menu (Phase 10, Requirement 42.3) dan tur fitur baru (Phase 11 Part 2, Requirement 17).
// 3 sampai 4 langkah per tur, kecuali tur lengkap Dashboard (maksimum 6, Requirement 24.2) dan tur Pusat Bantuan `help`
// dan `helpMore` (maksimum 5, Requirement 30.3). targetId mengacu ke <CoachTarget id="..."> di layar itu (atau item tab bar
// `tab.<menu>`). Langkah dengan sasaran yang tidak terpasang (mis. tanpa SC Page) dilewati oleh resolveSteps.
// targetId null = kartu di tengah tanpa sorotan (dipakai satu kali, untuk penjelasan yang tidak punya elemen sendiri).
//
// - COACH_STEPS_BY_MENU: tur lengkap per menu. Dashboard dan Profile sudah memuat langkah fitur baru
//   (pengguna baru melihatnya sekali dan penanda v1, v2, dan v3 untuk Dashboard disimpan bersama).
// - COACH_WHATS_NEW_BY_MENU: hanya langkah fitur baru, untuk pengguna yang sudah menyelesaikan tur lama (v1).
// - COACH_SCREEN_STEPS: tur mini per layar baru (penanda per layar).
// - DASHBOARD_MENU_TOUR: tur mini item menu "+ New Project", berjalan saat tombol pertama kali diketuk (4 langkah).
// - WORKSPACE_FAB_TOUR: tur mini Menu_FAB Workspace, berjalan saat FAB pertama kali diketuk (4 langkah).
// - DEFECT_FAB_TOUR: tur mini FAB Defect Tracker, berjalan saat FAB pertama kali diketuk (3 langkah).
import {
  hasWhatsNew,
  type CoachMenu,
  type CoachStep,
  type ScreenTourId,
  type TourPlan,
} from '../utils/coachmark';

/**
 * Fitur baru Dashboard (kunci coach.dashboard.new.<n>, penanda v3): tombol + New Project, tabel project terbaru, dan
 * tautan ke Workspace. Tur ini berhenti di tombol dan tidak membuka menu: item menu dijelaskan oleh DASHBOARD_MENU_TOUR
 * yang berjalan saat user mengetuk tombol.
 */
export const DASHBOARD_WHATS_NEW: CoachStep[] = [
  { id: 'dashboard.new.1', targetId: 'dash.newProject', titleKey: 'coach.dashboard.new.1.title', bodyKey: 'coach.dashboard.new.1.body', scroll: true },
  { id: 'dashboard.new.2', targetId: 'dash.recent', titleKey: 'coach.dashboard.new.2.title', bodyKey: 'coach.dashboard.new.2.body', scroll: true },
  { id: 'dashboard.new.3', targetId: 'dash.viewAll', titleKey: 'coach.dashboard.new.3.title', bodyKey: 'coach.dashboard.new.3.body', scroll: true },
];

/**
 * Lingkup tur mini menu "+ New Project". Tur ini bukan tur menu dan bukan tur layar: ia berjalan saat user pertama kali
 * mengetuk tombol, dan penandanya `coachKey(DASHBOARD_MENU_SCOPE)` = qavolution.coach.dashboard.menu.v1. Memakai kunci
 * ini (bukan 'dashboard') mencegah penanda v1 Dashboard ikut tersimpan. Aksi openMenu/closeMenu didaftarkan di
 * lingkup yang sama oleh DashboardScreen.
 */
export const DASHBOARD_MENU_SCOPE = 'dashboard.menu';

/**
 * Tur mini item menu (kunci coach.dashboard.menu.<n>): Manual, Generate, Collab - Join Project, Restore From SC Page
 * (Creator). Menu terbuka karena user mengetuk tombol; `before` openMenu memastikan sasaran terpasang dan membuat
 * teardown menutup menu bila tur dilewati di tengah. Langkah terakhir menutup menu lewat `after` closeMenu.
 */
export const DASHBOARD_MENU_TOUR: CoachStep[] = [
  { id: 'dashboard.menu.1', targetId: 'dash.menuManual', titleKey: 'coach.dashboard.menu.1.title', bodyKey: 'coach.dashboard.menu.1.body', before: 'openMenu' },
  { id: 'dashboard.menu.2', targetId: 'dash.menuGenerate', titleKey: 'coach.dashboard.menu.2.title', bodyKey: 'coach.dashboard.menu.2.body', before: 'openMenu' },
  { id: 'dashboard.menu.3', targetId: 'dash.menuCollab', titleKey: 'coach.dashboard.menu.3.title', bodyKey: 'coach.dashboard.menu.3.body', before: 'openMenu' },
  { id: 'dashboard.menu.4', targetId: 'dash.menuRestore', titleKey: 'coach.dashboard.menu.4.title', bodyKey: 'coach.dashboard.menu.4.body', before: 'openMenu', after: 'closeMenu' },
];

/**
 * Lingkup tur mini Menu_FAB Workspace (Phase 11 Part 4, Requirement 29.2). Penanda `coachKey(WORKSPACE_FAB_SCOPE)` =
 * qavolution.coach.workspace.fab.v1, terpisah dari penanda tur lengkap Workspace. Aksi openMenu/closeMenu didaftarkan
 * di lingkup yang sama oleh WorkspaceFab.
 */
export const WORKSPACE_FAB_SCOPE = 'workspace.fab';

/**
 * Tur mini Menu_FAB (kunci coach.workspace.fab.<n>): tombol FAB, Doc Trasher, SQA Generate, lalu Export PDF (Phase 12,
 * Requirement 39.3). Menu terbuka karena
 * user mengetuk FAB. Semua langkah memakai `before` openMenu (termasuk langkah tombol, saat menu sudah terbuka) agar
 * teardown menutup menu bila tur dilewati atau ditutup dengan back di langkah mana pun. Langkah terakhir menutup menu
 * lewat `after` closeMenu.
 */
export const WORKSPACE_FAB_TOUR: CoachStep[] = [
  { id: 'workspace.fab.1', targetId: 'ws.fab', titleKey: 'coach.workspace.fab.1.title', bodyKey: 'coach.workspace.fab.1.body', before: 'openMenu' },
  { id: 'workspace.fab.2', targetId: 'ws.fabTrasher', titleKey: 'coach.workspace.fab.2.title', bodyKey: 'coach.workspace.fab.2.body', before: 'openMenu' },
  { id: 'workspace.fab.3', targetId: 'ws.fabSqa', titleKey: 'coach.workspace.fab.3.title', bodyKey: 'coach.workspace.fab.3.body', before: 'openMenu' },
  { id: 'workspace.fab.4', targetId: 'ws.fabExport', titleKey: 'coach.workspace.fab.4.title', bodyKey: 'coach.workspace.fab.4.body', before: 'openMenu', after: 'closeMenu' },
];

/**
 * Lingkup tur mini FAB Defect Tracker (Phase 12 Part 2, Requirement 57.3 sampai 57.5). Penanda
 * `coachKey(DEFECT_FAB_SCOPE)` = qavolution.coach.history.fab.v1, terpisah dari penanda tur lengkap history. Aksi
 * openMenu/closeMenu didaftarkan di lingkup yang sama oleh ActionFab (lewat DefectFab).
 */
export const DEFECT_FAB_SCOPE = 'history.fab';

/**
 * Tur mini FAB Defect (kunci coach.history.fab.<n>): tombol FAB, Manual, lalu Generate. Pola sama dengan
 * WORKSPACE_FAB_TOUR: semua langkah memakai `before` openMenu agar teardown menutup menu di langkah mana pun, dan
 * langkah terakhir menutup menu lewat `after` closeMenu.
 */
export const DEFECT_FAB_TOUR: CoachStep[] = [
  { id: 'history.fab.1', targetId: 'hist.fab', titleKey: 'coach.history.fab.1.title', bodyKey: 'coach.history.fab.1.body', before: 'openMenu' },
  { id: 'history.fab.2', targetId: 'hist.fabManual', titleKey: 'coach.history.fab.2.title', bodyKey: 'coach.history.fab.2.body', before: 'openMenu' },
  { id: 'history.fab.3', targetId: 'hist.fabGenerate', titleKey: 'coach.history.fab.3.title', bodyKey: 'coach.history.fab.3.body', before: 'openMenu', after: 'closeMenu' },
];
/**
 * Fitur baru Profile (kunci coach.profil.new.<n>): Pusat Bantuan, PAT Confluence, dan PAT Jira. Doc Trasher dipindah
 * ke FAB Workspace (Phase 11 Part 4, Requirement 29.3), jadi `prof.trasher` tidak dipakai lagi.
 */
export const PROFIL_WHATS_NEW: CoachStep[] = [
  {
    id: 'profil.new.1',
    targetId: 'prof.help',
    titleKey: 'coach.profil.new.1.title',
    bodyKey: 'coach.profil.new.1.body',
    scroll: true,
  },
  {
    id: 'profil.new.2',
    targetId: 'prof.patConfluence',
    titleKey: 'coach.profil.new.2.title',
    bodyKey: 'coach.profil.new.2.body',
    scroll: true,
  },
  {
    id: 'profil.new.3',
    targetId: 'prof.patJira',
    titleKey: 'coach.profil.new.3.title',
    bodyKey: 'coach.profil.new.3.body',
    scroll: true,
  },
];

export const COACH_STEPS_BY_MENU: Record<CoachMenu, CoachStep[]> = {
  // Tur lengkap Dashboard: pilih produk, tombol + New Project (berhenti di tombol, menu tidak dibuka), tabel project
  // terbaru, dan tautan Workspace. Maksimum 6 langkah (Requirement 24.2); tur lain 3 sampai 4.
  dashboard: [
    { id: 'dashboard.1', targetId: 'dash.product', titleKey: 'coach.dashboard.1.title', bodyKey: 'coach.dashboard.1.body' },
    DASHBOARD_WHATS_NEW[0],
    DASHBOARD_WHATS_NEW[1],
    DASHBOARD_WHATS_NEW[2],
    { id: 'dashboard.5', targetId: 'dash.sprint', titleKey: 'coach.dashboard.5.title', bodyKey: 'coach.dashboard.5.body', scroll: true },
  ],
  // Tur lengkap Workspace: ringkasan, daftar project, FAB (berhenti di tombol, Menu_FAB tidak dibuka; item menu
  // dijelaskan WORKSPACE_FAB_TOUR saat user mengetuk FAB), lalu tab Dashboard (Requirement 29.1).
  workspace: [
    { id: 'workspace.1', targetId: 'ws.summary', titleKey: 'coach.workspace.1.title', bodyKey: 'coach.workspace.1.body' },
    { id: 'workspace.2', targetId: 'ws.projects', titleKey: 'coach.workspace.2.title', bodyKey: 'coach.workspace.2.body', scroll: true },
    { id: 'workspace.3', targetId: 'ws.fab', titleKey: 'coach.workspace.3.title', bodyKey: 'coach.workspace.3.body' },
    { id: 'workspace.4', targetId: 'tab.dashboard', titleKey: 'coach.workspace.4.title', bodyKey: 'coach.workspace.4.body' },
  ],
  history: [
    { id: 'history.1', targetId: 'hist.fab', titleKey: 'coach.history.1.title', bodyKey: 'coach.history.1.body' },
    { id: 'history.2', targetId: 'hist.actions', titleKey: 'coach.history.2.title', bodyKey: 'coach.history.2.body' },
    { id: 'history.3', targetId: 'hist.charts', titleKey: 'coach.history.3.title', bodyKey: 'coach.history.3.body', scroll: true },
    { id: 'history.4', targetId: 'hist.table', titleKey: 'coach.history.4.title', bodyKey: 'coach.history.4.body', scroll: true },
  ],
  // Tur lengkap Profile: kedua PAT lalu submenu Pusat Bantuan. Doc Trasher ada di FAB Workspace (Requirement 29.3).
  profil: [
    { id: 'profil.1', targetId: 'prof.patConfluence', titleKey: 'coach.profil.1.title', bodyKey: 'coach.profil.1.body', scroll: true },
    { id: 'profil.2', targetId: 'prof.patJira', titleKey: 'coach.profil.2.title', bodyKey: 'coach.profil.2.body', scroll: true },
    PROFIL_WHATS_NEW[0],
  ],
};

/** Tur "Fitur baru" per menu yang punya fitur baru (penanda v2). */
export const COACH_WHATS_NEW_BY_MENU: Partial<Record<CoachMenu, CoachStep[]>> = {
  dashboard: DASHBOARD_WHATS_NEW,
  profil: PROFIL_WHATS_NEW,
};

/** Tur mini per layar baru (kunci coach.screen.<id>.<n>). Sasaran dipasang di layar yang bersangkutan. */
export const COACH_SCREEN_STEPS: Record<ScreenTourId, CoachStep[]> = {
  // Pusat Bantuan (Requirement 30.3): dua tur berurutan, maksimum 5 langkah masing-masing. `help` menyorot lima bagian
  // pertama; `helpMore` menyorot bagian sisanya dan mulai setelah `help` berakhir (atau saat layar dibuka bila `help`
  // sudah pernah dilihat). Sasaran dipasang lewat COACH_ID_OF_SECTION di HelpCenterScreen.
  help: [
    { id: 'screen.help.1', targetId: 'help.sections', titleKey: 'coach.screen.help.1.title', bodyKey: 'coach.screen.help.1.body' },
    { id: 'screen.help.2', targetId: 'help.project', titleKey: 'coach.screen.help.2.title', bodyKey: 'coach.screen.help.2.body', scroll: true },
    { id: 'screen.help.3', targetId: 'help.template', titleKey: 'coach.screen.help.3.title', bodyKey: 'coach.screen.help.3.body', scroll: true },
    { id: 'screen.help.4', targetId: 'help.collab', titleKey: 'coach.screen.help.4.title', bodyKey: 'coach.screen.help.4.body', scroll: true },
    { id: 'screen.help.5', targetId: 'help.defect', titleKey: 'coach.screen.help.5.title', bodyKey: 'coach.screen.help.5.body', scroll: true },
  ],
  helpMore: [
    { id: 'screen.helpMore.1', targetId: 'help.evidence', titleKey: 'coach.screen.helpMore.1.title', bodyKey: 'coach.screen.helpMore.1.body', scroll: true },
    { id: 'screen.helpMore.2', targetId: 'help.trasher', titleKey: 'coach.screen.helpMore.2.title', bodyKey: 'coach.screen.helpMore.2.body', scroll: true },
    { id: 'screen.helpMore.3', targetId: 'help.sqa', titleKey: 'coach.screen.helpMore.3.title', bodyKey: 'coach.screen.helpMore.3.body', scroll: true },
    { id: 'screen.helpMore.4', targetId: 'help.delete', titleKey: 'coach.screen.helpMore.4.title', bodyKey: 'coach.screen.helpMore.4.body', scroll: true },
    { id: 'screen.helpMore.5', targetId: 'help.faq', titleKey: 'coach.screen.helpMore.5.title', bodyKey: 'coach.screen.helpMore.5.body', scroll: true },
  ],
  // Tur mulai saat layar dibuka, jadi hanya elemen yang sudah ada saat itu yang disorot. Daftar Test Set, pilihan
  // hapus, dan tombol hapus baru muncul setelah pencarian; penjelasannya ada di langkah peringatan dan pencarian.
  trasher: [
    { id: 'screen.trasher.1', targetId: 'trasher.intro', titleKey: 'coach.screen.trasher.1.title', bodyKey: 'coach.screen.trasher.1.body' },
    { id: 'screen.trasher.2', targetId: 'trasher.epic', titleKey: 'coach.screen.trasher.2.title', bodyKey: 'coach.screen.trasher.2.body' },
    { id: 'screen.trasher.3', targetId: 'trasher.search', titleKey: 'coach.screen.trasher.3.title', bodyKey: 'coach.screen.trasher.3.body' },
  ],
  shareImport: [
    { id: 'screen.shareImport.1', targetId: 'si.link', titleKey: 'coach.screen.shareImport.1.title', bodyKey: 'coach.screen.shareImport.1.body' },
    { id: 'screen.shareImport.2', targetId: 'si.paste', titleKey: 'coach.screen.shareImport.2.title', bodyKey: 'coach.screen.shareImport.2.body' },
    { id: 'screen.shareImport.3', targetId: 'si.read', titleKey: 'coach.screen.shareImport.3.title', bodyKey: 'coach.screen.shareImport.3.body' },
  ],
  // Mode restore (Restore From SC Page, Creator): tanpa langkah kolom kode karena restore tidak memakai kode.
  restoreImport: [
    { id: 'screen.restoreImport.1', targetId: 'si.link', titleKey: 'coach.screen.restoreImport.1.title', bodyKey: 'coach.screen.restoreImport.1.body' },
    { id: 'screen.restoreImport.2', targetId: 'si.paste', titleKey: 'coach.screen.restoreImport.2.title', bodyKey: 'coach.screen.restoreImport.2.body' },
    { id: 'screen.restoreImport.3', targetId: 'si.read', titleKey: 'coach.screen.restoreImport.3.title', bodyKey: 'coach.screen.restoreImport.3.body' },
  ],
  // Hanya untuk project yang punya SC Page (layar memberi `ready` false untuk project lain). Phase 12 (Requirement 39.1,
  // 39.2): langkah Preview SC Page di depan, penanda naik ke v2 (SCREEN_TOUR_VERSIONS). Kunci langkah lama tidak
  // dinomori ulang; langkah baru memakai kunci coach.screen.projectDetail.preview.*.
  // Phase 13 (Requirement 80.1): tata letak baru. Langkah Preview dan Share diganti kartu ringkasan, tombol split
  // (menjelaskan Sheet_Aksi_Proyek), dan Section_Jira; penanda naik ke v3.
  // Phase 13 Part 2 (Requirement 89.1): ⋮ di header (pd.more), tombol Continue tunggal, chip (pd.chips), dan
  // Recent Activity atau kartu Test Cases (pd.activity); langkah Section_Jira, Collaborators, dan Hapus dihapus;
  // penanda naik ke v4.
  projectDetail: [
    { id: 'screen.projectDetail.summary', targetId: 'pd.summary', titleKey: 'coach.screen.projectDetail.summary.title', bodyKey: 'coach.screen.projectDetail.summary.body' },
    { id: 'screen.projectDetail.continue', targetId: 'pd.continue', titleKey: 'coach.screen.projectDetail.continue.title', bodyKey: 'coach.screen.projectDetail.continue.body' },
    { id: 'screen.projectDetail.more', targetId: 'pd.more', titleKey: 'coach.screen.projectDetail.more.title', bodyKey: 'coach.screen.projectDetail.more.body' },
    { id: 'screen.projectDetail.chips', targetId: 'pd.chips', titleKey: 'coach.screen.projectDetail.chips.title', bodyKey: 'coach.screen.projectDetail.chips.body', scroll: true },
    { id: 'screen.projectDetail.activity', targetId: 'pd.activity', titleKey: 'coach.screen.projectDetail.activity.title', bodyKey: 'coach.screen.projectDetail.activity.body', scroll: true },
  ],
  // Form project Manual (+ New Project > Manual): link folder Confluence, Jira Xray Epic, Jira Task, lalu cara
  // menyimpan. Phase 12 Part 2 (Requirement 57.6, 57.7): langkah Jira Task disisipkan dengan id baru
  // screen.newProject.4 tanpa menomori ulang id lama, penanda naik ke v2 (SCREEN_TOUR_VERSIONS).
  newProject: [
    { id: 'screen.newProject.1', targetId: 'np.folder', titleKey: 'coach.screen.newProject.1.title', bodyKey: 'coach.screen.newProject.1.body' },
    { id: 'screen.newProject.2', targetId: 'np.epic', titleKey: 'coach.screen.newProject.2.title', bodyKey: 'coach.screen.newProject.2.body' },
    { id: 'screen.newProject.4', targetId: 'np.jiraTask', titleKey: 'coach.screen.newProject.4.title', bodyKey: 'coach.screen.newProject.4.body', scroll: true },
    { id: 'screen.newProject.3', targetId: 'np.actions', titleKey: 'coach.screen.newProject.3.title', bodyKey: 'coach.screen.newProject.3.body', scroll: true },
  ],
  // Generate Project: data project, lalu dua sumber test case (file CSV atau link spreadsheet).
  projectImport: [
    { id: 'screen.projectImport.1', targetId: 'imp.form', titleKey: 'coach.screen.projectImport.1.title', bodyKey: 'coach.screen.projectImport.1.body' },
    { id: 'screen.projectImport.2', targetId: 'imp.file', titleKey: 'coach.screen.projectImport.2.title', bodyKey: 'coach.screen.projectImport.2.body', scroll: true },
    { id: 'screen.projectImport.3', targetId: 'imp.link', titleKey: 'coach.screen.projectImport.3.title', bodyKey: 'coach.screen.projectImport.3.body', scroll: true },
  ],
  // Editor test case. Tombol tambah hanya ada di project Draft; langkah itu dilewati bila tidak terpasang.
  // Phase 13 Draft Redesign (Requirement 96.1): langkah Tinjau (ed.review) diganti ⋮ di header (ed.more) dan tombol
  // "Approve & Continue" yang menempel di bawah (ed.approve, selalu terlihat, jadi tanpa gulir). Tur Review dihapus
  // bersama layarnya; penanda editor naik ke v2.
  editor: [
    { id: 'screen.editor.1', targetId: 'ed.list', titleKey: 'coach.screen.editor.1.title', bodyKey: 'coach.screen.editor.1.body' },
    { id: 'screen.editor.2', targetId: 'ed.add', titleKey: 'coach.screen.editor.2.title', bodyKey: 'coach.screen.editor.2.body', scroll: true },
    { id: 'screen.editor.more', targetId: 'ed.more', titleKey: 'coach.screen.editor.more.title', bodyKey: 'coach.screen.editor.more.body' },
    { id: 'screen.editor.approve', targetId: 'ed.approve', titleKey: 'coach.screen.editor.approve.title', bodyKey: 'coach.screen.editor.approve.body' },
  ],
  // Testing (run): progres dan aksi cepat, hasil per test case, lalu kirim semua. Phase 13 (Requirement 80.4): langkah
  // halaman SC dan kolaborasi (run.link) dihapus karena card-nya pindah ke Detail Project; penanda naik ke v2.
  // Phase 13 Part 2 (Requirement 89.2): langkah pencarian dan chip filter (run.search) tepat di bawah baris progres,
  // urut dari atas ke bawah; penanda naik ke v3.
  run: [
    { id: 'screen.run.1', targetId: 'run.progress', titleKey: 'coach.screen.run.1.title', bodyKey: 'coach.screen.run.1.body' },
    { id: 'screen.run.search', targetId: 'run.search', titleKey: 'coach.screen.run.search.title', bodyKey: 'coach.screen.run.search.body' },
    { id: 'screen.run.3', targetId: 'run.tc', titleKey: 'coach.screen.run.3.title', bodyKey: 'coach.screen.run.3.body', scroll: true },
    { id: 'screen.run.4', targetId: 'run.sendAll', titleKey: 'coach.screen.run.4.title', bodyKey: 'coach.screen.run.4.body', scroll: true },
  ],
  // SQA Generate (FAB Workspace): link SC_Page, Project_Key_SQA, lalu tombol Generate (Requirement 29.4).
  sqaGenerate: [
    { id: 'screen.sqaGenerate.1', targetId: 'sqa.link', titleKey: 'coach.screen.sqaGenerate.1.title', bodyKey: 'coach.screen.sqaGenerate.1.body' },
    { id: 'screen.sqaGenerate.2', targetId: 'sqa.key', titleKey: 'coach.screen.sqaGenerate.2.title', bodyKey: 'coach.screen.sqaGenerate.2.body', scroll: true },
    { id: 'screen.sqaGenerate.3', targetId: 'sqa.generate', titleKey: 'coach.screen.sqaGenerate.3.title', bodyKey: 'coach.screen.sqaGenerate.3.body', scroll: true },
  ],
};

/** Langkah yang dijalankan untuk keputusan planTour. 'none' (atau menu tanpa fitur baru) tidak punya langkah. */
export function tourStepsFor(menu: CoachMenu, plan: TourPlan): CoachStep[] {
  if (plan === 'full') return COACH_STEPS_BY_MENU[menu];
  if (plan === 'whatsNew' && hasWhatsNew(menu)) return COACH_WHATS_NEW_BY_MENU[menu] ?? [];
  return [];
}
