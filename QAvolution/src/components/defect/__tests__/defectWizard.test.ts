// Phase 10 Part 3 revisi, task 11.4: tes sumber ringan untuk kerangka DefectWizard.
import * as fs from 'fs';
import * as path from 'path';
import { DICT, MODULES } from '../../../i18n/locales';
import shell from '../../../i18n/locales/defectWizardShell';

const SRC = path.resolve(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(SRC, 'components/defect/DefectWizard.tsx'), 'utf8');

describe('DefectWizard', () => {
  it('every t() key exists in id and en', () => {
    const used = new Set([...src.matchAll(/t\('([^']+)'/g)].map((m) => m[1]));
    // Label langkah dibentuk dinamis dari WIZARD_STEPS.
    for (const s of ['info', 'review', 'send']) used.add(`defect.wiz.shell.step.${s}`);
    expect(used.size).toBeGreaterThan(10);
    for (const k of used) {
      expect([k, DICT.id[k]]).toEqual([k, expect.any(String)]);
      expect([k, DICT.en[k]]).toEqual([k, expect.any(String)]);
    }
  });

  it('keeps its keys in the registered defectWizardShell module with identical id and en keys', () => {
    expect(MODULES.defectWizardShell).toBe(shell);
    expect(Object.keys(shell.id).sort()).toEqual(Object.keys(shell.en).sort());
    for (const k of Object.keys(shell.id)) expect(k.startsWith('defect.wiz.shell.')).toBe(true);
  });

  it('registers on the overlay stack and follows wizardBack', () => {
    expect(src).toMatch(/useBackClosable\(true, onBack\)/);
    expect(src).toMatch(/<BackGuard key=\{guardKey\} onBack=\{handleBack\} \/>/);
    expect(src).toMatch(/onRequestClose=\{handleBack\}/);
    expect(src).toMatch(/wizardBack\(step, busyRef\.current\)/);
    expect(src).toMatch(/setGuardKey\(\(k\) => k \+ 1\)/);
    expect(src).toMatch(/useConfirmDialog\(\)/);
    expect(src).toMatch(/confirm\(\{/);
    expect(src).toMatch(/tone: 'danger'/);
    expect(src).toMatch(/onConfirm: close/);
    expect(src).not.toMatch(/Alert/);
    // dialog dirender di dalam pohon Modal wizard
    expect(src.indexOf('{dialog}')).toBeGreaterThan(src.indexOf('<Modal '));
    expect(src.indexOf('{dialog}')).toBeLessThan(src.indexOf('</Modal>'));
    expect(src).toMatch(/step === 'info' && activeId === null && infoDirty/);
  });

  it('holds operationBusy while busy and releases it on cleanup', () => {
    expect(src).toMatch(/DEFECT_WIZARD_BUSY_NAME = 'defect'/);
    expect(src).toMatch(/setOperationBusy\(DEFECT_WIZARD_BUSY_NAME, true\)/);
    expect(src).toMatch(/return \(\) => setOperationBusy\(DEFECT_WIZARD_BUSY_NAME, false\)/);
    expect(src).toMatch(/const busy = visible && \(infoBusy \|\| sendBusy\)/);
  });

  it('saves groups to the store, reads them back, and reports changes on close', () => {
    expect(src).toMatch(/saveDefectGroup\(created\)/);
    expect(src).toMatch(/saveDefectGroup\(next\)/);
    expect(src).toMatch(/defectGroupById\(state, activeId\)/);
    expect(src).toMatch(/onClose\(changedRef\.current\)/);
    expect(src).toMatch(/onCreate=\{handleCreate\}/);
    expect(src).toMatch(/onChange=\{handleChange\}/);
    expect(src).toMatch(/onFinish=\{close\}/);
    expect(src).toMatch(/onBusyChange=\{setSendBusy\}/);
    expect(src).toMatch(/onBusyChange=\{setInfoBusy\}/);
    expect(src).toMatch(/onDirtyChange=\{setInfoDirty\}/);
    expect(src).toMatch(/setStep\(groupId \? 'review' : 'info'\)/);
    // Tidak bergantung pada modal lama yang dihapus di task 12.2.
    expect(src).not.toMatch(/DefectFormModal|DefectImportModal/);
  });
});
