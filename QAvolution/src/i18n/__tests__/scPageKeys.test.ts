// src/i18n/__tests__/scPageKeys.test.ts
import { DICT } from '../locales';
import { prepareUpload } from '../../store/scenarioUpload';

// Requirement 44.2, 44.3, 49.1, 49.2: teks SC Page di id dan en.
// Phase 13 (Requirement 79.1): tombol Open SC Page, Open Test Set, field Jira Test Set, dan salin link dihapus dari
// Continue Testing; kuncinya tidak dipakai lagi.
const KEYS = ['sc.snack.scPageCreated'] as const;
const REMOVED = ['sc.run.openScPage', 'sc.run.openTestSet', 'sc.run.jiraRow', 'sc.run.copyLink'] as const;

describe('SC Page keys (Requirement 44 and 49)', () => {
  it.each(KEYS)('%s ada, tidak kosong, dan berbeda untuk id dan en', (key) => {
    expect(DICT.id[key]?.trim()).toBeTruthy();
    expect(DICT.en[key]?.trim()).toBeTruthy();
    expect(DICT.id[key]).not.toBe(DICT.en[key]);
  });

  it('teks Bahasa Indonesia sesuai spesifikasi', () => {
    expect(DICT.id['sc.snack.scPageCreated']).toBe('SC Page berhasil dibuat');
  });

  it.each(REMOVED)('%s dihapus dari id dan en (Phase 13)', (key) => {
    expect(DICT.id[key]).toBeUndefined();
    expect(DICT.en[key]).toBeUndefined();
  });

  it('label field link dan teks salin link (Requirement 102)', () => {
    expect(DICT.id['sc.confluence.linkLabel']).toBe('Confluence SC Page');
    expect(DICT.en['sc.confluence.linkLabel']).toBe('Confluence SC Page');
    expect(DICT.id['sc.run.linkCopied']).toBe('Link disalin');
    expect(DICT.en['sc.run.linkCopied']).toBe('Link copied');
    expect(DICT.id['sc.run.copyFailed']).toBe('Gagal menyalin');
    expect(DICT.en['sc.run.copyFailed']).toBe('Could not copy');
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
