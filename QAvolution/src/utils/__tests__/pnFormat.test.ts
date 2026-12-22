import fc from 'fast-check';
import { PN_MASK_LENGTH, PN_MIN_DIGITS, isValidPn, maskPn } from '../pnFormat';

describe('maskPn', () => {
  it('menampilkan 2 digit awal lalu 6 bintang', () => {
    expect(maskPn('90123456')).toBe('90******');
  });

  it('membuang spasi di tepi sebelum disamarkan', () => {
    expect(maskPn('  90123456 ')).toBe('90******');
  });

  it('mengembalikan string kosong untuk PN kosong atau spasi saja', () => {
    expect(maskPn('')).toBe('');
    expect(maskPn('   ')).toBe('');
  });

  it('selalu berisi 2 digit awal dan 6 bintang untuk PN minimal 8 digit', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[0-9]{8,20}$/), (pn) => {
        const masked = maskPn(pn);
        expect(masked).toBe(pn.slice(0, 2) + '*'.repeat(PN_MASK_LENGTH));
        expect(masked.length).toBe(2 + PN_MASK_LENGTH);
      }),
    );
  });
});

describe('isValidPn', () => {
  it('menerima PN tepat 8 digit', () => {
    expect(isValidPn('12345678')).toBe(true);
  });

  it('menolak PN kurang dari 8 digit', () => {
    expect(isValidPn('1234567')).toBe(false);
    expect(isValidPn('')).toBe(false);
  });

  it('menolak PN yang berisi huruf', () => {
    expect(isValidPn('1234567a')).toBe(false);
  });

  it('menerima PN yang lebih dari 8 digit', () => {
    expect(isValidPn('0012345678')).toBe(true);
  });

  it('mengabaikan spasi di tepi', () => {
    expect(isValidPn('  12345678  ')).toBe(true);
    expect(isValidPn('  1234567  ')).toBe(false);
  });

  it('setiap string dengan kurang dari PN_MIN_DIGITS digit ditolak', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[0-9]{0,7}$/), (pn) => {
        expect(isValidPn(pn)).toBe(false);
      }),
    );
    expect(PN_MIN_DIGITS).toBe(8);
  });
});
