// Phase 10 task 56.1: tes sumber ConfirmDialog dan useConfirmDialog.
// **Validates: Requirements 54.1, 54.2, 54.4**
import * as fs from 'fs';
import * as path from 'path';

const dir = path.resolve(__dirname, '..');
const dialog = fs.readFileSync(path.join(dir, 'ConfirmDialog.tsx'), 'utf8');
const hook = fs.readFileSync(path.join(dir, 'useConfirmDialog.tsx'), 'utf8');

describe('ConfirmDialog source', () => {
  it('strukturnya sama dengan dialog project', () => {
    expect(dialog).toMatch(/backgroundColor: c\.overlay/);
    expect(dialog).toMatch(/borderRadius: radius\.xl/);
    expect(dialog).toMatch(/accessibilityViewIsModal/);
    expect(dialog).toMatch(/<Txt variant="title" accessibilityRole="header">/);
    expect(dialog).toMatch(/transparent\s+animationType="fade"\s+statusBarTranslucent/);
  });

  it('tidak tertutup sentuhan di luar; back = Batal dan diabaikan saat busy', () => {
    expect(dialog).not.toMatch(/Pressable|TouchableWithoutFeedback/);
    expect(dialog).toMatch(/onRequestClose=\{\(\) => \{\s*if \(!busy\) onCancel\(\);\s*\}\}/);
  });

  it('Batal secondary di kiri, konfirmasi primary atau danger di kanan', () => {
    const iCancel = dialog.indexOf('variant="secondary"');
    const iConfirm = dialog.indexOf("variant={danger ? 'danger' : 'primary'}");
    expect(iCancel).toBeGreaterThan(0);
    expect(iConfirm).toBeGreaterThan(iCancel);
    expect(dialog).toMatch(/if \(visible && danger\) haptic\.warning\(\)/);
  });

  it('tidak mengubah Alert dan tidak memakai teks i18n tetap', () => {
    expect(dialog).not.toMatch(/Alert|useI18n|t\('/);
  });
});

describe('useConfirmDialog source', () => {
  it('mengembalikan { confirm, dialog } dan memakai pengendali murni', () => {
    expect(hook).toMatch(/return \{ confirm, dialog \}/);
    expect(hook).toMatch(/createConfirmController/);
  });

  it('pengendali dilepas saat unmount dan dipulihkan saat dipasang lagi', () => {
    expect(hook).toMatch(/controller\.attach\(\);\s*return \(\) => controller\.dispose\(\);/);
  });

  it('teks terakhir dipertahankan selama animasi fade saat ditutup', () => {
    expect(hook).toMatch(/\{ spec: prev\.spec, visible: false \}/);
  });
});
