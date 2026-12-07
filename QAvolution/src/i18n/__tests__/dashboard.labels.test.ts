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

  it('tombol Generate Project dan Create Project Manual sesuai label baru', () => {
    expect(DICT.en['dash.generate']).toBe('Generate Project');
    expect(DICT.id['dash.generate']).toBe('Generate Project');
    expect(DICT.en['dash.newScenario']).toBe('Create Project Manual');
    expect(DICT.id['dash.newScenario']).toBe('Buat Project Manual');
  });

  it('kunci dash.* id dan en sama persis', () => {
    const keys = (l: 'id' | 'en') =>
      Object.keys(DICT[l]).filter((k) => k.startsWith('dash.')).sort();
    expect(keys('id')).toEqual(keys('en'));
  });
});

// Requirement 25.1 dan 25.2: baris status Sprint summary (Not yet dan jumlah project per status).
describe('dashboard sprint status labels (Requirement 25.1, 25.2)', () => {
  const statusKeys = [
    'dash.statProject',
    'dash.statTestCase',
    'dash.statNotYet',
    'dash.statDone',
    'dash.statInProgress',
    'dash.statDraft',
  ] as const;

  it('id dan en memiliki teks tidak kosong untuk setiap kunci status', () => {
    for (const key of statusKeys) {
      expect(DICT.id[key]).toBeTruthy();
      expect(DICT.en[key]).toBeTruthy();
    }
  });

  it('teks id dan en sesuai daftar Phase 9 (Belum dinilai, Selesai, Dalam proses, Draft)', () => {
    expect(DICT.id['dash.statNotYet']).toBe('Belum dinilai');
    expect(DICT.id['dash.statDone']).toBe('Selesai');
    expect(DICT.id['dash.statInProgress']).toBe('Dalam proses');
    expect(DICT.id['dash.statDraft']).toBe('Draft');
    expect(DICT.en['dash.statNotYet']).toBe('Not yet');
    expect(DICT.en['dash.statDone']).toBe('Done');
    expect(DICT.en['dash.statInProgress']).toBe('In progress');
    expect(DICT.en['dash.statDraft']).toBe('Draft');
  });

  it('label kartu Project dan Test Case sesuai Requirement 28.1 dan 28.2', () => {
    expect(DICT.id['dash.statProject']).toBe('Total Project');
    expect(DICT.en['dash.statProject']).toBe('Total Project');
    expect(DICT.id['dash.statTestCase']).toBe('Total Test Case');
    expect(DICT.en['dash.statTestCase']).toBe('Total Test Case');
    expect(DICT.id['dash.statusTitle']).toBeUndefined();
    expect(DICT.en['dash.statusTitle']).toBeUndefined();
  });

  it('kunci dash.* tetap sama antara id dan en setelah penambahan status', () => {
    const keys = (l: 'id' | 'en') =>
      Object.keys(DICT[l]).filter((k) => k.startsWith('dash.')).sort();
    expect(keys('id')).toEqual(keys('en'));
  });
});
