// Phase 10 task 25.1: pemeriksaan sumber TicketActionHost (logika aksi tiket yang diekstrak dari DefectTrackerScreen).
// **Validates: Requirements 24.4, 24.5, 23.4**
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';

const src = fs.readFileSync(path.resolve(__dirname, '..', 'TicketActionHost.tsx'), 'utf8');

describe('TicketActionHost', () => {
  it('semua kunci teks tersedia di id dan en', () => {
    const keys = [...src.matchAll(/t\('([a-z]+\.[^']+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      expect([key, typeof DICT.id[key]]).toEqual([key, 'string']);
      expect([key, typeof DICT.en[key]]).toEqual([key, 'string']);
    }
  });

  it('menyediakan api onAction, actionsDisabled, busy, errorNotice lewat children', () => {
    expect(src).toContain('children: (api: TicketActionApi) => React.ReactNode;');
    expect(src).toContain('{children(api)}');
    expect(src).toContain('onAction,');
    expect(src).toContain('actionsDisabled: ticketActionsDisabled(patSaved, deleting)');
    expect(src).toContain('<Notice text={deleteError} tone="danger" />');
  });

  it('menyambungkan modal Lihat dan Update (Requirement 19.4, 19.5, 19.6)', () => {
    expect(src).toContain('<DefectTicketDetailModal');
    expect(src).toContain('<DefectTicketEditModal');
    expect(src).toContain("if (action === 'view')");
    expect(src).toContain('setViewKey(issue.key)');
    expect(src).toContain('setEditKey(issue.key)');
    expect(src).toContain('onClose={closeEdit}');
    expect(src).toMatch(
      /if \(saved\) \{\s*onChanged\(\);\s*notify\(t\('defect\.table\.update\.success'\)\);/,
    );
    expect(DICT.id['defect.table.update.success']).toBe('Tiket diperbarui');
  });

  it('Hapus: dialog konfirmasi (bukan Alert), deleteIssue, removeDefectByKey, onChanged, notify (Requirement 19.7, 19.8, 54.3)', () => {
    expect(src).not.toContain('Alert.alert');
    expect(src).not.toMatch(/from 'react-native'/);
    expect(src).toContain("import { useConfirmDialog } from '../useConfirmDialog';");
    expect(src).toContain('const { confirm, dialog } = useConfirmDialog();');
    const onAction = src.slice(src.indexOf('const onAction'), src.indexOf('const api: TicketActionApi'));
    expect(onAction).toContain('confirm({');
    expect(onAction).toContain("tone: 'danger'");
    expect(onAction).toContain("confirmLabel: t('defect.table.delete.confirm')");
    expect(onAction).toContain("cancelLabel: t('defect.table.delete.cancel')");
    expect(onAction).toContain('onConfirm: () => void runDelete(issue)');
    // Batal tidak memanggil apa pun (tanpa onCancel); hapus hanya lewat onConfirm.
    expect(onAction).not.toContain('onCancel');
    expect(src.match(/runDelete\(/g)).toHaveLength(1);
    // Dialog dirender sekali di dalam host, di samping children dan modal Lihat/Update.
    expect(src.match(/\{dialog\}/g)).toHaveLength(1);
    expect(src.indexOf('{dialog}')).toBeGreaterThan(src.indexOf('<DefectTicketEditModal'));
    expect(src).toContain("t('defect.table.delete.title')");
    expect(src).toContain("t('defect.table.delete.message', deleteConfirmParams(issue))");
    expect(src).toContain("t('defect.table.delete.message', deleteConfirmParams(issue))");
    expect(src).toContain('client.deleteIssue(issue.key)');
    const okBranch = src.slice(src.indexOf('if (r.ok) {'));
    expect(okBranch.indexOf('removeDefectByKey(issue.key)')).toBeGreaterThan(0);
    expect(okBranch.indexOf('removeDefectByKey(issue.key)')).toBeLessThan(okBranch.indexOf('onChanged();'));
    expect(src).toContain("notify(t('defect.table.delete.success'))");
    expect(DICT.id['defect.table.delete.success']).toBe('Tiket dihapus');
    expect(src).toContain('deleteErrorKey(r.error, r.message)');
    const failBranch = src.slice(src.indexOf('} else if (mountedRef.current) {'), src.indexOf('} catch {'));
    expect(failBranch).not.toContain('removeDefectByKey');
    expect(failBranch).not.toContain('onChanged()');
  });

  it('onDeleted opsional dipanggil dengan key setelah removeDefectByKey dan sebelum onChanged', () => {
    expect(src).toContain('onDeleted?: (key: string) => void;');
    const okBranch = src.slice(src.indexOf('if (r.ok) {'));
    const iRemove = okBranch.indexOf('removeDefectByKey(issue.key)');
    const iDeleted = okBranch.indexOf('onDeleted?.(issue.key)');
    expect(iDeleted).toBeGreaterThan(iRemove);
    expect(iDeleted).toBeLessThan(okBranch.indexOf('onChanged();'));
    const failBranch = src.slice(src.indexOf('} else if (mountedRef.current) {'), src.indexOf('} catch {'));
    expect(failBranch).not.toContain('onDeleted');
  });

  it('aksi nonaktif saat hapus berjalan atau PAT belum ada; sesi ditandai sibuk; ketukan ganda dicegah', () => {
    expect(src).toContain("setOperationBusy('defect', true)");
    expect(src).toContain("setOperationBusy('defect', false)");
    expect(src).toContain('if (deletingRef.current || client === null) return;');
    expect(src).toContain('if (mountedRef.current) setDeleting(false);');
  });

  // Phase 10 task 45.2 (Requirement 44.2, 44.3): aktivitas Update dan Delete hanya di jalur sukses.
  it('Update berhasil mencatat "Update defect ticket" dengan <KEY> · <judul>; batal atau gagal tidak mencatat', () => {
    expect(src).toContain('const { removeDefectByKey, recordDefectActivity } = useStore();');
    expect(src).toContain('editTargetRef.current = { key: issue.key, summary: issue.summary };');
    const close = src.slice(src.indexOf('const closeEdit'), src.indexOf('const runDelete'));
    expect(close).toContain('editTargetRef.current = null;');
    expect(close).toContain('ticketActivityDescription(target.key, target.summary)');
    // Pemanggilan hanya di dalam if (saved).
    const savedBranch = close.slice(close.indexOf('if (saved) {'));
    expect(savedBranch).toContain("recordActivityRef.current('Update defect ticket'");
    expect(close.slice(0, close.indexOf('if (saved) {'))).not.toContain('recordActivityRef.current(');
  });

  it('Hapus berhasil mencatat "Delete defect ticket"; gagal tidak mencatat', () => {
    const del = src.slice(src.indexOf('const runDelete'), src.indexOf('const onAction'));
    const okBranch = del.slice(del.indexOf('if (r.ok) {'), del.indexOf('} else if (mountedRef.current) {'));
    expect(okBranch).toContain(
      "recordActivityRef.current('Delete defect ticket', ticketActivityDescription(issue.key, issue.summary))",
    );
    expect(del.slice(del.indexOf('} else if (mountedRef.current) {'))).not.toContain('recordActivityRef.current(');
    expect(src.match(/recordActivityRef\.current\(/g)).toHaveLength(2);
  });

  it('aksi store dipegang lewat ref, bukan dependensi efek', () => {
    expect(src).toContain('recordActivityRef.current = recordDefectActivity;');
    expect(src).not.toMatch(/useEffect\([^]*recordDefectActivity[^]*\[[^\]]*recordDefectActivity/);
  });

  it('kunci i18n penghapusan dan pembaruan ada di id dan en', () => {
    for (const k of [
      'defect.table.delete.title',
      'defect.table.delete.failed',
      'defect.table.delete.error.generic',
      'defect.table.update.success',
    ]) {
      expect(typeof DICT.id[k]).toBe('string');
      expect(typeof DICT.en[k]).toBe('string');
    }
  });
});
