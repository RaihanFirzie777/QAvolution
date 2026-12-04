// src/utils/singleFlight.ts
// Pencegah ketukan ganda (Phase 8, Requirement 20.7, Design D16).
// Ref diset secara sinkron sebelum fn dipanggil, sehingga ketukan kedua di frame yang sama
// tidak lolos walau React belum merender ulang tombol yang dinonaktifkan.

/** Penanda aksi yang sedang berjalan. */
export type FlightRef = { current: boolean };

/**
 * Menjalankan `fn` bila ref belum bernilai true.
 *
 * - Bila `ref.current` sudah true, `fn` tidak dipanggil dan hasilnya undefined.
 * - Selain itu ref diset true sebelum `fn` dipanggil, lalu dilepas setelah `fn` selesai,
 *   baik sukses maupun error. Error tetap diteruskan ke pemanggil.
 */
export async function runOnce<T>(ref: FlightRef, fn: () => T | Promise<T>): Promise<T | undefined> {
  if (ref.current) return undefined;
  ref.current = true;
  try {
    return await fn();
  } finally {
    ref.current = false;
  }
}
