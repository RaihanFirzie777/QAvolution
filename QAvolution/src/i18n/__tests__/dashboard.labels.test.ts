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
