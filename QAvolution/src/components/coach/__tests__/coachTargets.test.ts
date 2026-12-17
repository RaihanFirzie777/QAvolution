// Phase 10 task 42.2: tes sumber, tiap sasaran langkah coachmark terpasang di layar yang bersangkutan.
import * as fs from 'fs';
import * as path from 'path';

import { COACH_STEPS_BY_MENU } from '../../../constants/coachSteps';
import { MAIN_TABS } from '../../../navigation/MainTabBar';
import { COACH_MENUS, type CoachMenu } from '../../../utils/coachmark';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const SCREEN_OF: Record<CoachMenu, string> = {
  dashboard: 'screens/DashboardScreen.tsx',
  workspace: 'screens/WorkspaceScreen.tsx',
  history: 'screens/HistoryScreen.tsx',
  profil: 'screens/ProfileScreen.tsx',
};

describe('sasaran coachmark terpasang', () => {
  const tabBar = read('navigation/MainTabBar.tsx');

  for (const menu of COACH_MENUS) {
    it(`menu ${menu}: tiap targetId muncul sebagai CoachTarget di layar atau tab bar`, () => {
      const screen = read(SCREEN_OF[menu]);
      for (const step of COACH_STEPS_BY_MENU[menu]) {
        if (step.targetId === null) continue;
        const id = step.targetId;
        if (id.startsWith('tab.')) {
          expect(tabBar).toContain('id={`tab.${tab.key}`}');
          expect(MAIN_TABS.map((t) => `tab.${t.key}`)).toContain(id);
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

  it('Dashboard: tombol manual dan generate punya CoachTarget terpisah; id lama dihapus', () => {
    const screen = read('screens/DashboardScreen.tsx');
    expect(screen).toContain('<CoachTarget id="dash.createManual">');
    expect(screen).toContain('<CoachTarget id="dash.generate">');
    expect(screen).not.toContain('dash.newScenario"');
  });

  it('Profile: kartu Confluence dan Jira punya CoachTarget terpisah; prof.pat dihapus (Requirement 48.1)', () => {
    const screen = read('screens/ProfileScreen.tsx');
    expect(screen).toMatch(/<CoachTarget id="prof\.patConfluence">\s*<ConfluenceSettingsCard/);
    expect(screen).toMatch(/<CoachTarget id="prof\.patJira">\s*<JiraSettingsCard/);
    expect(screen).not.toContain('prof.pat"');
  });

  it('Content meneruskan scrollRef ke ScrollView tanpa mengubah perilaku lama', () => {
    const ui = read('components/ui/index.tsx');
    expect(ui).toContain('scrollRef');
    expect(ui).toContain('ref={scrollRef}');
  });
});
