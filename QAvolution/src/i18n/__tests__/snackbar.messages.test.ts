import { DICT } from '../locales';

// Requirement 20.3 dan 20.5: pesan snackbar test case dan tombol tutup ada di id dan en.
const SNACKBAR_KEYS = [
  'sc.snack.testCaseAdded',
  'sc.snack.testCaseUpdated',
  'sc.snack.testCaseDeleted',
  'sc.snack.projectSaved',
  'sc.snack.projectDeleted',
  'sc.snack.evidenceAdded',
  'sc.snack.evidenceDeleted',
  'sc.snack.evidenceDeviceChanged',
  'sc.snack.close',
] as const;

describe('snackbar messages (Requirement 20.3, 20.5)', () => {
  it.each(SNACKBAR_KEYS)('%s ada di id dan en dan tidak kosong', (key) => {
    expect(DICT.id[key]?.trim()).toBeTruthy();
    expect(DICT.en[key]?.trim()).toBeTruthy();
  });

  it('teks Bahasa Indonesia sesuai spesifikasi', () => {
    expect(DICT.id['sc.snack.testCaseAdded']).toBe('Test case ditambahkan');
    expect(DICT.id['sc.snack.testCaseUpdated']).toBe('Test case diperbarui');
    expect(DICT.id['sc.snack.testCaseDeleted']).toBe('Test case dihapus');
  });

  it('teks English untuk setiap aksi berbeda dari Bahasa Indonesia', () => {
    expect(DICT.en['sc.snack.testCaseAdded']).toBe('Test case added');
    expect(DICT.en['sc.snack.testCaseUpdated']).toBe('Test case updated');
    expect(DICT.en['sc.snack.testCaseDeleted']).toBe('Test case deleted');
    for (const key of SNACKBAR_KEYS) {
      expect(DICT.en[key]).not.toBe(DICT.id[key]);
    }
  });
});
