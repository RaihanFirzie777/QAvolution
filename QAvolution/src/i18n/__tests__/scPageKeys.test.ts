// src/i18n/__tests__/scPageKeys.test.ts
import { DICT } from '../locales';
import { prepareUpload } from '../../store/scenarioUpload';

// Requirement 44.2, 44.3, 49.1, 49.2: teks SC Page di id dan en.
const KEYS = ['sc.snack.scPageCreated', 'sc.run.openScPage'] as const;

describe('SC Page keys (Requirement 44 and 49)', () => {
  it.each(KEYS)('%s ada, tidak kosong, dan berbeda untuk id dan en', (key) => {
    expect(DICT.id[key]?.trim()).toBeTruthy();
    expect(DICT.en[key]?.trim()).toBeTruthy();
    expect(DICT.id[key]).not.toBe(DICT.en[key]);
  });

  it('teks Bahasa Indonesia sesuai spesifikasi', () => {
    expect(DICT.id['sc.snack.scPageCreated']).toBe('SC Page berhasil dibuat');
    expect(DICT.id['sc.run.openScPage']).toBe('Buka SC Page');
  });
});

describe('tautan SC Page lolos pemeriksaan upload (Requirement 44.2)', () => {
  it('format viewpage.action dari pembuatan SC diterima sebagai tautan tujuan', () => {
    const url = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=12345';
    const result = prepareUpload(url);
    expect(result).toEqual({ ok: true, folderUrl: url });
  });
});
