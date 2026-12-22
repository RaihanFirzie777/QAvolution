// Requirement 53: setiap daftar test case menampilkan paling banyak satu TC terbuka.

/**
 * Hasil mengetuk test case `id` ketika `current` sedang terbuka.
 * Mengetuk TC yang sedang terbuka menutupnya (null); mengetuk TC lain membukanya
 * dan otomatis menutup yang sebelumnya. Fungsi murni, tidak mengubah masukan.
 */
export function toggleOpenId(current: string | null, id: string): string | null {
  return current === id ? null : id;
}
