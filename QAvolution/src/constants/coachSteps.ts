// Langkah tur coachmark per menu (Phase 10, Requirement 42.3). 3 sampai 4 langkah per menu.
// targetId mengacu ke <CoachTarget id="..."> di layar menu itu (atau item tab bar `tab.<menu>`).
// Langkah dengan sasaran yang tidak terpasang (mis. My Scenarios kosong) dilewati oleh resolveSteps.
import type { CoachMenu, CoachStep } from '../utils/coachmark';

export const COACH_STEPS_BY_MENU: Record<CoachMenu, CoachStep[]> = {
  dashboard: [
    { id: 'dashboard.1', targetId: 'dash.product', titleKey: 'coach.dashboard.1.title', bodyKey: 'coach.dashboard.1.body' },
    { id: 'dashboard.2', targetId: 'dash.createManual', titleKey: 'coach.dashboard.2.title', bodyKey: 'coach.dashboard.2.body', scroll: true },
    { id: 'dashboard.3', targetId: 'dash.generate', titleKey: 'coach.dashboard.3.title', bodyKey: 'coach.dashboard.3.body', scroll: true },
    { id: 'dashboard.4', targetId: 'dash.myScenarios', titleKey: 'coach.dashboard.4.title', bodyKey: 'coach.dashboard.4.body', scroll: true },
  ],
  workspace: [
    { id: 'workspace.1', targetId: 'ws.summary', titleKey: 'coach.workspace.1.title', bodyKey: 'coach.workspace.1.body' },
    { id: 'workspace.2', targetId: 'ws.projects', titleKey: 'coach.workspace.2.title', bodyKey: 'coach.workspace.2.body', scroll: true },
    { id: 'workspace.3', targetId: 'tab.dashboard', titleKey: 'coach.workspace.3.title', bodyKey: 'coach.workspace.3.body' },
  ],
  history: [
    { id: 'history.1', targetId: 'hist.create', titleKey: 'coach.history.1.title', bodyKey: 'coach.history.1.body' },
    { id: 'history.2', targetId: 'hist.actions', titleKey: 'coach.history.2.title', bodyKey: 'coach.history.2.body' },
    { id: 'history.3', targetId: 'hist.charts', titleKey: 'coach.history.3.title', bodyKey: 'coach.history.3.body', scroll: true },
    { id: 'history.4', targetId: 'hist.table', titleKey: 'coach.history.4.title', bodyKey: 'coach.history.4.body', scroll: true },
  ],
  profil: [
    { id: 'profil.1', targetId: 'prof.prefs', titleKey: 'coach.profil.1.title', bodyKey: 'coach.profil.1.body' },
    { id: 'profil.2', targetId: 'prof.bio', titleKey: 'coach.profil.2.title', bodyKey: 'coach.profil.2.body', scroll: true },
    { id: 'profil.3', targetId: 'prof.patConfluence', titleKey: 'coach.profil.3.title', bodyKey: 'coach.profil.3.body', scroll: true },
    { id: 'profil.4', targetId: 'prof.patJira', titleKey: 'coach.profil.4.title', bodyKey: 'coach.profil.4.body', scroll: true },
  ],
};
