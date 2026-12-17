// Phase 10 task 42.2: definisi langkah tur coachmark (Requirement 42.3).
import * as fc from 'fast-check';

import { DICT } from '../../i18n/locales';
import { COACH_MENUS, resolveSteps, type CoachStep } from '../../utils/coachmark';
import { COACH_STEPS_BY_MENU } from '../coachSteps';

const all: CoachStep[] = COACH_MENUS.flatMap((m) => COACH_STEPS_BY_MENU[m]);

describe('COACH_STEPS_BY_MENU', () => {
  it.each(COACH_MENUS)('menu %s punya 3 sampai 4 langkah dengan sasaran', (menu) => {
    const steps = COACH_STEPS_BY_MENU[menu];
    expect(steps.length).toBeGreaterThanOrEqual(3);
    expect(steps.length).toBeLessThanOrEqual(4);
    steps.forEach((s) => expect(s.targetId).toBeTruthy());
  });

  it('id langkah dan targetId non-null unik secara global', () => {
    const ids = all.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const targets = all.map((s) => s.targetId).filter((t): t is string => t !== null);
    expect(new Set(targets).size).toBe(targets.length);
  });

  it('Dashboard memisahkan Create Project Manual dan Generate Project', () => {
    const targets = COACH_STEPS_BY_MENU.dashboard.map((s) => s.targetId);
    expect(targets).toEqual(['dash.product', 'dash.createManual', 'dash.generate', 'dash.myScenarios']);
    expect(DICT.id['coach.dashboard.2.title']).toBe('Create Project Manual');
    expect(DICT.id['coach.dashboard.3.title']).toBe('Generate Project');
    expect(DICT.en['coach.dashboard.2.body']).toMatch(/manual/i);
    expect(DICT.en['coach.dashboard.3.body']).toMatch(/CSV/);
    expect(DICT.en['coach.dashboard.3.body']).toMatch(/Google Spreadsheet/);
  });

  it('Profile punya empat langkah dengan PAT Confluence dan Jira terpisah; prof.pat dihapus (Requirement 48.1)', () => {
    const targets = COACH_STEPS_BY_MENU.profil.map((s) => s.targetId);
    expect(targets).toEqual(['prof.prefs', 'prof.bio', 'prof.patConfluence', 'prof.patJira']);
    expect(all.map((s) => s.targetId)).not.toContain('prof.pat');
    expect(DICT.id['coach.profil.3.body']).toMatch(/Confluence/);
    expect(DICT.id['coach.profil.3.body']).toMatch(/diuji/);
    expect(DICT.id['coach.profil.4.body']).toMatch(/Jira/);
    expect(DICT.id['coach.profil.4.body']).toMatch(/diuji/);
    expect(DICT.en['coach.profil.3.body']).toMatch(/Confluence/);
    expect(DICT.en['coach.profil.3.body']).toMatch(/tested/);
    expect(DICT.en['coach.profil.4.body']).toMatch(/Jira/);
    expect(DICT.en['coach.profil.4.body']).toMatch(/tested/);
  });

  it('kunci i18n mengikuti coach.<menu>.<n>.title|body dan ada di id dan en', () => {
    for (const menu of COACH_MENUS) {
      COACH_STEPS_BY_MENU[menu].forEach((s, i) => {
        expect(s.titleKey).toBe(`coach.${menu}.${i + 1}.title`);
        expect(s.bodyKey).toBe(`coach.${menu}.${i + 1}.body`);
        for (const k of [s.titleKey, s.bodyKey]) {
          expect(DICT.id[k]).toBeTruthy();
          expect(DICT.en[k]).toBeTruthy();
        }
      });
    }
  });

  it('locale id dan en punya kunci coach.* identik dan tanpa kata SIT', () => {
    const keys = (d: Record<string, string>) => Object.keys(d).filter((k) => k.startsWith('coach.')).sort();
    expect(keys(DICT.id)).toEqual(keys(DICT.en));
    keys(DICT.id).forEach((k) => {
      expect(DICT.id[k]).not.toMatch(/\bSIT\b/);
      expect(DICT.en[k]).not.toMatch(/\bSIT\b/);
    });
  });
});

describe('resolveSteps dengan subset sasaran', () => {
  it('menjaga urutan langkah dan hanya memuat sasaran yang terdaftar', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...COACH_MENUS),
        fc.array(fc.boolean(), { minLength: 4, maxLength: 4 }),
        (menu, mask) => {
          const steps = COACH_STEPS_BY_MENU[menu];
          const present = new Set(steps.filter((_, i) => mask[i]).map((s) => s.targetId));
          const resolved = resolveSteps(steps, (id) => present.has(id));
          const expected = steps.filter((s) => s.targetId === null || present.has(s.targetId));
          expect(resolved.map((s) => s.id)).toEqual(expected.map((s) => s.id));
        },
      ),
    );
  });
});
