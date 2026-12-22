import { DICT } from '../locales';

// Phase 11 Part 3b (Req 22): tombol "+ New Project" dengan menu dropdown menggantikan tiga tombol lama.
describe('dashboard new-project button label (Requirement 22)', () => {
  it('id dan en memakai "+ New Project" dan empat item menu', () => {
    for (const lang of ['id', 'en'] as const) {
      expect(DICT[lang]['dash.newProject']).toBe('+ New Project');
      expect(DICT[lang]['dash.menuManual']).toBe('Manual');
      expect(DICT[lang]['dash.menuGenerate']).toBe('Generate');
      expect(DICT[lang]['dash.menuCollab']).toBe('Collab - Join Project');
      expect(DICT[lang]['dash.menuRestore']).toBe('Restore From SC Page (Creator)');
    }
  });
  it('kunci tombol lama dihapus dari id dan en', () => {
    for (const lang of ['id', 'en'] as const) {
      for (const k of ['dash.newScenario', 'dash.generate', 'dash.importLink']) expect(DICT[lang][k]).toBeUndefined();
    }
  });
});
// Requirement 11 (A12): judul bagian Dashboard diganti, tombol diganti Req 22.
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
