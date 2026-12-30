import * as fs from 'fs';
import * as path from 'path';

// Phase 13 task 73.1 dan Phase 13 Part 2 task 81.1: Tes_Sumber Sheet_Aksi_Proyek dan Baris_Aksi_Sheet
// (Requirement 75.1, 75.7, 75.8, 84.1, 84.2, 88.4).

const SRC = path.resolve(__dirname, '..', '..', '..');
const sheet = fs.readFileSync(path.join(SRC, 'components/project/ProjectActionsSheet.tsx'), 'utf8');
const row = fs.readFileSync(path.join(SRC, 'components/project/SheetActionRow.tsx'), 'utf8');

describe('ProjectActionsSheet', () => {
  it('memakai FilterSheetFrame dengan judul dan label tutup pd.actions, tanpa tombol tutup', () => {
    expect(sheet).toMatch(/import FilterSheetFrame from '\.\.\/FilterSheetFrame'/);
    expect(sheet).toContain(
      "<FilterSheetFrame visible={visible} title={t('pd.actions.title')} closeA11y={t('pd.actions.close')} onClose={onClose} hideClose>",
    );
  });

  it('empat baris berurutan: Mark as done, Preview SC Page, Share Project & Code, Hapus project (merah)', () => {
    const rows = [
      '<SheetActionRow icon="checkmark" label={t(\'ws.complete.button\')}',
      '<SheetActionRow icon="document-text-outline" label={t(\'scp.open\')}',
      '<SheetActionRow icon="arrow-redo-outline" label={t(\'pd.actions.share.title\')}',
      '<SheetActionRow icon="trash-outline" tone="danger" label={t(\'hist.project.delete\')}',
    ].map((r) => sheet.indexOf(r));
    rows.forEach((i) => expect(i).toBeGreaterThan(-1));
    expect([...rows].sort((a, b) => a - b)).toEqual(rows);
    for (const k of ['done', 'preview', 'share', 'delete']) {
      expect(sheet).toContain(`disabled={!states.${k}.enabled} reason={reason(states.${k})}`);
    }
  });

  it('alasan hanya dari reasonKey; sheet ditutup dulu, baru aksi dijalankan', () => {
    expect(sheet).toContain('const reason = (state: ActionState) => (state.reasonKey ? t(state.reasonKey) : null);');
    expect(sheet).toMatch(/const pick = \(fn: \(\) => void\) => \(\) => \{\s*onClose\(\);\s*fn\(\);\s*\};/);
    expect(sheet).toContain('onPress={pick(onDelete)}');
  });

  it('tanpa hex dan tanpa Alert', () => {
    for (const src of [sheet, row]) {
      expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src).not.toMatch(/\bAlert\b/);
    }
  });
});

describe('SheetActionRow', () => {
  it('satu baris ikon dan judul; tone primary, danger, default dari tema', () => {
    expect(row).toContain("const color = tone === 'primary' ? c.brand : tone === 'danger' ? c.danger : c.ink;");
    expect(row).toContain('primary: { backgroundColor: c.brandTint, borderColor: c.brandTintLine }');
    expect(row).toContain('minHeight: 52');
    expect(row).toContain('accessibilityRole="button"');
  });

  it('nonaktif: opacity 0.5, accessibilityState disabled, alasan hanya saat nonaktif', () => {
    expect(row).toContain('disabled: { opacity: 0.5 }');
    expect(row).toContain('accessibilityState={{ disabled: inactive, busy: loading }}');
    expect(row).toContain("const showReason = disabled && typeof reason === 'string' && reason.trim() !== '';");
    expect(row).toContain('{showReason ? <Txt variant="sub">{reason}</Txt> : null}');
  });
});
