import fc from 'fast-check';
import { OTP_MASK_CHAR, maskOtp, maskOtpChar } from '../otpMask';

// Feature: phase9-workspace-defect-tracker, Property 5: Masking OTP
// **Validates: Requirements 5.1**

const digitsArb = fc
  .array(fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), { maxLength: 12 })
  .map((a) => a.join(''));

describe('otpMask examples', () => {
  it('maskOtpChar returns the mask for a digit and empty otherwise', () => {
    expect(maskOtpChar('7')).toBe(OTP_MASK_CHAR);
    expect(maskOtpChar('')).toBe('');
    expect(maskOtpChar(undefined)).toBe('');
  });

  it('empty value gives all-empty positions', () => {
    expect(maskOtp('', 6)).toEqual(['', '', '', '', '', '']);
  });

  it('one digit fills only the first position', () => {
    expect(maskOtp('5', 6)).toEqual([OTP_MASK_CHAR, '', '', '', '', '']);
  });

  it('six digits fill every position without revealing digits', () => {
    const result = maskOtp('123456', 6);
    expect(result).toEqual(Array(6).fill(OTP_MASK_CHAR));
    expect(result.join('')).not.toMatch(/\d/);
  });

  it('negative or NaN length gives an empty array', () => {
    expect(maskOtp('123', -1)).toEqual([]);
    expect(maskOtp('123', Number.NaN)).toEqual([]);
  });
});

describe('otpMask properties', () => {
  it('result never contains a digit', () => {
    fc.assert(
      fc.property(digitsArb, fc.integer({ min: 0, max: 12 }), (value, length) => {
        expect(maskOtp(value, length).join('')).not.toMatch(/[0-9]/);
      }),
      { numRuns: 100 },
    );
  });

  it('result length equals length', () => {
    fc.assert(
      fc.property(digitsArb, fc.integer({ min: 0, max: 12 }), (value, length) => {
        expect(maskOtp(value, length)).toHaveLength(length);
      }),
      { numRuns: 100 },
    );
  });

  it('masked count equals min(value.length, length)', () => {
    fc.assert(
      fc.property(digitsArb, fc.integer({ min: 0, max: 12 }), (value, length) => {
        const masked = maskOtp(value, length).filter((c) => c.includes(OTP_MASK_CHAR));
        expect(masked).toHaveLength(Math.min(value.length, length));
      }),
      { numRuns: 100 },
    );
  });

  it('negative or NaN length gives an empty array', () => {
    fc.assert(
      fc.property(
        digitsArb,
        fc.oneof(fc.integer({ min: -1000, max: -1 }), fc.constant(Number.NaN)),
        (value, length) => {
          expect(maskOtp(value, length)).toEqual([]);
        },
      ),
      { numRuns: 100 },
    );
  });
});
