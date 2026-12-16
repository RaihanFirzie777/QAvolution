// Phase 10 Part 3 revisi, task 11.3: pemeriksaan sumber ringan untuk langkah Kirim Defect_Wizard.
import * as fs from 'fs';
import * as path from 'path';
import { DICT, MODULES } from '../../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(SRC, 'components/defect/DefectSendStep.tsx'), 'utf8');

describe('DefectSendStep', () => {
  it('every t() key exists in id and en', () => {
    const used = [...src.matchAll(/t\('([^']+)'/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(10);
    for (const k of used) {
      expect([k, Boolean(DICT.id[k])]).toEqual([k, true]);
      expect([k, Boolean(DICT.en[k])]).toEqual([k, true]);
    }
  });

  it('keeps its own keys in the defectWizardSend module with the defect.wiz.send. prefix', () => {
    const mod = MODULES.defectWizardSend;
    expect(mod).toBeDefined();
    for (const k of Object.keys(mod.id)) expect(k.startsWith('defect.wiz.send.')).toBe(true);
  });

  it('sends one defect per call under the SIT task and stores keys as they are created', () => {
    expect(src).toMatch(/parentKey: group\.sitTaskKey/);
    expect(src).toMatch(/items: \[item\]/);
    expect(src).toMatch(/const queue = pendingDefects\(group\)/);
    expect(src).toMatch(/existingKey: draft\.jiraKey/);
    expect(src).toMatch(/onCreated: \(id, key\) => markDefectCreated\(groupId, id, key\)/);
    expect(src).toMatch(/onAttached: \(id\) => markDefectAttachment\(groupId, id, true\)/);
    expect(src).toMatch(/markDefectAttachment\(groupId, draft\.defectId, false\)/);
  });

  it('downloads URL screenshots, removes cache files, gates on config, and links keys', () => {
    expect(src).toMatch(/downloadPort \?\? expoScreenshotDownloadPort/);
    expect(src).toMatch(/port\.remove\(prepared\.cacheUri\)/);
    expect(src).toMatch(/sendReadiness\(\{ pendingCount: pending\.length, busy, config: DEFECT_JIRA_CONFIG \}\)/);
    expect(src).toMatch(/disabled=\{!readiness\.canSend\}/);
    expect(src).toMatch(/if \(busyRef\.current \|\| !readiness\.canSend\) return;/);
    expect(src).toMatch(/Linking\.openURL\(jiraBrowseUrl\(key\)\)/);
    expect(src).toMatch(/onBusyChange\(busy\)/);
    expect(src).toMatch(/disabled=\{busy\} onPress=\{onBack\}/);
    expect(src).toMatch(/onPress=\{onFinish\}/);
  });
});
