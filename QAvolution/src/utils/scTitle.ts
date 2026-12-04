// src/utils/scTitle.ts
// Phase 9 Requirement 15: judul SC di Confluence dan pemeriksaan duplikat.
// Fungsi murni, tanpa React dan tanpa modul native.

/** Menghapus spasi di tepi dan melipat spasi berganda (termasuk tab dan newline) menjadi satu spasi. */
function collapseSpaces(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Judul halaman SC: "SC - <judul project>" tanpa tanggal dan jam.
 * Spasi berlebih di judul project dirapikan. Fungsi ini tidak menambahkan tanggal atau jam.
 */
export function buildScPageTitle(projectTitle: string): string {
  return `SC - ${collapseSpaces(projectTitle)}`;
}

/** Bentuk pembanding judul: huruf kecil, spasi dilipat dan dipangkas. */
export function normalizeScTitle(title: string): string {
  return collapseSpaces(title).toLowerCase();
}

/**
 * True bila judul kandidat sama dengan salah satu judul yang sudah ada setelah normalisasi.
 * Daftar kosong selalu menghasilkan false.
 */
export function isDuplicateScTitle(candidate: string, existingTitles: readonly string[]): boolean {
  const target = normalizeScTitle(candidate);
  return existingTitles.some((title) => normalizeScTitle(title) === target);
}
