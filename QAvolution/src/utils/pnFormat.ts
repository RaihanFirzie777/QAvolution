/**
 * Format Personal Number di layar login (Phase 9, Requirement 84 dan 85). Fungsi murni, tanpa React.
 */

/** Jumlah digit minimum PN agar login boleh dikirim (Requirement 84.2). */
export const PN_MIN_DIGITS = 8;

/** Jumlah digit awal PN yang tetap tampil saat PN tersimpan terkunci (Requirement 85.1). */
export const PN_VISIBLE_DIGITS = 2;

/** Jumlah bintang pengganti digit PN tersembunyi (Requirement 85.1). */
export const PN_MASK_LENGTH = 6;

/**
 * PN tersamarkan: 2 digit awal lalu 6 bintang, misalnya "90******".
 * PN kosong menghasilkan string kosong.
 */
export function maskPn(pn: string): string {
  const value = pn.trim();
  if (value.length === 0) return '';
  return value.slice(0, PN_VISIBLE_DIGITS) + '*'.repeat(PN_MASK_LENGTH);
}

/** PN valid bila terdiri dari minimal PN_MIN_DIGITS digit setelah spasi di tepi dibuang. */
export function isValidPn(pn: string): boolean {
  return new RegExp(`^\\d{${PN_MIN_DIGITS},}$`).test(pn.trim());
}
