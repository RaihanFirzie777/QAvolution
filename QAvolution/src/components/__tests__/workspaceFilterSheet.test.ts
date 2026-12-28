// Phase 12 Enhancement Filter (task 62.5): tes sumber sheet filter Workspace (WorkspaceFilterSheet).
// Komponen tidak dirender di Jest, jadi isi berkas diperiksa sebagai teks.
// **Validates: Requirements 63.5, 63.7, 63.8, 63.9, 63.10, 63.11, 63.17**
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../i18n/locales';
import workspace from '../../i18n/locales/workspace';

const src = fs.readFileSync(path.resolve(__dirname, '..', 'WorkspaceFilterSheet.tsx'), 'utf8').replace(/\r\n/g, '\n');
// Fragmen JSX yang dikembalikan SheetBody. renderDate punya `return (` sendiri, jadi cari `return (` yang diikuti `<>`.
const bodyStart = src.indexOf('return (\n    <>');
const bodyEnd = src.indexOf('export default function WorkspaceFilterSheet');
const body = src.slice(bodyStart, bodyEnd);
// Komponen ekspor yang memasang kerangka.
const root = src.slice(bodyEnd);

describe('WorkspaceFilterSheet source', () => {
  it('menemukan fragmen SheetBody dan komponen ekspor', () => {
    expect(bodyStart).toBeGreaterThan(-1);
    expect(bodyEnd).toBeGreaterThan(bodyStart);
    expect(body).toContain('</>');
  });

  it('memakai FilterSheetFrame dengan judul dan label tutup Workspace (Requirement 63.5)', () => {
    expect(root).toContain('<FilterSheetFrame');
    expect(root).toContain("title={t('ws.filter.sheetTitle')}");
    expect(root).toContain("closeA11y={t('ws.filter.close')}");
    expect(root).toContain('onClose={rest.onClose}');
    expect(root).toContain('<SheetBody {...rest} />');
  });

  it('draft dimulai dari filter yang diterapkan', () => {
    expect(src).toContain('useState<WorkspaceFilterDraft>(applied)');
  });

  it('chip status dari WORKSPACE_STATUS_OPTIONS dengan tone tabel di radiogroup (Requirement 63.7)', () => {
    expect(body).toContain('WORKSPACE_STATUS_OPTIONS.map');
    expect(body).toContain('WORKSPACE_STATUS_TONE[key]');
    expect(body).toContain('accessibilityRole="radiogroup"');
    expect(body).toContain("accessibilityLabel={t('ws.filter.status')}");
    expect(body).toContain("t('ws.filter.all')");
    expect(body).toContain('t(`ws.status.${key}`)');
  });

  it('field Dari/Sampai dan CalendarPicker hanya mengubah draft (Requirement 63.8)', () => {
    expect(body).toContain("renderDate('dateFrom', t('ws.filter.from'))");
    expect(body).toContain("renderDate('dateTo', t('ws.filter.to'))");
    expect(body).toContain('<CalendarPicker');
    expect(body).toContain('update({ [picking]: toIsoDate(d) })');
    expect(src).toContain("t('ws.filter.clearDate', { label })");
    expect(src).toContain('const update = (patch: Partial<WorkspaceFilterDraft>) => setDraft(');
    // CalendarPicker tanpa batas tanggal.
    const picker = body.slice(body.indexOf('<CalendarPicker'), body.indexOf('/>', body.indexOf('<CalendarPicker')));
    expect(picker).not.toContain('minDate');
    expect(picker).not.toContain('maxDate');
  });

  it('rentang terbalik menampilkan galat dan menonaktifkan Terapkan (Requirement 63.9)', () => {
    expect(src).toContain('const valid = canApplyDraft(draft);');
    expect(body).toContain("{!valid ? <ErrorText text={t('ws.filter.dateInvalid')} /> : null}");
    expect(body).toMatch(/<Button label=\{t\('ws\.filter\.apply'\)\} onPress=\{applyAndClose\} disabled=\{!valid\}/);
  });

  it('Terapkan memanggil onApply(draft) lalu onClose (Requirement 63.10)', () => {
    expect(src).toMatch(
      /const applyAndClose = \(\) => \{\s*if \(!canApplyDraft\(draft\)\) return;[^\n]*\n\s*onApply\(draft\);\s*onClose\(\);\s*\};/,
    );
  });

  it('Reset memanggil onApply(EMPTY_WORKSPACE_FILTER_DRAFT) lalu onClose (Requirement 63.11)', () => {
    expect(src).toMatch(/const resetAndClose = \(\) => \{\s*onApply\(EMPTY_WORKSPACE_FILTER_DRAFT\);\s*onClose\(\);\s*\};/);
    expect(body).toMatch(/<Button label=\{t\('ws\.filter\.reset'\)\} variant="secondary" onPress=\{resetAndClose\}/);
    expect(src.match(/onApply\(/g)?.length).toBe(2);
  });

  it('urutan isi: status, tanggal dibuat, Terapkan, lalu CalendarPicker di akhir', () => {
    const status = body.indexOf("t('ws.filter.status')");
    const created = body.indexOf("t('ws.filter.created')");
    const apply = body.indexOf("t('ws.filter.apply')");
    const picker = body.indexOf('<CalendarPicker');
    expect(status).toBeGreaterThan(-1);
    expect(created).toBeGreaterThan(status);
    expect(apply).toBeGreaterThan(created);
    expect(picker).toBeGreaterThan(apply);
  });

  it('tanpa Alert.alert', () => {
    expect(src).not.toContain('Alert.alert');
  });
});

describe('ws.filter sheet i18n (Requirement 63.17)', () => {
  const expected = {
    'ws.filter.sheetTitle': { id: 'Filter project', en: 'Filter projects' },
    'ws.filter.apply': { id: 'Terapkan', en: 'Apply' },
    'ws.filter.reset': { id: 'Reset', en: 'Reset' },
    'ws.filter.close': { id: 'Tutup', en: 'Close' },
  } as const;
  const keys = Object.keys(expected) as (keyof typeof expected)[];

  it('kunci ada di id dan en', () => {
    for (const k of keys) {
      expect(k in workspace.id).toBe(true);
      expect(k in workspace.en).toBe(true);
    }
    expect(Object.keys(workspace.id).sort()).toEqual(Object.keys(workspace.en).sort());
  });

  it('nilai sesuai desain dan terdaftar di DICT', () => {
    for (const k of keys) {
      expect(workspace.id[k]).toBe(expected[k].id);
      expect(workspace.en[k]).toBe(expected[k].en);
      expect(DICT.id[k]).toBe(expected[k].id);
      expect(DICT.en[k]).toBe(expected[k].en);
    }
  });
});
