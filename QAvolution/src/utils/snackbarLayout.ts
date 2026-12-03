// src/utils/snackbarLayout.ts
// Perhitungan posisi snackbar di atas layar (murni, mudah diuji).

/** Jarak kecil antara tepi bawah status bar (inset atas) dan snackbar. */
export const SNACKBAR_TOP_GAP = 8;
/** Jarak vertikal awal animasi masuk/keluar (negatif = dari atas). */
export const SNACKBAR_SLIDE_OFFSET = -24;

/** Margin atas snackbar: inset atas dengan nilai tidak valid dianggap 0, ditambah jarak kecil. */
export function snackbarTopMargin(insetTop: number): number {
  const top = Number.isFinite(insetTop) && insetTop > 0 ? insetTop : 0;
  return top + SNACKBAR_TOP_GAP;
}
