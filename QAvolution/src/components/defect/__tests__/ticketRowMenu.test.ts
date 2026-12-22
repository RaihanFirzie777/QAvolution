// Phase 10 (task 35.2): pemeriksaan sumber ringan untuk menu ⋮ bersama.
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';
import { MENU_ITEM_HEIGHT, menuPosition } from '../../../utils/defectTableActions';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('TicketRowMenu', () => {
  const src = read('components/defect/TicketRowMenu.tsx');

  it('exposes the floating menu and a button+menu component with a default action subset', () => {
    expect(src).toMatch(/export function TicketRowMenu\(/);
    expect(src).toMatch(/export default function TicketRowMenuButton\(/);
    expect(src).toMatch(/actions = TICKET_ACTIONS/);
    expect(src).toMatch(/visible: boolean/);
    expect(src).toMatch(/onSelect: \(action: TicketAction\) => void/);
  });

  it('closes on back and backdrop, and closes before reporting the selection', () => {
    expect(src).toMatch(/useBackClosable\(visible, onClose\)/);
    expect(src).toContain('ellipsis-vertical');
    expect(src).toMatch(/setMenu\(null\);\s*onSelect\(action\);/);
  });

  it('uses only i18n keys that exist in id and en', () => {
    for (const k of [...src.matchAll(/t\('([^']+)'/g)].map((m) => m[1])) {
      expect(DICT.id[k]).toBeTruthy();
      expect(DICT.en[k]).toBeTruthy();
    }
  });

  it('menuPosition accounts for a smaller action subset', () => {
    const anchor = { x: 300, y: 770, width: 44, height: 44 };
    const win = { width: 400, height: 800 };
    const two = menuPosition(anchor, win, 2);
    const three = menuPosition(anchor, win, 3);
    expect(two.top + 2 * MENU_ITEM_HEIGHT + 2).toBeLessThanOrEqual(win.height - 8);
    expect(three.top + 3 * MENU_ITEM_HEIGHT + 2).toBeLessThanOrEqual(win.height - 8);
  });
});
