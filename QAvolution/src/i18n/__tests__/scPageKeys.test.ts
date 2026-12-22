// src/i18n/__tests__/scPageKeys.test.ts
import { DICT } from '../locales';
import { prepareUpload } from '../../store/scenarioUpload';

// Requirement 44.2, 44.3, 49.1, 49.2: teks SC Page di id dan en.
const KEYS = ['sc.snack.scPageCreated', 'sc.run.openScPage', 'sc.run.openTestSet'] as const;

describe('SC Page keys (Requirement 44 and 49)', () => {
  it.each(KEYS)('%s ada, tidak kosong, dan berbeda untuk id dan en', (key) => {
    expect(DICT.id[key]?.trim()).toBeTruthy();
    expect(DICT.en[key]?.trim()).toBeTruthy();
    expect(DICT.id[key]).not.toBe(DICT.en[key]);
  });

  it('teks Bahasa Indonesia sesuai spesifikasi', () => {
    expect(DICT.id['sc.snack.scPageCreated']).toBe('SC Page berhasil dibuat');
    expect(DICT.id['sc.run.openScPage']).toBe('Buka SC Page');
    expect(DICT.id['sc.run.openTestSet']).toBe('Buka Test Set');
  });

  it('label field link dan teks salin link (Requirement 102)', () => {
    expect(DICT.id['sc.confluence.linkLabel']).toBe('Confluence SC Page');
    expect(DICT.en['sc.confluence.linkLabel']).toBe('Confluence SC Page');
    expect(DICT.id['sc.run.linkCopied']).toBe('Link disalin');
    expect(DICT.en['sc.run.linkCopied']).toBe('Link copied');
    expect(DICT.id['sc.run.copyFailed']).toBe('Gagal menyalin');
    expect(DICT.en['sc.run.copyFailed']).toBe('Could not copy');
    for (const key of ['sc.run.copyLink', 'sc.run.linkCopied', 'sc.run.copyFailed']) {
      expect(DICT.id[key as keyof typeof DICT.id]).toBeTruthy();
      expect(DICT.en[key as keyof typeof DICT.en]).toBeTruthy();
    }
    expect(Object.keys(DICT.id).length).toBe(Object.keys(DICT.en).length);
  });
});

describe('tautan SC Page lolos pemeriksaan upload (Requirement 44.2)', () => {
  it('format viewpage.action dari pembuatan SC diterima sebagai tautan tujuan', () => {
    const url = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=12345';
    const result = prepareUpload(url);
    expect(result).toEqual({ ok: true, folderUrl: url });
  });
});
