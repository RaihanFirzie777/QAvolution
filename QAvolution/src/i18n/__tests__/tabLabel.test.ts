import { DICT } from '../locales';

// Phase 9 task 1.3: label tab riwayat menjadi "Defect Tracker";
// label tab lain tidak berubah.
describe('tab label Defect Tracker (Phase 9)', () => {
  it('tab.history adalah "Defect Tracker" di id dan en', () => {
    expect(DICT.id['tab.history']).toBe('Defect Tracker');
    expect(DICT.en['tab.history']).toBe('Defect Tracker');
  });

  it('hist.defect.title adalah "Defect Tracker" di id dan en', () => {
    expect(DICT.id['hist.defect.title']).toBe('Defect Tracker');
    expect(DICT.en['hist.defect.title']).toBe('Defect Tracker');
  });

  it('label tab lain tidak berubah', () => {
    expect(DICT.id['tab.dashboard']).toBe('Dashboard');
    expect(DICT.id['tab.workspace']).toBe('Workspace');
    expect(DICT.id['tab.profil']).toBe('Profil');
    expect(DICT.en['tab.dashboard']).toBe('Dashboard');
    expect(DICT.en['tab.workspace']).toBe('Workspace');
    expect(DICT.en['tab.profil']).toBe('Profile');
  });
});
