// Phase 10 Part 3 (revisi) task 22.1. **Validates: Requirements 19.1, 19.2, 19.3, 19.9**
import fc from 'fast-check';
import defectTableActions from '../../i18n/locales/defectTableActions';
import { DICT, MODULES } from '../../i18n/locales';
import {
  ACTION_COLUMN_WIDTH,
  MENU_ITEM_HEIGHT,
  MENU_WIDTH,
  ROW_HEIGHT,
  TICKET_ACTIONS,
  menuPosition,
  ticketActionLabelKey,
} from '../defectTableActions';

describe('defectTableActions', () => {
  it('lists view, update, delete with fixed sizes', () => {
    expect([...TICKET_ACTIONS]).toEqual(['view', 'update', 'delete']);
    expect(ROW_HEIGHT).toBeGreaterThanOrEqual(44);
    expect(ACTION_COLUMN_WIDTH).toBeGreaterThanOrEqual(44);
  });

  it('maps every action to an existing i18n key', () => {
    for (const a of TICKET_ACTIONS) {
      const k = ticketActionLabelKey(a);
      expect(DICT.id[k]).toBeTruthy();
      expect(DICT.en[k]).toBeTruthy();
    }
    expect(DICT.id['defect.table.action.view']).toBe('Lihat');
    expect(DICT.id['defect.table.action.delete']).toBe('Hapus');
  });

  it('menuPosition keeps the menu inside the window', () => {
    const menuH = TICKET_ACTIONS.length * MENU_ITEM_HEIGHT + 2;
    fc.assert(
      fc.property(
        fc.integer({ min: 320, max: 1200 }),
        fc.integer({ min: 400, max: 1600 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (w, h, fx, fy) => {
          const anchor = { x: Math.floor(fx * (w - 44)), y: Math.floor(fy * (h - 44)), width: 44, height: 44 };
          const pos = menuPosition(anchor, { width: w, height: h });
          return pos.left >= 8 && pos.left + MENU_WIDTH <= w && pos.top >= 8 && pos.top + menuH <= h;
        },
      ),
    );
  });

  it('menuPosition opens below when it fits and above near the bottom', () => {
    const a = { x: 300, y: 100, width: 44, height: 44 };
    expect(menuPosition(a, { width: 400, height: 800 }).top).toBe(148);
    const low = { x: 300, y: 700, width: 44, height: 44 };
    expect(menuPosition(low, { width: 400, height: 800 }).top).toBeLessThan(700);
  });
});

describe('defectTableActions i18n', () => {
  it('is registered, id/en keys identical, prefixed defect.table.', () => {
    expect(MODULES.defectTableActions).toBe(defectTableActions);
    const id = Object.keys(defectTableActions.id).sort();
    expect(id).toEqual(Object.keys(defectTableActions.en).sort());
    expect(id.every((k) => k.startsWith('defect.table.'))).toBe(true);
    expect(DICT.id['defect.table.rowsPerPage']).toBe('Baris per halaman');
    expect(DICT.en['defect.table.rowsPerPage']).toBe('Rows per page');
  });

  it('has the range text; old footer pager keys are gone (task 47.1, task 65.2)', () => {
    expect(DICT.id['defect.table.footer.showing']).toBe('Menampilkan {from}–{to} dari {total} data');
    expect(DICT.en['defect.table.footer.showing']).toBe('Showing {from}–{to} of {total} data');
    // Tombol dan ukuran halaman sekarang memakai kunci umum `pager.*` lewat TablePager.
    for (const k of ['defect.table.footer.prev', 'defect.table.footer.next', 'defect.table.footer.perPage']) {
      expect(DICT.id[k]).toBeUndefined();
      expect(DICT.en[k]).toBeUndefined();
      expect(k in defectTableActions.id).toBe(false);
      expect(k in defectTableActions.en).toBe(false);
    }
  });
});
