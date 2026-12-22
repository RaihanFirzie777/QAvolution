// Phase 10 Part 3 (revisi) task 21.1: tes SelectField (sumber ringan + penempatan daftar yang murni).
import * as fs from 'fs';
import * as path from 'path';
import fc from 'fast-check';

import { placeList, SELECT_OPTION_HEIGHT } from '../../../utils/selectPlacement';

const SRC = path.resolve(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(SRC, 'components/defect/SelectField.tsx'), 'utf8');

describe('SelectField source', () => {
  it('opens a transparent translucent Modal, closes on outside tap and system back', () => {
    const modal = /<Modal\b[^>]*>/.exec(src)?.[0] ?? '';
    expect(modal).toMatch(/transparent/);
    expect(modal).toMatch(/statusBarTranslucent/);
    expect(modal).toMatch(/onRequestClose=\{close\}/);
    expect(src).toMatch(/useBackClosable\(open, close\)/);
    expect(src).toMatch(/style=\{s\.backdrop\} onPress=\{close\}/);
  });

  it('exposes button role, expanded state, and radio options', () => {
    expect(src).toMatch(/accessibilityRole="button"/);
    expect(src).toMatch(/accessibilityState=\{\{ expanded: open/);
    expect(src).toMatch(/accessibilityRole="radio"/);
    expect(src).toMatch(/alignSelf: 'stretch'/);
  });

  it('supports label, value, options, onChange, disabled, placeholder, and note props', () => {
    for (const p of ['label', 'value', 'options', 'onChange', 'disabled', 'placeholder', 'note']) {
      expect(src).toMatch(new RegExp(`\\b${p}\\??:`));
    }
  });
});

describe('placeList', () => {
  it('places the list below the trigger when there is room', () => {
    const r = placeList({ x: 10, y: 100, width: 200, height: 44 }, 5, 800);
    expect(r.top).toBe(148);
    expect(r.maxHeight).toBe(5 * SELECT_OPTION_HEIGHT + 2);
  });

  it('flips above the trigger when the bottom is cramped', () => {
    const r = placeList({ x: 10, y: 700, width: 200, height: 44 }, 12, 800);
    expect(r.top + r.maxHeight).toBeLessThanOrEqual(700);
  });

  it('property: the list always stays inside the window vertically', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 400, max: 1200 }),
        fc.integer({ min: 0, max: 100 }),
        fc.integer({ min: 0, max: 20 }),
        (windowHeight, pct, count) => {
          const y = Math.round(((windowHeight - 100) * pct) / 100);
          const r = placeList({ x: 0, y, width: 100, height: 44 }, count, windowHeight);
          expect(r.top).toBeGreaterThanOrEqual(0);
          expect(r.top + r.maxHeight).toBeLessThanOrEqual(windowHeight);
          expect(r.maxHeight).toBeGreaterThan(0);
        },
      ),
      { numRuns: 100 },
    );
  });
});
