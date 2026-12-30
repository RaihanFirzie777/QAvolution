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

// Phase 13 Dashboard Redesign (Requirement 105.1, 105.2, 105.3, 105.5, 108.1): teks Kartu_Produk dan Kartu_Sprint.
describe('dashboard redesign labels (Requirement 105, 108.1)', () => {
  it('dash.activeProduct: subtitle Kartu_Produk dengan ajakan ganti produk', () => {
    expect(DICT.id['dash.activeProduct']).toBe('Produk aktif • Ketuk untuk ganti');
    expect(DICT.en['dash.activeProduct']).toBe('Active product • Tap to switch');
  });

  it('dash.selectedProduct: penanda produk terpilih di Select Product', () => {
    expect(DICT.id['dash.selectedProduct']).toBe('Produk aktif');
    expect(DICT.en['dash.selectedProduct']).toBe('Active product');
  });

  it('dash.open: label tombol buka aplikasi dengan panah', () => {
    expect(DICT.id['dash.open']).toBe('Buka App ↗');
    expect(DICT.en['dash.open']).toBe('Open App ↗');
    expect(DICT.id['dash.openA11y']).toBeTruthy();
    expect(DICT.en['dash.openA11y']).toBeTruthy();
  });

  it('dash.sprintDays: teks hari kerja ringkas dengan placeholder {n}', () => {
    expect(DICT.id['dash.sprintDays']).toBe('{n} hari kerja (Sen–Jum, di luar libur)');
    expect(DICT.en['dash.sprintDays']).toBe('{n} working days (Mon–Fri, excl. holidays)');
  });

  it('dash.sprintProgress: label Progres_Sprint', () => {
    expect(DICT.id['dash.sprintProgress']).toBe('Progres Eksekusi Sprint');
    expect(DICT.en['dash.sprintProgress']).toBe('Sprint Execution Progress');
  });

  it('dash.sprintProgressValue: "{done} / {total} ({pct})" di kedua bahasa', () => {
    expect(DICT.id['dash.sprintProgressValue']).toBe('{done} / {total} ({pct})');
    expect(DICT.en['dash.sprintProgressValue']).toBe('{done} / {total} ({pct})');
  });

  it('dash.sprintProgressA11y: label aksesibilitas bar progres', () => {
    expect(DICT.id['dash.sprintProgressA11y']).toBe(
      'Progres eksekusi sprint: {done} dari {total} test case dieksekusi ({pct})',
    );
    expect(DICT.en['dash.sprintProgressA11y']).toBe(
      'Sprint execution progress: {done} of {total} test cases executed ({pct})',
    );
  });

  it('placeholder {done}, {total}, {pct} ada di Value dan A11y kedua bahasa', () => {
    for (const lang of ['id', 'en'] as const) {
      for (const key of ['dash.sprintProgressValue', 'dash.sprintProgressA11y']) {
        for (const ph of ['{done}', '{total}', '{pct}']) expect(DICT[lang][key]).toContain(ph);
      }
    }
  });

  it('kunci dash.* id dan en tetap identik setelah perubahan teks', () => {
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
