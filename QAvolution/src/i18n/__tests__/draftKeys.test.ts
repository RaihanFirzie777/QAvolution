import { DICT } from '../locales';

// Requirement 9.12: kunci Simpan ke Draft ada di id dan en.
const KEYS = ['sc.draft.save', 'sc.snack.draftSaved', 'sc.draft.continue', 'sc.draft.continueTesting'] as const;

describe('draft keys (Requirement 9.12)', () => {
  it.each(KEYS)('%s ada, tidak kosong, dan berbeda untuk id dan en', (key) => {
    expect(DICT.id[key]?.trim()).toBeTruthy();
    expect(DICT.en[key]?.trim()).toBeTruthy();
    expect(DICT.id[key]).not.toBe(DICT.en[key]);
  });

  it('teks sesuai spesifikasi', () => {
    expect(DICT.id['sc.draft.save']).toBe('Simpan ke Draft');
    expect(DICT.en['sc.draft.save']).toBe('Save to Draft');
    expect(DICT.id['sc.snack.draftSaved']).toBe('Project disimpan ke Draft');
    expect(DICT.en['sc.snack.draftSaved']).toBe('Project saved to Draft');
    expect(DICT.id['sc.draft.continue']).toBe('Lanjutkan');
    expect(DICT.en['sc.draft.continue']).toBe('Continue');
    expect(DICT.id['sc.draft.continueTesting']).toBe('Lanjutkan testing');
    expect(DICT.en['sc.draft.continueTesting']).toBe('Continue testing');
  });

  it('sc.new.saveDraft tidak berubah', () => {
    expect(DICT.id['sc.new.saveDraft']).toBe('Simpan sebagai Draft');
    expect(DICT.en['sc.new.saveDraft']).toBe('Save as Draft');
  });

  it('jumlah kunci id dan en sama', () => {
    expect(Object.keys(DICT.id).length).toBe(Object.keys(DICT.en).length);
  });
});
