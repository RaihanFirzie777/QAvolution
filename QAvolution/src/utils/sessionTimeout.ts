// Logika waktu sesi habis karena tidak aktif (Phase 9, Requirement 12, D22, D23).
// Murni: tanpa React, tanpa modul native.

/** Batas tidak aktif: 10 menit. */
export const SESSION_IDLE_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * True bila sesi habis. Tidak pernah habis selama ditunda (`deferred`) dan
 * tidak habis bila jam mundur (`now < lastActivityAt`).
 */
export function isSessionExpired(
  lastActivityAt: number,
  now: number,
  timeoutMs: number = SESSION_IDLE_TIMEOUT_MS,
  deferred: boolean = false,
): boolean {
  if (deferred) return false;
  if (now < lastActivityAt) return false;
  return now - lastActivityAt >= timeoutMs;
}

/** Sisa waktu sampai habis. Jam mundur menghasilkan `timeoutMs`. */
export function msUntilExpiry(
  lastActivityAt: number,
  now: number,
  timeoutMs: number = SESSION_IDLE_TIMEOUT_MS,
): number {
  if (now < lastActivityAt) return timeoutMs;
  return Math.max(0, lastActivityAt + timeoutMs - now);
}

/**
 * Waktu aktivitas terakhir yang baru saat penundaan berakhir di `endedAt`,
 * sehingga jendela timeout dimulai ulang dari saat itu.
 */
export function endDeferral(lastActivityAt: number, endedAt: number): number {
  return Math.max(lastActivityAt, endedAt);
}
