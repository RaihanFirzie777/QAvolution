/**
 * Keputusan cold start untuk sesi tersimpan (Requirement 13.8, aturan A14 yang direvisi opsi 1).
 * Berupa fungsi murni agar bisa diuji tanpa React Native.
 */

/**
 * True bila sesi tersimpan harus dihapus saat cold start.
 * Biometrik aktif: sesi dibiarkan agar login biometrik di Layar_Login bisa memakainya (Requirement 86.2).
 * Biometrik tidak aktif: sesi dihapus (Requirement 13.1).
 */
export function shouldClearSessionOnColdStart(biometricEnabled: boolean): boolean {
  return !biometricEnabled;
}
