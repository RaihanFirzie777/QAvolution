// Phase 10 task 42.2: tes sumber, tiap sasaran langkah coachmark terpasang di layar yang bersangkutan.
// Phase 11 Part 2 task 25.1: sasaran tur "Fitur baru" dan tur mini per layar baru (Requirement 17).
import * as fs from 'fs';
import * as path from 'path';

import {
  COACH_SCREEN_STEPS,
  COACH_STEPS_BY_MENU,
  COACH_WHATS_NEW_BY_MENU,
  DASHBOARD_MENU_TOUR,
  DEFECT_FAB_TOUR,
  WORKSPACE_FAB_TOUR,
} from '../../../constants/coachSteps';
import { helpSections } from '../../../constants/help';
import { MAIN_TABS } from '../../../navigation/MainTabBar';
import { NEW_PROJECT_MENU_ITEMS } from '../../../utils/newProjectMenu';
import { DEFECT_FAB_ITEMS, DEFECT_FAB_TARGET } from '../../../utils/defectFab';
import { WORKSPACE_FAB_ITEMS, WORKSPACE_FAB_TARGET } from '../../../utils/workspaceFab';
import { COACH_MENUS, SCREEN_TOUR_IDS, type CoachMenu, type ScreenTourId } from '../../../utils/coachmark';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const SCREEN_OF: Record<CoachMenu, string> = {
  dashboard: 'screens/DashboardScreen.tsx',
  workspace: 'screens/WorkspaceScreen.tsx',
  history: 'screens/DefectTrackerScreen.tsx',
  profil: 'screens/ProfileScreen.tsx',
};

const FILE_OF_SCREEN: Record<ScreenTourId, string> = {
  help: 'screens/HelpCenterScreen.tsx',
  trasher: 'screens/DocTrasherScreen.tsx',
  shareImport: 'screens/scenario/ScenarioShareImportScreen.tsx',
  restoreImport: 'screens/scenario/ScenarioShareImportScreen.tsx',
  projectDetail: 'screens/ProjectDetailScreen.tsx',
  newProject: 'screens/scenario/NewProjectScreen.tsx',
  projectImport: 'screens/scenario/ScenarioImportScreen.tsx',
  editor: 'screens/scenario/ScenarioEditorScreen.tsx',
  run: 'screens/scenario/ScenarioRunScreen.tsx',
  sqaGenerate: 'screens/SqaGenerateScreen.tsx',
  helpMore: 'screens/HelpCenterScreen.tsx',
};

describe('sasaran coachmark terpasang', () => {
  const tabBar = read('navigation/MainTabBar.tsx');

  for (const menu of COACH_MENUS) {
    it(`menu ${menu}: tiap targetId (tur lengkap dan fitur baru) muncul sebagai CoachTarget di layar atau tab bar`, () => {
      const screen = read(SCREEN_OF[menu]);
      for (const step of [...COACH_STEPS_BY_MENU[menu], ...(COACH_WHATS_NEW_BY_MENU[menu] ?? [])]) {
        if (step.targetId === null) continue;
        const id = step.targetId;
        if (id.startsWith('tab.')) {
          expect(tabBar).toContain('id={`tab.${tab.key}`}');
          expect(MAIN_TABS.map((t) => `tab.${t.key}`)).toContain(id);
        } else if (id === WORKSPACE_FAB_TARGET) {
          // FAB Workspace dirender oleh WorkspaceFab (di dalam View root WorkspaceScreen) lewat ActionFab generik.
          expect(read('components/WorkspaceFab.tsx')).toContain('fabTargetId={WORKSPACE_FAB_TARGET}');
          expect(read('components/ActionFab.tsx')).toContain('<CoachTarget id={fabTargetId}>');
          expect(screen).toContain('<WorkspaceFab ');
        } else if (id === DEFECT_FAB_TARGET) {
          // FAB Defect dirender oleh DefectFab (di dalam Screen DefectTrackerScreen) lewat ActionFab generik.
          expect(read('components/defect/DefectFab.tsx')).toContain('fabTargetId={DEFECT_FAB_TARGET}');
          expect(read('components/ActionFab.tsx')).toContain('<CoachTarget id={fabTargetId}>');
          expect(screen).toContain('<DefectFab ');
        } else if (id.startsWith('dash.menu')) {
          // Item Menu_New_Project dirender dari NEW_PROJECT_MENU_ITEMS dan hanya terpasang saat menu terbuka.
          expect(NEW_PROJECT_MENU_ITEMS.map((i) => i.targetId)).toContain(id);
          expect(screen).toContain('<CoachTarget key={item.key} id={item.targetId}>');
        } else {
          expect(screen).toContain(`<CoachTarget id="${id}"`);
        }
      }
    });

    it(`menu ${menu}: layar mendaftarkan penggulir coachmark ke ScrollView`, () => {
      const screen = read(SCREEN_OF[menu]);
      expect(screen).toContain(`useCoachScroller('${menu}')`);
      expect(screen).toContain('{...coachScroll}');
    });
  }

  it('Dashboard: tombol New Project dan menunya punya CoachTarget; id lama dihapus (Requirement 24.4)', () => {
    const screen = read('screens/DashboardScreen.tsx');
    expect(screen).toContain('<CoachTarget id="dash.newProject">');
    expect(screen).toContain('<CoachTarget id="dash.product">');
    expect(screen).toContain('<CoachTarget id="dash.recent">');
    expect(screen).toContain('<CoachTarget id="dash.viewAll">');
    for (const old of ['dash.createManual', 'dash.generate', 'dash.collabImport', 'dash.newScenario"', 'dash.myScenarios']) {
      expect(screen).not.toContain(old);
    }
  });

  it('Dashboard: semua targetId tur Dashboard terdaftar di layar (tombol, atau item menu lewat NEW_PROJECT_MENU_ITEMS)', () => {
    const screen = read('screens/DashboardScreen.tsx');
    const menuIds = NEW_PROJECT_MENU_ITEMS.map((i) => i.targetId);
    for (const step of [
      ...COACH_STEPS_BY_MENU.dashboard,
      ...(COACH_WHATS_NEW_BY_MENU.dashboard ?? []),
      ...DASHBOARD_MENU_TOUR,
    ]) {
      const id = step.targetId as string;
      expect(menuIds.includes(id) || screen.includes(`<CoachTarget id="${id}">`)).toBe(true);
    }
  });

  it('Dashboard: mendaftarkan aksi openMenu dan closeMenu di lingkup tur mini, dilepas saat unmount (Requirement 24.1)', () => {
    const screen = read('screens/DashboardScreen.tsx');
    expect(screen).toContain('registerCoachActions(DASHBOARD_MENU_SCOPE, {');
    expect(screen).not.toContain("registerCoachActions('dashboard', {");
    expect(screen).toContain('openMenu: () => openMenuRef.current()');
    expect(screen).toContain('closeMenu: () => setMenuOpen(false)');
    // useEffect mengembalikan fungsi pelepas dari registerCoachActions.
    expect(screen).toMatch(/useEffect\(\s*\(\) =>\s*registerCoachActions\(/);
  });

  it('Dashboard: tur mini item menu dimulai saat menu terbuka dan penanda belum ada, sekali per kemunculan layar', () => {
    const screen = read('screens/DashboardScreen.tsx');
    expect(screen).toContain('loadCoachSeen(DASHBOARD_MENU_SCOPE)');
    expect(screen).toContain("startTour(DASHBOARD_MENU_SCOPE, DASHBOARD_MENU_TOUR, 'screen')");
    expect(screen).toMatch(/if \(!menuOpen \|\| menuTourStartedRef\.current \|\| coachBusy\) return undefined;/);
    expect(screen).toMatch(/menuTourStartedRef\.current = true;\s*startTour\(/);
    // Menunggu item terpasang; banner persetujuan dan overlay lain menahan tur (menu sendiri satu entri OverlayStack).
    expect(screen).toContain('MENU_TOUR_DELAY_MS');
    expect(screen).toContain('bannerShown || overlayStack.count() > 1 || coachBusyRef.current');
    expect(screen).toContain('shouldStartTour({ seen, ready: true, blocked })');
    // Tidak memakai startTour('dashboard', ...): itu akan menyimpan penanda v1 Dashboard.
    expect(screen).not.toMatch(/startTour\('dashboard'/);
  });

  it('Dashboard: selama tur berjalan tombol New Project dan item menu tidak merespons ketukan', () => {
    const screen = read('screens/DashboardScreen.tsx');
    expect(screen).toMatch(/const toggleNewProjectMenu = \(\) => \{\s*if \(coachBusy\) return;/);
    expect(screen).toMatch(/const pickMenuItem = \(key: NewProjectMenuKey\) => \{\s*if \(coachBusyRef\.current\) return;/);
    expect(screen).toContain('const coachBusy = coachActive !== null;');
  });

  it('Profile: kartu Confluence dan Jira punya CoachTarget terpisah; prof.pat dihapus (Requirement 48.1)', () => {
    const screen = read('screens/ProfileScreen.tsx');
    expect(screen).toMatch(/<CoachTarget id="prof\.patConfluence">\s*<ConfluenceSettingsCard/);
    expect(screen).toMatch(/<CoachTarget id="prof\.patJira">\s*<JiraSettingsCard/);
    expect(screen).not.toContain('prof.pat"');
  });

  it('Profile: baris Pusat Bantuan dibungkus CoachTarget; Doc Trasher tidak lagi di Profile (Requirement 25.4)', () => {
    const screen = read('screens/ProfileScreen.tsx');
    expect(screen).toMatch(
      /<CoachTarget id="prof\.help">\s*<HelpMenuCard onPress=\{\(\) => setHelpOpen\(true\)\} \/>\s*<\/CoachTarget>/,
    );
    expect(screen).not.toContain('prof.trasher');
    expect(screen).not.toContain('DocTrasherMenuCard');
    expect(screen).not.toContain('trasherOpen');
    // Sub-layar tetap dirender sendirian (tur tab Profile tidak berjalan di atasnya).
    expect(screen).toContain('if (helpOpen) return <HelpCenterScreen');
  });

  it('Workspace: FAB dan item Menu_FAB punya CoachTarget; Doc Trasher sub-layar Workspace (Requirement 25.1 sampai 25.3)', () => {
    const fab = read('components/WorkspaceFab.tsx');
    const actionFab = read('components/ActionFab.tsx');
    expect(fab).toContain('<ActionFab');
    expect(fab).toContain('fabTargetId={WORKSPACE_FAB_TARGET}');
    expect(fab).toContain('items={ENTRIES}');
    expect(fab).toContain('WORKSPACE_FAB_ITEMS.map');
    expect(actionFab).toContain('<CoachTarget id={fabTargetId}>');
    expect(actionFab).toContain('<CoachTarget key={item.key} id={item.targetId}>');
    expect(WORKSPACE_FAB_TARGET).toBe('ws.fab');
    expect(WORKSPACE_FAB_ITEMS.map((i) => i.targetId)).toEqual(['ws.fabTrasher', 'ws.fabSqa', 'ws.fabExport']);
    const screen = read('screens/WorkspaceScreen.tsx');
    expect(screen).toMatch(/<WorkspaceFab\s+onTrasher=\{openTrasher\}\s+onSqa=\{openSqa\}\s+onExport=\{openExport\}\s*\/>/);
    expect(screen).toContain('return <DocTrasherScreen session={session} onBack={() => setTrasherOpen(false)} />;');
  });

  it('Workspace: semua targetId tur mini Menu_FAB terpasang di WorkspaceFab (tombol, atau item lewat WORKSPACE_FAB_ITEMS)', () => {
    const itemIds = WORKSPACE_FAB_ITEMS.map((i) => i.targetId);
    for (const step of WORKSPACE_FAB_TOUR) {
      const id = step.targetId as string;
      expect(id === WORKSPACE_FAB_TARGET || itemIds.includes(id)).toBe(true);
    }
  });

  it('Workspace: WorkspaceFab mendaftarkan aksi openMenu dan closeMenu di lingkup tur mini, dilepas saat unmount (Requirement 29.2)', () => {
    // Penyambungan Workspace: lingkup dan tur mini diteruskan ke ActionFab; pendaftaran aksi ada di ActionFab.
    const ws = read('components/WorkspaceFab.tsx');
    expect(ws).toContain('tourScope={WORKSPACE_FAB_SCOPE}');
    expect(ws).toContain('tour={WORKSPACE_FAB_TOUR}');
    const fab = read('components/ActionFab.tsx');
    expect(fab).toContain('registerCoachActions(tourScope, {');
    expect(fab).not.toContain("registerCoachActions('workspace', {");
    expect(fab).toContain('openMenu: () => setMenuOpen(true)');
    expect(fab).toContain('closeMenu: () => setMenuOpen(false)');
    expect(fab).toMatch(/useEffect\(\s*\(\) =>\s*registerCoachActions\(/);
  });

  it('Workspace: tur mini Menu_FAB dimulai saat menu terbuka dan penanda belum ada, sekali per kemunculan FAB', () => {
    const ws = read('components/WorkspaceFab.tsx');
    expect(ws).toContain('tourScope={WORKSPACE_FAB_SCOPE}');
    expect(ws).toContain('tour={WORKSPACE_FAB_TOUR}');
    const fab = read('components/ActionFab.tsx');
    expect(fab).toContain('loadCoachSeen(tourScope)');
    expect(fab).toContain("startTour(tourScope, tour, 'screen')");
    expect(fab).toMatch(/if \(!menuOpen \|\| fabTourStartedRef\.current \|\| coachBusy\) return undefined;/);
    expect(fab).toMatch(/fabTourStartedRef\.current = true;\s*startTour\(/);
    // Menunggu item terpasang; banner persetujuan dan overlay lain menahan tur (menu sendiri satu entri OverlayStack).
    expect(fab).toContain('FAB_TOUR_DELAY_MS');
    expect(fab).toContain('bannerShown || overlayStack.count() > 1 || coachBusyRef.current');
    expect(fab).toContain('shouldStartTour({ seen, ready: true, blocked })');
    // Tidak memakai startTour('workspace', ...): itu akan menyimpan penanda v1 Workspace.
    expect(fab).not.toMatch(/startTour\('workspace'/);
    expect(ws).not.toMatch(/startTour\(/);
  });

  it('Workspace: selama tur berjalan FAB, penutup menu, dan item tidak merespons ketukan', () => {
    const fab = read('components/ActionFab.tsx');
    expect(fab).toContain('const coachBusy = coachActive !== null;');
    expect(fab).toMatch(/const toggleMenu = \(\) => \{\s*if \(coachBusy\) return;/);
    expect(fab).toMatch(/const closeMenu = \(\) => \{\s*if \(coachBusyRef\.current\) return;/);
    expect(fab).toMatch(
      /const pickItem = \(key: K, disabled: boolean\) => \{\s*if \(!canPickFabItem\(\{ coachBusy: coachBusyRef\.current, disabled \}\)\) return;/,
    );
    expect(fab).toContain('onPress={toggleMenu}');
    expect(fab).toContain('onPress={closeMenu}');
    // WorkspaceFab tidak menjalankan handler sendiri: pilihan selalu lewat pickItem ActionFab (onPick).
    expect(read('components/WorkspaceFab.tsx')).toContain('onPick={pickItem}');
  });

  it('Defect Tracker: hist.fab, hist.fabManual, dan hist.fabGenerate terpasang lewat DefectFab dan ActionFab (Requirement 54.1, 57.3)', () => {
    const fab = read('components/defect/DefectFab.tsx');
    const actionFab = read('components/ActionFab.tsx');
    expect(DEFECT_FAB_TARGET).toBe('hist.fab');
    expect(DEFECT_FAB_ITEMS.map((i) => i.targetId)).toEqual(['hist.fabManual', 'hist.fabGenerate']);
    // Tombol: fabTargetId; item: DEFECT_FAB_ITEMS diteruskan sebagai items lalu dirender lewat items.map.
    expect(fab).toContain('<ActionFab');
    expect(fab).toContain('fabTargetId={DEFECT_FAB_TARGET}');
    expect(fab).toContain('DEFECT_FAB_ITEMS.map');
    expect(fab).toContain('items={entries}');
    expect(actionFab).toContain('<CoachTarget id={fabTargetId}>');
    expect(actionFab).toContain('items.map');
    expect(actionFab).toContain('<CoachTarget key={item.key} id={item.targetId}>');
    const itemIds = DEFECT_FAB_ITEMS.map((i) => i.targetId);
    for (const step of DEFECT_FAB_TOUR) {
      const id = step.targetId as string;
      expect([id, id === DEFECT_FAB_TARGET || itemIds.includes(id)]).toEqual([id, true]);
    }
    // Aksi openMenu/closeMenu dan pemicu tur mini didaftarkan ActionFab di lingkup tur Defect.
    expect(fab).toContain('tourScope={DEFECT_FAB_SCOPE}');
    expect(fab).toContain('tour={DEFECT_FAB_TOUR}');
    expect(fab).toContain('onPick={pickItem}');
    const screen = read('screens/DefectTrackerScreen.tsx');
    expect(screen).toContain('<DefectFab canAct={canAct} onOpen={setTicketModal} />');
    expect(screen).not.toContain('hist.create');
  });

  it('Defect Tracker: semua sasaran Tur_History terpasang (FAB lewat DefectFab, Filter, grafik, tabel) (Requirement 57.1)', () => {
    const screen = read('screens/DefectTrackerScreen.tsx');
    expect(COACH_STEPS_BY_MENU.history.map((s) => s.targetId)).toEqual([
      DEFECT_FAB_TARGET,
      'hist.actions',
      'hist.charts',
      'hist.table',
    ]);
    // hist.fab: DefectFab dirender di dalam Screen sesudah Content (bukan di dalam ScrollView).
    expect(read('components/defect/DefectFab.tsx')).toContain('fabTargetId={DEFECT_FAB_TARGET}');
    expect(screen.indexOf('</Content>')).toBeLessThan(screen.indexOf('<DefectFab '));
    // hist.actions membungkus pencarian tiket dan tombol Filter (Requirement 71.1); hist.charts dan hist.table membungkus grafik dan tabel tiket.
    expect(screen).toMatch(/<CoachTarget id="hist\.actions">\s*<View style=\{ACTIONS_ROW\}>\s*<DefectSearchField[\s\S]*?<FilterButton/);
    expect(screen).toMatch(/<CoachTarget id="hist\.charts">\s*<DefectCharts /);
    expect(screen).toMatch(/<CoachTarget id="hist\.table">\s*<DefectIssueTable/);
    // Grafik dan tabel ada di dalam ScrollView (langkah scroll), Filter di atasnya.
    const content = screen.slice(screen.indexOf('<Content'), screen.indexOf('</Content>'));
    expect(content).toContain('{...coachScroll}');
    expect(content).toContain('<CoachTarget id="hist.actions">');
    expect(content).toContain('{data}');
  });

  it('Content meneruskan scrollRef ke ScrollView tanpa mengubah perilaku lama', () => {
    const ui = read('components/ui/index.tsx');
    expect(ui).toContain('scrollRef');
    expect(ui).toContain('ref={scrollRef}');
  });
});

describe('tur mini per layar baru (Requirement 17.2)', () => {
  for (const id of SCREEN_TOUR_IDS) {
    it(`layar ${id}: tiap targetId terpasang, penggulir terdaftar, dan useScreenTour dipakai`, () => {
      const src = read(FILE_OF_SCREEN[id]);
      for (const step of COACH_SCREEN_STEPS[id]) {
        expect(step.targetId).not.toBeNull();
        // Pusat Bantuan memetakan id bagian ke id sasaran (COACH_ID_OF_SECTION); layar lain memasang id langsung.
        const isHelp = id === 'help' || id === 'helpMore';
        expect(src).toContain(isHelp ? `'${step.targetId}'` : `id="${step.targetId}"`);
      }
      expect(src).toContain('{...coachScroll}');
      if (id === 'help' || id === 'helpMore') {
        // Satu ScrollView untuk kedua tur Pusat Bantuan: penggulir didaftarkan di lingkup help dan helpMore.
        expect(src).toContain("useCoachScroller(screenScope('help'), HELP_MORE_SCROLL_SCOPES)");
        expect(src).toContain("const HELP_MORE_SCROLL_SCOPES = [screenScope('helpMore')] as const;");
        expect(src).toMatch(new RegExp(`useScreenTour\\('${id}', COACH_SCREEN_STEPS\\.${id}, [^)]+\\)`));
      } else if (id === 'shareImport' || id === 'restoreImport') {
        // ScenarioShareImportScreen memilih tur menurut mode (shareImport atau restoreImport).
        expect(src).toContain("const tourId = mode === 'restore' ? 'restoreImport' : 'shareImport';");
        expect(src).toContain('useCoachScroller(screenScope(tourId))');
        expect(src).toMatch(/useScreenTour\(tourId, COACH_SCREEN_STEPS\[tourId\], [^)]+\)/);
      } else {
        expect(src).toContain(`useCoachScroller(screenScope('${id}'))`);
        expect(src).toMatch(new RegExp(`useScreenTour\\('${id}', COACH_SCREEN_STEPS\\.${id}, [^)]+\\)`));
      }
    });
  }

  it('Pusat Bantuan: setiap bagian punya sasaran (id lama help.sections, help.template, help.faq tetap) tanpa mengubah kartunya (Requirement 30.2)', () => {
    const src = read('screens/HelpCenterScreen.tsx');
    expect(src).toContain('const COACH_ID_OF_SECTION: Readonly<Record<HelpSectionId, string>> = {');
    for (const section of helpSections()) {
      const target = section.id === 'start' ? 'help.sections' : `help.${section.id}`;
      expect(src).toContain(`  ${section.id}: '${target}',`);
    }
    expect(src).toMatch(/start: 'help\.sections'/);
    expect(src).toMatch(/template: 'help\.template'/);
    expect(src).toMatch(/faq: 'help\.faq'/);
    // Semua kartu dibungkus CoachTarget.
    expect(src).toContain('return <CoachTarget id={coachId}>{card}</CoachTarget>;');
    // Sasaran kedua tur tidak tumpang tindih dan bersama-sama mencakup semua bagian.
    const all = [...COACH_SCREEN_STEPS.help, ...COACH_SCREEN_STEPS.helpMore].map((s) => s.targetId);
    expect(new Set(all).size).toBe(helpSections().length);
  });

  it('Pusat Bantuan: help lalu helpMore; helpMore menunggu help berakhir atau sudah dilihat, hostOverlays 1 (Requirement 30.3)', () => {
    const src = read('screens/HelpCenterScreen.tsx');
    // Dibuka lewat helpOpen di ProfileScreen yang terdaftar di OverlayStack: satu entri milik layar sendiri.
    expect(src).toContain("useScreenTour('help', COACH_SCREEN_STEPS.help, true, 1)");
    expect(src).toContain("useScreenTour('helpMore', COACH_SCREEN_STEPS.helpMore, helpMoreReady, 1)");
    expect(src).toContain("loadScreenSeen('help')");
    expect(src).toContain('if (tourEnded(prevMenuRef.current, activeMenu, HELP_SCOPE)) setHelpEnded(true);');
    expect(src).toMatch(
      /followUpTourReady\(\{\s*firstSeenAtOpen: helpSeenAtOpen,\s*firstEnded: helpEnded,\s*tourActive: activeMenu !== null,\s*\}\)/,
    );
    expect(src).toContain("const HELP_SCOPE = screenScope('help');");
    // Tur help dipasang lebih dulu agar keduanya tidak berebut saat layar dibuka.
    expect(src.indexOf("useScreenTour('help'")).toBeLessThan(src.indexOf("useScreenTour('helpMore'"));
  });

  it('Doc Trasher: peringatan, kolom link epic, dan tombol cari; tur menunggu status PAT terbaca', () => {
    const src = read('screens/DocTrasherScreen.tsx');
    expect(src).toMatch(/<CoachTarget id="trasher\.intro">\s*<Notice/);
    expect(src).toMatch(/<CoachTarget id="trasher\.epic">\s*<Field/);
    expect(src).toMatch(/<CoachTarget id="trasher\.search">\s*<Button/);
    expect(src).toContain("useScreenTour('trasher', COACH_SCREEN_STEPS.trasher, patSaved !== null, 1)");
  });

  it('SQA Generate: link, project key, dan tombol Generate; tur hanya saat form tampil (tidak saat berjalan), hostOverlays 1', () => {
    const src = read('screens/SqaGenerateScreen.tsx');
    expect(src).toMatch(/<CoachTarget id="sqa\.link">\s*<Field/);
    expect(src).toMatch(/<CoachTarget id="sqa\.key">\s*<Field/);
    expect(src).toMatch(/<CoachTarget id="sqa\.generate">\s*<Button/);
    // Dibuka dari Workspace lewat useBackClosable(sqaOpen): satu entri OverlayStack milik layar sendiri. Saat proses
    // berjalan, BackBlock menambah entri dan ready false, jadi tur tidak mulai.
    expect(src).toContain("useScreenTour('sqaGenerate', COACH_SCREEN_STEPS.sqaGenerate, phase === 'form', 1)");
    expect(src).toContain('<Content style={{ flex: 1 }} {...coachScroll}>');
  });

  it('Collab - Join Project dan Restore From SC Page (Creator): kolom link, tombol Tempel, dan tombol Baca halaman', () => {
    const src = read('screens/scenario/ScenarioShareImportScreen.tsx');
    expect(src).toMatch(/<CoachTarget id="si\.link">\s*<Field/);
    expect(src).toMatch(/<CoachTarget id="si\.paste">\s*<Button/);
    expect(src).toMatch(/<CoachTarget id="si\.read">\s*<Button/);
  });

  it('Detail project: ⋮ di header, tombol Continue, chip, aktivitas; Collaborators hanya dengan SC Page', () => {
    const src = read('screens/ProjectDetailScreen.tsx');
    // Phase 13 (Requirement 75.12, 80.2): tombol Preview dan Share pindah ke Sheet_Aksi_Proyek; pd.continue tepat
    // setelah pd.summary. Phase 13 Part 2 (Requirement 82.2, 82.5, 83.1, 85.1, 88): ⋮ (pd.more) di header membuka
    // sheet; tombol Continue tunggal; chip Jira, Set, Collaborators (pd.chips); aktivitas atau Test Cases (pd.activity).
    expect(src).not.toContain('<CoachTarget id="pd.preview">');
    expect(src).not.toContain('<CoachTarget id="pd.share">');
    expect(src).toMatch(/<CoachTarget id="pd\.more">\s*<IconButton icon="ellipsis-vertical"/);
    expect(src).toMatch(/<CoachTarget id="pd\.continue">\s*<Button\s+variant="primary"/);
    expect(src).toMatch(/<CoachTarget id="pd\.chips">\s*<ProjectChips/);
    expect(src.match(/<CoachTarget id="pd\.activity">/g)).toHaveLength(2);
    expect(src).toMatch(/<CoachTarget id="pd\.activity">\s*<RecentActivityList/);
    expect(src).toMatch(/<CoachTarget id="pd\.activity">\s*<TestCasesCard/);
    expect(src.indexOf('<CoachTarget id="pd.more">')).toBeLessThan(src.indexOf('<CoachTarget id="pd.summary">'));
    expect(src.indexOf('<CoachTarget id="pd.summary">')).toBeLessThan(src.indexOf('<CoachTarget id="pd.continue">'));
    expect(src.indexOf('<CoachTarget id="pd.continue">')).toBeLessThan(src.indexOf('<CoachTarget id="pd.chips">'));
    expect(src.indexOf('<CoachTarget id="pd.chips">')).toBeLessThan(src.indexOf('<CoachTarget id="pd.activity">'));
    // Phase 13 (Requirement 77.6): Collaborators menerima Alat_Kode dari hook share (hanya Pembuat); sheet dan chip
    // hanya untuk project dengan SC Page (collaboratorSummary memakai showCollaborators).
    expect(src).toMatch(
      /\{collabSummary\.visible \? \(\s*<CollaboratorsSheet[\s\S]*?projectId=\{projectId\}[\s\S]*?shareTools=\{\s*share\.canShare[\s\S]*?\/>\s*\) : null\}/,
    );
    expect(src).toContain('collab={collabSummary.visible ? {');
    expect(src).not.toMatch(/<CoachTarget id="pd\.(jira|collab|delete)">/);
    expect(src).toContain('onDelete={requestDelete}');
    // Phase 13 (Requirement 80.2): Kartu_Ringkasan_Run punya sasaran pd.summary.
    expect(src).toMatch(/<CoachTarget id="pd\.summary">\s*<RunSummaryCard/);
    // Tur hanya untuk project yang punya SC Page; hook dipanggil sebelum return awal (aturan hook).
    expect(src).toContain('useScreenTour(\'projectDetail\', COACH_SCREEN_STEPS.projectDetail, showCollaborators(project))');
    expect(src.indexOf('useScreenTour(')).toBeLessThan(src.indexOf('if (!project) {'));
  });

  // Phase 13 Draft Redesign (Requirement 95.1): layar Review dihapus, jadi hanya Editor dan Run.
  it('alur scenario: tur Editor dan Run dimulai sebelum return awal (aturan hook) dan menunggu project ada', () => {
    expect(fs.existsSync(path.join(SRC, 'screens/scenario/ScenarioReviewScreen.tsx'))).toBe(false);
    for (const [file, ready] of [
      ['screens/scenario/ScenarioEditorScreen.tsx', 'project !== null'],
      ['screens/scenario/ScenarioRunScreen.tsx', 'project !== undefined'],
    ] as const) {
      const src = read(file);
      expect(src).toContain(ready);
      expect(src.indexOf('useScreenTour(')).toBeGreaterThan(-1);
      expect(src.indexOf('useScreenTour(')).toBeLessThan(src.indexOf('if (!project) {'));
    }
  });

  it('Run: hanya test case pertama menjadi sasaran run.tc; tombol Update dan Kirim Semua dibungkus run.sendAll', () => {
    const src = read('screens/scenario/ScenarioRunScreen.tsx');
    // Phase 13 Part 2 (Requirement 87.4): TC pertama yang tampil setelah filter (pos 0) menjadi sasaran run.tc.
    expect(src).toMatch(/pos === 0 \? \(\s*<CoachTarget key=\{tc\.id\} id="run\.tc">/);
    expect(src.match(/id="run\.tc"/g)).toHaveLength(1);
    expect(src).toMatch(/<CoachTarget id="run\.sendAll">\s*<Button\s+label=\{t\('sc\.send\.all'\)\}/);
    // Baris progres (bar, x/y, Open App, Done) dan chip filter (run.search) di header.
    expect(src).toMatch(/<CoachTarget id="run\.progress">\s*<View style=\{s\.headerRow\}>\s*<View style=\{s\.progressBar\}>\s*<ProgressBar/);
    expect(src).toMatch(/<CoachTarget id="run\.search">\s*<ScrollView horizontal/);
    // Phase 13 (Requirement 80.4): card link dihapus, jadi sasaran run.link juga dihapus.
    expect(src).not.toContain('id="run.link"');
  });

  // Phase 13 Draft Redesign (Requirement 91.1, 93.2, 94.1, 96.1): tombol Tinjau diganti ⋮ di header (ed.more, hanya
  // Draft) dan tombol Approve & Continue di footer (ed.approve, hanya Draft dan saat form TC tertutup).
  it('Editor: daftar test case, tombol tambah, ⋮, dan Approve & Continue (hanya Draft) punya sasaran', () => {
    const src = read('screens/scenario/ScenarioEditorScreen.tsx');
    expect(src).toMatch(/<CoachTarget id="ed\.list" style=\{\{ gap: 12 \}\}>/);
    expect(src).toMatch(/isDraft && !formOpen \? \(\s*<CoachTarget id="ed\.add">\s*<Pressable/);
    expect(src).toMatch(/isDraft \? \(\s*<CoachTarget id="ed\.more">\s*<IconButton icon="ellipsis-vertical"/);
    expect(src).toMatch(/\{showFooter \? \([\s\S]*?<CoachTarget id="ed\.approve">\s*<Button\s+block\s+label=\{t\('sc\.editor\.approve'\)\}/);
    expect(src).toContain('const showFooter = isDraft && !formOpen;');
    expect(src).not.toMatch(/ed\.review|sc\.editor\.review/);
  });

  it('Form project Manual dan Generate: field dan tombol punya sasaran tanpa mengubah tombol Simpan', () => {
    const np = read('screens/scenario/NewProjectScreen.tsx');
    expect(np).toMatch(/<CoachTarget id="np\.folder">\s*<Field/);
    expect(np).toMatch(/<CoachTarget id="np\.epic">\s*<Field/);
    // Phase 12 Part 2 (Requirement 57.6): field Jira Task punya sasaran sendiri, di antara epic dan tombol.
    expect(np).toMatch(/<CoachTarget id="np\.jiraTask">\s*<JiraTaskField/);
    expect(np.indexOf('<CoachTarget id="np.epic">')).toBeLessThan(np.indexOf('<CoachTarget id="np.jiraTask">'));
    expect(np.indexOf('<CoachTarget id="np.jiraTask">')).toBeLessThan(np.indexOf('<CoachTarget id="np.actions">'));
    expect(np).toMatch(/<CoachTarget id="np\.actions">\s*<View style=\{\{ gap: 10 \}\}>/);
    const imp = read('screens/scenario/ScenarioImportScreen.tsx');
    expect(imp).toMatch(/<CoachTarget id="imp\.form">\s*<Card/);
    expect(imp).toMatch(/<CoachTarget id="imp\.file">\s*<Button/);
    expect(imp).toMatch(/<CoachTarget id="imp\.link">\s*<Button/);
  });

  it('Dashboard: Ringkasan Sprint (dash.sprint) ikut tur lengkap sebagai langkah terakhir', () => {
    const steps = COACH_STEPS_BY_MENU.dashboard;
    expect(steps[steps.length - 1].targetId).toBe('dash.sprint');
    expect(read('screens/DashboardScreen.tsx')).toContain('<CoachTarget id="dash.sprint">');
  });

  it('tur layar tidak mulai saat ada overlay, tur lain, atau banner persetujuan hapus', () => {
    const hook = read('hooks/useScreenTour.ts');
    // hostOverlays: entri OverlayStack milik layar sendiri (sub-layar Profile) tidak dianggap penghalang.
    expect(hook).toContain('bannerShown || stack.count() > hostOverlays || activeRef.current');
    expect(hook).toContain('shouldStartTour({ seen, ready, blocked })');
    expect(hook).toContain("startTour(screenScope(id), steps, 'screen')");
    expect(hook).toContain('loadScreenSeen(id)');
    // Satu kali per kemunculan layar.
    expect(hook).toContain('startedRef.current = true');
  });

  it('MainTabNavigator: memakai planTour, meneruskan jenis tur, dan membagikan status banner ke tur layar', () => {
    const src = read('navigation/MainTabNavigator.tsx');
    expect(src).toContain('planTour({ menu, seenV1, seenV2, seenV3 })');
    expect(src).toContain('loadCoachSeenV2(menu)');
    expect(src).toContain('loadCoachSeenV3(menu)');
    expect(src).toContain('tourStepsFor(menu, plan)');
    expect(src).toContain("plan === 'whatsNew' ? 'whatsNew' : 'full'");
    expect(src).toContain('<CoachGateContext.Provider value={coachGate}>');
    expect(src).toContain('bannerShown');
    // Syarat lama tetap: banner, flow, dialog, overlay, dan tur berjalan menahan tur menu.
    expect(src).toContain('blockedRef.current = flow !== null || logoutOpen || viewingProjectId !== null || bannerShown');
    expect(src).toContain('stackRef.count() > 0 || coachActiveRef.current');
  });
});
