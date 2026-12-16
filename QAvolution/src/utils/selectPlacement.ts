// Phase 10 Part 3 (revisi) task 21.1: penempatan daftar opsi SelectField. Murni, tanpa React atau native.

export type SelectAnchor = { x: number; y: number; width: number; height: number };

export const SELECT_OPTION_HEIGHT = 44;
export const SELECT_MAX_LIST_HEIGHT = 260;
const EDGE = 8;

/**
 * Posisi daftar: di bawah tombol bila muat, selain itu di atas. Mengembalikan `top` dan `maxHeight`
 * dalam koordinat jendela.
 */
export function placeList(
  anchor: SelectAnchor,
  optionCount: number,
  windowHeight: number,
): { top: number; maxHeight: number } {
  const wanted = Math.min(SELECT_MAX_LIST_HEIGHT, Math.max(1, optionCount) * SELECT_OPTION_HEIGHT + 2);
  const below = windowHeight - (anchor.y + anchor.height) - EDGE;
  if (below >= wanted || below >= anchor.y - EDGE) {
    return {
      top: anchor.y + anchor.height + 4,
      maxHeight: Math.max(SELECT_OPTION_HEIGHT, Math.min(wanted, below - 4)),
    };
  }
  const h = Math.max(SELECT_OPTION_HEIGHT, Math.min(wanted, anchor.y - EDGE - 4));
  return { top: anchor.y - h - 4, maxHeight: h };
}
