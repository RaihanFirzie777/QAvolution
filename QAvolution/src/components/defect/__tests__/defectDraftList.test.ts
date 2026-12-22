// Phase 10 Part 3 (revisi, task 11.5): tes sumber ringan untuk DefectDraftList
// (Requirement 12.1 sampai 12.4), mengikuti pola tes komponen yang ada.
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';
import locale from '../../../i18n/locales/defectWizardList';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const keysIn = (text: string) => [...text.matchAll(/t\('(defect\.[^']+)'/g)].map((m) => m[1]);

describe('DefectDraftList', () => {
  const src = read('components/defect/DefectDraftList.tsx');

  it('lists drafts via draftGroups, returns null when empty, and opens a group on tap', () => {
    expect(src).toMatch(/draftGroups\(groups\)/);
    expect(src).toMatch(/if \(drafts\.length === 0\) return null;/);
    expect(src).toMatch(/onPress=\{\(\) => onOpen\(g\.id\)\}/);
    expect(src).toMatch(/groupStatus\(g\)/);
    expect(src).toContain("'defect.wiz.list.status.partial'");
    expect(src).toContain("'defect.wiz.list.status.draft'");
  });

  it('offers delete only when canDeleteGroup, behind a confirm dialog', () => {
    expect(src).toMatch(/canDeleteGroup\(g\) \?/);
    expect(src).toMatch(/useConfirmDialog\(\)/);
    expect(src).toMatch(/confirm\(\{/);
    expect(src).toMatch(/tone: 'danger'/);
    expect(src).toMatch(/onConfirm: \(\) => onDelete\(group\.id\)/);
    expect(src).toMatch(/\{dialog\}/);
    expect(src).not.toMatch(/Alert/);
    // Penghapusan dari store dijalankan pemanggil, bukan komponen ini.
    expect(src).not.toMatch(/deleteDefectGroup\(/);
    expect(src).not.toMatch(/useStore/);
  });
});

describe('defect.wiz.list i18n keys', () => {
  it('every key used by the components exists in id and en', () => {
    const used = new Set(
      ['DefectDraftList.tsx'].flatMap((f) => keysIn(read(`components/defect/${f}`))),
    );
    expect(used.size).toBeGreaterThan(0);
    for (const k of used) {
      expect(k.startsWith('defect.wiz.list.')).toBe(true);
      expect(DICT.id[k]).toBeTruthy();
      expect(DICT.en[k]).toBeTruthy();
    }
  });

  it('the locale file has the same keys in id and en, all with the defect.wiz.list. prefix', () => {
    expect(Object.keys(locale.id).sort()).toEqual(Object.keys(locale.en).sort());
    for (const k of Object.keys(locale.id)) expect(k.startsWith('defect.wiz.list.')).toBe(true);
  });
});
