// Phase 10 Part 3 (revisi) task 22.1: logika murni kolom aksi tabel tiket (Requirement 19.1, 19.2, 19.3, 19.9).
// Tanpa React atau native.

export const TICKET_ACTIONS = ['view', 'update', 'delete'] as const;
export type TicketAction = (typeof TICKET_ACTIONS)[number];

/** Tinggi tetap setiap baris data dan header agar kolom aksi sejajar dengan bagian yang bisa digeser. */
export const ROW_HEIGHT = 56;
export const HEADER_HEIGHT = 44;
export const ACTION_COLUMN_WIDTH = 52;

export const MENU_WIDTH = 168;
export const MENU_ITEM_HEIGHT = 44;
const EDGE = 8;

export type MenuAnchor = { x: number; y: number; width: number; height: number };
export type WindowSize = { width: number; height: number };

const LABEL_KEYS: Record<TicketAction, string> = {
  view: 'defect.table.action.view',
  update: 'defect.table.action.update',
  delete: 'defect.table.action.delete',
};

/** Kunci i18n untuk pilihan menu. */
export function ticketActionLabelKey(action: TicketAction): string {
  return LABEL_KEYS[action];
}

/**
 * Posisi menu (koordinat jendela): rata kanan dengan tombol, di bawahnya bila muat, selain itu di atasnya.
 * Hasil selalu berada di dalam jendela bila jendela cukup besar.
 */
export function menuPosition(
  anchor: MenuAnchor,
  window: WindowSize,
  actionCount: number = TICKET_ACTIONS.length,
): { top: number; left: number } {
  const height = actionCount * MENU_ITEM_HEIGHT + 2;
  const maxLeft = Math.max(EDGE, window.width - MENU_WIDTH - EDGE);
  const left = Math.min(maxLeft, Math.max(EDGE, anchor.x + anchor.width - MENU_WIDTH));
  const below = anchor.y + anchor.height + 4;
  const fitsBelow = below + height <= window.height - EDGE;
  const above = anchor.y - height - 4;
  const raw = fitsBelow || above < EDGE ? below : above;
  const maxTop = Math.max(EDGE, window.height - height - EDGE);
  return { top: Math.min(maxTop, Math.max(EDGE, raw)), left };
}
