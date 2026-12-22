// Phase 10 Part 3 revisi, task 11.2: tes sumber ringan untuk DefectReviewStep (pola tes komponen yang ada).
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';
import review from '../../../i18n/locales/defectWizardReview';

const SRC = path.resolve(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(SRC, 'components/defect/DefectReviewStep.tsx'), 'utf8');

describe('DefectReviewStep', () => {
  it('every defect.* key literal used exists in id and en', () => {
    const used = new Set([...src.matchAll(/'(defect\.[A-Za-z0-9_.-]+)'/g)].map((m) => m[1]));
    for (const r of ['pn', 'description', 'date']) used.add(`defect.wiz.review.reason.${r}`);
    for (const s of ['1-Critical', '2-High', '3-Medium', '4-Low']) used.add(`defect.severity.${s}`);
    expect(used.size).toBeGreaterThan(20);
    for (const k of used) {
      expect([k, DICT.id[k]]).toEqual([k, expect.any(String)]);
      expect([k, DICT.en[k]]).toEqual([k, expect.any(String)]);
    }
  });

  it('review locale has identical id and en keys under the defect.wiz.review. prefix', () => {
    expect(Object.keys(review.id).sort()).toEqual(Object.keys(review.en).sort());
    for (const k of Object.keys(review.id)) expect(k.startsWith('defect.wiz.review.')).toBe(true);
  });

  it('is controlled, uses the pure rules, and reuses the picker, calendar, Jira lookup, and links', () => {
    expect(src).toMatch(/onChange\(updateDefectInGroup\(group, current\.defectId, p\)\)/);
    expect(src).toMatch(/renameDefectId\(group, current\.defectId, idText\)/);
    expect(src).toMatch(/addBlankDefect\(group, today/);
    expect(src).toMatch(/removeDefectFromGroup\(group, target\.defectId\)/);
    expect(src).toMatch(/useConfirmDialog\(\)/);
    expect(src).toMatch(/confirm\(\{/);
    expect(src).toMatch(/tone: 'danger'/);
    expect(src).toMatch(/\{dialog\}/);
    expect(src).not.toMatch(/Alert\.alert|import \{[^}]*\bAlert\b/);
    expect(src).toMatch(/indexAfterRemove\(/);
    expect(src).toMatch(/canProceedToSend\(group, today\)/);
    expect(src).toMatch(/canEditGroupHeader\(group\)/);
    expect(src).toMatch(/decideSitLookup\(result, key\)/);
    expect(src).toMatch(/getIssue\(key\)/);
    expect(src).toMatch(/pickMedia\(expoPickerPort, 'gallery'\)/);
    expect(src).toMatch(/<CalendarPicker/);
    expect(src).toMatch(/keyboardType="number-pad"/);
    expect(src).toMatch(/Linking\.openURL\(jiraBrowseUrl\(key\)\)/);
    expect(src).toMatch(/computeAging\(/);
    expect(src).toMatch(/computeDuration\(/);
    expect(src).not.toMatch(/useStore|saveDefectGroup\(/);
  });
});
