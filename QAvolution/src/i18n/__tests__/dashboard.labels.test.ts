import { DICT } from '../locales';

// Requirement 19.1: tombol Dashboard berlabel "Create Project Manual" (en)
// dan "Buat Project Manual" (id), menggantikan label lama.
describe('dashboard new-project button label (Requirement 19.1)', () => {
  it('en memakai label "Create Project Manual"', () => {
    expect(DICT.en['dash.newScenario']).toBe('Create Project Manual');
  });

  it('id memakai label "Buat Project Manual"', () => {
    expect(DICT.id['dash.newScenario']).toBe('Buat Project Manual');
  });

  it('label lama tidak lagi muncul pada kunci dash.newScenario', () => {
    const oldLabels = ['Create new scenario', 'Buat Scenario Baru'];
    expect(oldLabels).not.toContain(DICT.en['dash.newScenario']);
    expect(oldLabels).not.toContain(DICT.id['dash.newScenario']);
  });
});

// Requirement 11 (A12): judul bagian Dashboard diganti, tombol tidak berubah.
describe('dashboard scenario section title (Requirement 11)', () => {
  it('id memakai "Project Scenario" dan en memakai "Scenario Projects"', () => {
    expect(DICT.id['dash.scenarioTitle']).toBe('Project Scenario');
    expect(DICT.en['dash.scenarioTitle']).toBe('Scenario Projects');
  });

  it('teks lama "Scenario Testing" tidak muncul di kamus dash.*', () => {
    for (const lang of ['id', 'en'] as const) {
      const dash = Object.entries(DICT[lang]).filter(([k]) => k.startsWith('dash.'));
      expect(dash.some(([, v]) => v === 'Scenario Testing')).toBe(false);
    }
  });

  it('tombol Generate dan Create Project Manual tidak berubah', () => {
    expect(DICT.en['dash.generate']).toBe('Generate');
    expect(DICT.id['dash.generate']).toBe('Generate');
    expect(DICT.en['dash.newScenario']).toBe('Create Project Manual');
    expect(DICT.id['dash.newScenario']).toBe('Buat Project Manual');
  });

  it('kunci dash.* id dan en sama persis', () => {
    const keys = (l: 'id' | 'en') =>
      Object.keys(DICT[l]).filter((k) => k.startsWith('dash.')).sort();
    expect(keys('id')).toEqual(keys('en'));
  });
});
