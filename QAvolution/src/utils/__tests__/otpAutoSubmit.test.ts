import fc from 'fast-check';
import { nextLastSubmitted, shouldAutoSubmitOtp } from '../otpAutoSubmit';

// **Validates: Requirements 19.1, 19.2, 19.3, 19.5**

const RUNS = { numRuns: 100 };
const LENGTH = 6;

const digitArb = fc.constantFrom(...'0123456789'.split(''));
const nonDigitArb = fc.constantFrom(...'a Z-.+\n\u0663\u00b2'.split(''));

/** String digit dengan panjang di antara min dan max. */
const digitsArb = (minLength: number, maxLength: number) =>
  fc.array(digitArb, { minLength, maxLength }).map((chars) => chars.join(''));

const lastArb = fc.option(digitsArb(0, 8), { nil: null });

describe('shouldAutoSubmitOtp examples', () => {
  it('kurang dari enam digit tidak dikirim', () => {
    expect(shouldAutoSubmitOtp('', LENGTH, null)).toBe(false);
    expect(shouldAutoSubmitOtp('12345', LENGTH, null)).toBe(false);
  });

  it('enam digit tanpa lastSubmitted dikirim', () => {
    expect(shouldAutoSubmitOtp('123456', LENGTH, null)).toBe(true);
  });

  it('nilai yang sama dengan lastSubmitted tidak dikirim lagi', () => {
    expect(shouldAutoSubmitOtp('123456', LENGTH, '123456')).toBe(false);
  });

  it('nilai yang berubah dikirim lagi', () => {
    expect(shouldAutoSubmitOtp('123457', LENGTH, '123456')).toBe(true);
  });

  it('karakter non-digit tidak dikirim walau panjangnya enam', () => {
    expect(shouldAutoSubmitOtp('12345a', LENGTH, null)).toBe(false);
    expect(shouldAutoSubmitOtp(' 23456', LENGTH, null)).toBe(false);
  });

  it('panjang lebih dari enam tidak dikirim', () => {
    expect(shouldAutoSubmitOtp('1234567', LENGTH, null)).toBe(false);
  });

  it('length tidak valid tidak pernah dikirim', () => {
    expect(shouldAutoSubmitOtp('', 0, null)).toBe(false);
    expect(shouldAutoSubmitOtp('123', -3, null)).toBe(false);
  });
});

describe('nextLastSubmitted examples', () => {
  it('menyimpan nilai lengkap', () => {
    expect(nextLastSubmitted('123456', LENGTH, null)).toBe('123456');
  });

  it('mengembalikan null untuk nilai yang belum lengkap', () => {
    expect(nextLastSubmitted('12345', LENGTH, '123456')).toBeNull();
    expect(nextLastSubmitted('', LENGTH, '123456')).toBeNull();
  });
});

describe('Property 28: auto-submit tepat sekali per nilai lengkap', () => {
  it('shouldAutoSubmitOtp(v, 6, last) bernilai true jika dan hanya jika v berisi tepat 6 digit dan v !== last', () => {
    fc.assert(
      fc.property(digitsArb(0, 10), lastArb, (value, last) => {
        const expected = value.length === LENGTH && value !== last;
        expect(shouldAutoSubmitOtp(value, LENGTH, last)).toBe(expected);
      }),
      RUNS,
    );
  });

  it('nilai kurang dari enam digit tidak pernah dikirim', () => {
    fc.assert(
      fc.property(digitsArb(0, LENGTH - 1), lastArb, (value, last) => {
        expect(shouldAutoSubmitOtp(value, LENGTH, last)).toBe(false);
      }),
      RUNS,
    );
  });

  it('nilai lengkap yang sama dengan lastSubmitted tidak dikirim lagi', () => {
    fc.assert(
      fc.property(digitsArb(LENGTH, LENGTH), (value) => {
        expect(shouldAutoSubmitOtp(value, LENGTH, value)).toBe(false);
      }),
      RUNS,
    );
  });

  it('string yang mengandung non-digit tidak pernah dikirim', () => {
    fc.assert(
      fc.property(digitsArb(0, LENGTH - 1), nonDigitArb, lastArb, (head, bad, last) => {
        // Satu karakter non-digit di dalam string enam karakter; sisanya diisi digit.
        const value = (head + bad).padEnd(LENGTH, '0');
        expect(value).toHaveLength(LENGTH);
        expect(shouldAutoSubmitOtp(value, LENGTH, last)).toBe(false);
      }),
      RUNS,
    );
  });

  it('panjang lebih dari enam tidak pernah dikirim', () => {
    fc.assert(
      fc.property(digitsArb(LENGTH + 1, 12), lastArb, (value, last) => {
        expect(shouldAutoSubmitOtp(value, LENGTH, last)).toBe(false);
      }),
      RUNS,
    );
  });

  it('setelah nextLastSubmitted untuk nilai lengkap, shouldAutoSubmitOtp untuk nilai itu bernilai false', () => {
    fc.assert(
      fc.property(digitsArb(LENGTH, LENGTH), lastArb, (value, last) => {
        const stored = nextLastSubmitted(value, LENGTH, last);
        expect(stored).toBe(value);
        expect(shouldAutoSubmitOtp(value, LENGTH, stored)).toBe(false);
      }),
      RUNS,
    );
  });
});
