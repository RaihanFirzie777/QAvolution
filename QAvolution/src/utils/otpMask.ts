/**
 * Masking OTP (Phase 9, Requirement 5). Fungsi murni, tanpa React.
 */

/** Karakter pengganti digit OTP yang tampil di layar. */
export const OTP_MASK_CHAR = '\u2022';

/** Satu posisi: OTP_MASK_CHAR bila ada digit, '' bila kosong atau undefined. */
export function maskOtpChar(digit: string | undefined): string {
  return digit ? OTP_MASK_CHAR : '';
}

/**
 * Array sepanjang `length`: OTP_MASK_CHAR untuk posisi terisi, '' untuk sisanya.
 * Nilai asli tidak diubah. `length` negatif atau bukan bilangan dianggap 0.
 */
export function maskOtp(value: string, length: number): string[] {
  const size = Number.isFinite(length) && length > 0 ? Math.floor(length) : 0;
  const result: string[] = [];
  for (let i = 0; i < size; i += 1) {
    result.push(maskOtpChar(value[i]));
  }
  return result;
}
