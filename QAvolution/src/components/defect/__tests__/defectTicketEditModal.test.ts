// Phase 10 Part 3 task 22.3: tes sumber ringan DefectTicketEditModal (Requirement 19.5, 19.6, 19.8, 21.5).
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';
import locale from '../../../i18n/locales/defectTicketEdit';

const SRC = path.resolve(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(SRC, 'components/defect/DefectTicketEditModal.tsx'), 'utf8');

describe('DefectTicketEditModal', () => {
  it('uses only t() keys that exist in id and en', () => {
    const keys = [...src.matchAll(/t\('(defect\.edit\.[^']+)'/g)].map((m) => m[1]);
    const dynamic = ['squad', 'demand', 'workingMonths'].map((f) => `defect.edit.field.${f}`);
    expect(keys.length).toBeGreaterThan(8);
    for (const k of [...keys, ...dynamic, 'defect.edit.error.forbidden']) {
      expect(DICT.id[k]).toBeDefined();
      expect(DICT.en[k]).toBeDefined();
    }
    expect(Object.keys(locale.id).sort()).toEqual(Object.keys(locale.en).sort());
    expect(Object.keys(locale.id).every((k) => k.startsWith('defect.edit.'))).toBe(true);
  });

  it('loads through getIssueDetail and saves through buildUpdateFields and updateIssue', () => {
    expect(src).toMatch(/getIssueDetail\(\{ key: issueKey, extraFieldIds \}\)/);
    expect(src).toMatch(/buildUpdateFields\(/);
    expect(src).toMatch(/updateIssue\(\{ key: issueKey, fields \}\)/);
    expect(src).toContain('mode="edit"');
    expect(src).toMatch(/canSaveEdit\(/);
  });

  it('Save is gated by canSaveEdit (Assignee required) and the initial Assignee comes from Jira detail (Req 28)', () => {
    expect(src).toMatch(/canSaveEdit\(ready\.original, edited, ready\.config, busy, \{ newAttachmentCount: newAttachments\.length, fieldsSaved \}\)/);
    expect(src).toMatch(/assigneeName: detailAssigneeName\(detail\.value\)/);
    expect(src).toMatch(/disabled=\{!canSave\}/);
  });

  it('is edge-to-edge, guards back, and marks the operation busy', () => {
    expect(src).toContain('<ModalFrame>');
    expect(src).toMatch(/useBackClosable\(true, onBack\)/);
    expect(src).toMatch(/<BackGuard key=\{guardKey\}/);
    expect(src).toMatch(/setOperationBusy\(EDIT_BUSY_NAME, true\)/);
    expect(src).toMatch(/setOperationBusy\(EDIT_BUSY_NAME, false\)/);
  });

  it('confirms leaving a dirty form with a danger confirm dialog rendered inside the Modal (Req 54.3, 54.5)', () => {
    expect(src).not.toContain('Alert.alert');
    expect(src).toContain("import { useConfirmDialog } from '../useConfirmDialog';");
    expect(src).toContain('const { confirm, dialog } = useConfirmDialog();');
    const handleBack = src.slice(src.indexOf('const handleBack'), src.indexOf('const patch'));
    expect(handleBack).toContain('confirm({');
    expect(handleBack).toContain("title: t('defect.edit.leave.title')");
    expect(handleBack).toContain("message: t('defect.edit.leave.body')");
    expect(handleBack).toContain("confirmLabel: t('defect.edit.leave.discard')");
    expect(handleBack).toContain("cancelLabel: t('defect.edit.leave.keep')");
    expect(handleBack).toContain("tone: 'danger'");
    expect(handleBack).toContain('onConfirm: closeSaved');
    // Batal tidak menutup form: tanpa onCancel.
    expect(handleBack).not.toContain('onCancel');
    // Dialog dirender tepat sekali, di dalam pohon <Modal> form Update.
    expect(src.match(/\{dialog\}/g)).toHaveLength(1);
    const modalTree = src.slice(src.lastIndexOf('<Modal visible'), src.lastIndexOf('</Modal>'));
    expect(modalTree).toContain('{dialog}');
  });

  it('always shows the Attachment section with the read-only gallery and the empty text (Req 39.1, 39.2)', () => {
    expect(src).toContain('<AttachmentGallery');
    expect(src).toContain('<AttachmentViewer');
    expect(src).toMatch(/createAttachmentDownloader\(loadPatFn, downloadPort\)/);
    expect(src).toMatch(/cleanupRef\.current\(\[\]\)/);
    expect(src).toMatch(/ready\.attachments\.length > 0/);
    expect(src).toContain("t('defect.edit.attach.empty')");
    expect(src).toMatch(/attachmentSlot=\{attachmentSlot\}/);
    expect(src).toMatch(/pickMediaAll\(pickerPort \?\? expoPickerPort, source\)/);
    expect(src).toContain('MAX_ATTACHMENTS');
    expect(src).toMatch(/addAttachments\(newAttRef\.current, assets\)/);
    expect(src).toMatch(/width: 72, height: 72/);
    expect(src).toMatch(/uploader/);
  });

  it('calls updateIssue only when fields changed and not yet saved, then uploads one by one (Req 39.4, 39.7)', () => {
    expect(src).toMatch(/planSave\(\{/);
    expect(src).toMatch(/if \(plan\.callUpdate\)/);
    expect(src.match(/\.updateIssue\(/g)?.length).toBe(1);
    expect(src).toMatch(/sendAttachments\(attachmentSender\(client, issueKey\), resolveNew\(queue, issueKey\)\)/);
    // Upload only runs inside the updateOk branch, so an updateIssue failure stops it.
    expect(src.indexOf('if (updateOk) {')).toBeLessThan(src.indexOf('sendAttachments(attachmentSender(client'));
    expect(src).toMatch(/saveOutcome\(\{ updateOk, uploads \}\) === 'closeSaved'\) close\(true\)/);
  });

  it('keeps the form open on partial failure and retries only the failed ones (Req 39.6)', () => {
    expect(src).toContain("t('defect.edit.attach.retry')");
    expect(src).toMatch(/retryTargets\(failedRef\.current\)/);
    expect(src).toMatch(/uniqueReasons\(failedUploads\)/);
    expect(src).toMatch(/remainingNewAttachments\(cur, results\)/);
    const retryBody = src.slice(src.indexOf('const retryUploads'), src.indexOf('const pickAttachment'));
    expect(retryBody).not.toContain('updateIssue');
  });

  it('confirms discarding new images and reports saved fields on close (Req 39.8)', () => {
    expect(src).toMatch(/newAttRef\.current\.length > 0/);
    expect(src).toMatch(/close\(changedRef\.current\)/);
    expect(src).toMatch(/disabled=\{fieldsLocked\}/);
  });

  it('uses attachment keys that exist in id and en', () => {
    const keys = [...src.matchAll(/t\('(defect\.ticket\.attach[^']*)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(3);
    for (const k of [...keys, 'defect.ticket.attachReason']) {
      expect(DICT.id[k]).toBeDefined();
      expect(DICT.en[k]).toBeDefined();
    }
    // Tidak ada kunci defect.edit.* yang tidak terpakai (field.* dipakai dinamis, error.forbidden dari utils).
    const unused = Object.keys(locale.id).filter(
      (k) => !k.startsWith('defect.edit.field.') && k !== 'defect.edit.error.forbidden' && !src.includes(`'${k}'`),
    );
    expect(unused).toEqual([]);
  });

  it('does not call Jira without a PAT and ignores stale responses', () => {
    const noPat = src.indexOf("setLoad({ phase: 'noPat' })");
    const client = src.indexOf('makeClient();');
    expect(noPat).toBeGreaterThan(-1);
    expect(client).toBeGreaterThan(noPat);
    expect(src).toMatch(/token !== tokenRef\.current/);
  });
});
