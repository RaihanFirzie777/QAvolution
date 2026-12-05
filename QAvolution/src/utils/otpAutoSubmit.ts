/**
 * Keputusan kirim OTP otomatis (Phase 9, Requirement 19, D30). Fungsi murni, tanpa React.
 */

/** True bila value terdiri dari tepat `length` digit 0-9. `length` harus bilangan bulat positif. */
function isCompleteOtp(value: string, length: number): boolean {
  if (!Number.isInteger(length) || length <= 0) return false;
  return value.length === length && /^[0-9]+$/.test(value);
}

/**
 * True hanya bila value adalah OTP lengkap (tepat `length` digit) dan berbeda dari `lastSubmitted`.
 * Nilai yang sama dengan `lastSubmitted` tidak dikirim lagi.
 */
export function shouldAutoSubmitOtp(value: string, length: number, lastSubmitted: string | null): boolean {
  return isCompleteOtp(value, length) && value !== lastSubmitted;
}

/**
 * Nilai yang perlu disimpan sebagai `lastSubmitted` setelah keputusan kirim.
 * Mengembalikan value bila lengkap, dan null bila belum lengkap agar kode baru dapat dikirim.
 * Parameter `lastSubmitted` tidak dipakai, dan ada hanya agar pemanggil memakai bentuk yang sama.
 */
export function nextLastSubmitted(value: string, length: number, _lastSubmitted: string | null): string | null {
  return isCompleteOtp(value, length) ? value : null;
}
