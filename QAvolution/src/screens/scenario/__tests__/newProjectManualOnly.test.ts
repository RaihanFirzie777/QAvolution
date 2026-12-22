// Task 1 (Phase 11 Part 3): form Manual tanpa pilihan cara membuat.
import { readFileSync } from 'fs';
import { join } from 'path';
import scenario from '../../../i18n/locales/scenario';

const src = readFileSync(join(__dirname, '..', 'NewProjectScreen.tsx'), 'utf8');

describe('NewProjectScreen tanpa pilihan cara membuat', () => {
  it('tidak memuat field sc.new.how maupun chip sc.mode.manual', () => {
    expect(src).not.toContain('sc.new.how');
    expect(src).not.toContain('sc.mode.manual');
    expect(src).not.toMatch(/modeOption|setMode|clearError\('mode'\)/);
  });

  it('tetap mengirim mode manual ke createProject', () => {
    expect(src).toMatch(/createProject\(\s*\{[\s\S]*?mode: 'manual'/);
  });

  it('kunci locale id dan en untuk scenario tetap identik', () => {
    expect(Object.keys(scenario.id).sort()).toEqual(Object.keys(scenario.en).sort());
  });
});
