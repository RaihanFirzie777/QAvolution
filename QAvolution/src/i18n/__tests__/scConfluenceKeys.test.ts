import { DICT } from '../locales';

// Phase 9 Requirement 15.12: kunci i18n kirim evidence per TC dan validasi judul SC.
const KEYS = [
  'sc.send.tc',
  'sc.send.all',
  'sc.send.done',
  'confluence.evidence.sent',
  'sc.send.noEvidence',
  'sc.confluence.linkLabel',
  'sc.err.scDuplicate',
  'sc.err.scSearchFailed',
  'sc.err.scMissing',
  'sc.err.tcNotFound',
];

describe('kamus kirim evidence per TC dan judul SC (Phase 9)', () => {
  it.each(['id', 'en'] as const)('semua kunci ada dan tidak kosong di %s', (lang) => {
    for (const key of KEYS) {
      const value = (DICT[lang] as Record<string, string>)[key];
      expect(typeof value).toBe('string');
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });

  it('teks tombol Kirim dan Kirim semua sesuai bahasa', () => {
    expect(DICT.id['sc.send.tc']).toBe('Kirim');
    expect(DICT.id['sc.send.all']).toBe('Update dan Kirim Semua');
    expect(DICT.en['sc.send.tc']).toBe('Send');
    expect(DICT.en['sc.send.all']).toBe('Update and Send All');
  });

  it('pesan evidence terkirim (Requirement 23.1) sesuai teks di id dan en', () => {
    expect(DICT.id['confluence.evidence.sent']).toBe('Evidence terkirim ke SC Page');
    expect(DICT.en['confluence.evidence.sent']).toBe('Evidence sent to the SC Page');
  });

  it('pesan TC tidak ditemukan menyisipkan {tc} di kedua bahasa', () => {
    expect(DICT.id['sc.err.tcNotFound']).toContain('{tc}');
    expect(DICT.en['sc.err.tcNotFound']).toContain('{tc}');
  });

  it('jumlah kunci id sama dengan en', () => {
    expect(Object.keys(DICT.id).length).toBe(Object.keys(DICT.en).length);
  });
});
