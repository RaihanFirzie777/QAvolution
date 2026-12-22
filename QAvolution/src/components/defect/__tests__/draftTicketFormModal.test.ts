// Phase 10 (task 35.2): pemeriksaan sumber ringan DraftTicketFormModal.
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const src = read('components/defect/DraftTicketFormModal.tsx');

describe('DraftTicketFormModal', () => {
  it('has every t() key in id and en', () => {
    const keys = [...src.matchAll(/\bt\('([^']+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(8);
    for (const k of keys) {
      expect(DICT.id[k]).toBeTruthy();
      expect(DICT.en[k]).toBeTruthy();
    }
    expect(DICT.en['defect.draft.form.addTitle']).toBe('Add Defect Ticket');
    expect(DICT.en['defect.draft.form.editTitle']).toBe('Edit Draft');
    expect(DICT.en['defect.draft.form.add']).toBe('Add to Draft');
    expect(DICT.en['defect.draft.form.save']).toBe('Save Changes');
  });

  it('uses the shared fields without a Jira Task Link, and the project attachment picker', () => {
    expect(src).toMatch(/<DefectTicketFields\s+mode="create"/);
    expect(src).not.toMatch(/sitSlot|checkSit|sitInput/);
    expect(src).toMatch(/pickMediaAll\(pickerPort \?\? expoPickerPort, source\)/);
    expect(src).toMatch(/MAX_ATTACHMENTS/);
    expect(src).toMatch(/width: 72, height: 72/);
    expect(src).toContain("'defect.ticket.attach.onlyImage'");
    expect(src).toContain('attachmentUrl: null');
  });

  it('registers with the overlay stack and confirms leaving with changes', () => {
    expect(src).toMatch(/useBackClosable\(true, onBack\)/);
    expect(src).toMatch(/<BackGuard key=\{guardKey\}/);
    expect(src).toMatch(/draftChanged\(/);
    expect(src).toContain("import { useConfirmDialog } from '../useConfirmDialog';");
    expect(src).toMatch(/const \{ confirm, dialog \} = useConfirmDialog\(\);/);
    expect(src).toMatch(/confirm\(\{/);
    expect(src).toMatch(/<\/ModalFrame>\s*\{dialog\}\s*<\/Modal>/);
    expect(src).not.toMatch(/\bAlert\b/);
    expect(src).toContain("'defect.draft.leave.discard'");
    expect(src).toMatch(/tone: 'danger'/);
  });

  it('enables the primary button only when draftIssues is empty and builds ids from nextId', () => {
    expect(src).toMatch(/const canSave = draftIssues\(item\)\.length === 0/);
    expect(src).toMatch(/disabled=\{!canSave\}/);
    expect(src).toMatch(/idFactory\?\.\(\) \?\? generateDraftId\(\)/);
    expect(src).toMatch(/nextId\('TD'/);
    expect(src).toMatch(/newDraftItem\(/);
    expect(src).not.toMatch(/Linking|jiraClient\b.*create|createDefectIssue/);
  });
});
