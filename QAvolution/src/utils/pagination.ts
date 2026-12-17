// Phase 10 Part 3: perhitungan paging tabel tiket Jira (Requirement 8.4 sampai 8.6).
// Tanpa React, tanpa import native, dan tanpa request jaringan.

export const PAGE_SIZES = [10, 20, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];
export const DEFAULT_PAGE_SIZE: PageSize = 10;
/** Jumlah tombol halaman terlihat paling banyak (termasuk elipsis). */
export const MAX_VISIBLE_BUTTONS = 5;
export const ELLIPSIS = '…';

export type VisiblePage = number | typeof ELLIPSIS;

/** Jumlah halaman. 0 bila tidak ada data atau ukuran tidak valid. */
export function pageCount(total: number, size: number): number {
  if (!(total > 0) || !(size > 0)) return 0;
  return Math.ceil(total / size);
}

function clampPage(page: number, count: number): number {
  return Math.min(Math.max(1, Math.trunc(page) || 1), Math.max(1, count));
}

/** Rentang baris 1-berbasis `{from, to}` inklusif untuk teks "Menampilkan a–b dari N". Kosong: {0, 0}. */
export function pageRange(page: number, size: number, total: number): { from: number; to: number } {
  const count = pageCount(total, size);
  if (count === 0) return { from: 0, to: 0 };
  const p = clampPage(page, count);
  return { from: (p - 1) * size + 1, to: Math.min(total, p * size) };
}

/** Tombol "Sebelumnya" aktif hanya bila bukan halaman pertama. */
export function hasPrevPage(page: number): boolean {
  return page > 1;
}

/** Tombol "Berikutnya" aktif hanya bila masih ada halaman setelah halaman ini. */
export function hasNextPage(page: number, count: number): boolean {
  return page < count;
}

/** Bar paginasi tampil selama ada data, walau hanya satu halaman. */
export function shouldShowPager(total: number): boolean {
  return total > 0;
}

/** Ukuran halaman dari nilai pilihan (teks). Nilai di luar PAGE_SIZES kembali ke bawaan. */
export function parsePageSize(value: string | number): PageSize {
  const n = Number(value);
  return (PAGE_SIZES as readonly number[]).includes(n) ? (n as PageSize) : DEFAULT_PAGE_SIZE;
}

/**
 * Nomor halaman yang ditampilkan dengan elipsis, paling banyak 5 entri. Halaman pertama, terakhir,
 * dan aktif selalu ada. Contoh: [1,2,3,'…',9], [1,'…',5,'…',9], [1,'…',7,8,9].
 */
export function visiblePages(page: number, count: number): VisiblePage[] {
  if (!(count > 0)) return [];
  if (count <= MAX_VISIBLE_BUTTONS) return Array.from({ length: count }, (_, i) => i + 1);
  const p = clampPage(page, count);
  if (p <= 3) return [1, 2, 3, ELLIPSIS, count];
  if (p >= count - 2) return [1, ELLIPSIS, count - 2, count - 1, count];
  return [1, ELLIPSIS, p, ELLIPSIS, count];
}
