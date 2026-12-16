// Phase 10 Part 3 (task 31.1): tes sumber ringan untuk DefectFilterSheet (Requirement 32, 26.4 sampai 26.7).
// **Validates: Requirements 32.1, 32.2, 32.3, 32.4, 32.5**
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';
import locale from '../../../i18n/locales/defectFilterPanel';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const keysIn = (text: string) => [...text.matchAll(/t\('(defect\.filter\.[^']+)'/g)].map((m) => m[1]);

describe('DefectFilterSheet', () => {
  const src = read('components/defect/DefectFilterSheet.tsx');
  const logic = read('utils/defectFilterPanel.ts');

  it('panel lama sudah diganti sheet', () => {
    expect(fs.existsSync(path.join(SRC, 'components', 'defect', 'DefectFilterPanel.tsx'))).toBe(false);
  });

  it('uses SelectField, CalendarPicker, and validateFilters (via the pure helpers)', () => {
    expect(src).toContain('<SelectField');
    expect(src).toContain('<CalendarPicker');
    expect(src).toMatch(/groupFilterOptions\(groups\)/);
    expect(src).toMatch(/resolveGroupFilter\(draft\.taskId, taskOptions\)/);
    expect(logic).toMatch(/validateFilters\(/);
  });

  it('is a transparent edge-to-edge bottom sheet with scrollable content capped at 85% height', () => {
    expect(src).toMatch(/<Modal[\s\S]*?transparent[\s\S]*?statusBarTranslucent[\s\S]*?navigationBarTranslucent/);
    expect(src).toContain('<SafeAreaProvider>');
    expect(src).toContain('justifyContent: \'flex-end\'');
    expect(src).toContain('borderTopLeftRadius');
    expect(src).toContain('<ScrollView');
    expect(src).toContain('SHEET_MAX_RATIO = 0.85');
    expect(src).toContain('maxHeight: windowHeight * SHEET_MAX_RATIO');
  });

  it('closes via close button, backdrop tap, and system back (BackGuard + useBackClosable)', () => {
    expect(src).toContain('useBackClosable(true, onBack)');
    expect(src).toContain('<BackGuard onBack={onClose} />');
    expect(src).toContain('onRequestClose={rest.onClose}');
    expect(src.match(/onPress=\{onClose\}/g)?.length).toBe(2); // backdrop dan tombol X
  });

  it('calls onApply only from Apply and Reset, and closes afterwards', () => {
    const code = src
      .split('\n')
      .filter((l) => !l.trim().startsWith('//'))
      .join('\n');
    expect(code.match(/onApply\(/g)?.length).toBe(2);
    expect(src).toMatch(/applyAndClose = \(\) => \{\s*onApply\(draft\);\s*onClose\(\);\s*\}/);
    expect(src).toMatch(/resetAndClose = \(\) => \{\s*onApply\(defaultFilters\(\)\);\s*onClose\(\);\s*\}/);
    expect(src).toContain('onPress={applyAndClose}');
    expect(src).toContain('onPress={resetAndClose}');
  });

  it('draft dibuang saat ditutup: isi hanya dipasang saat terlihat dan draft mulai dari applied', () => {
    expect(src).toContain('{visible ? (');
    expect(src).toContain('useState<DefectFilters>(applied)');
  });

  it('no always-on "Belum diterapkan" indicator', () => {
    expect(src).not.toContain('defect.filter.dirty');
    expect(Object.keys(locale.id)).not.toContain('defect.filter.dirty');
  });

  it('never uses the word SIT in user-visible locale text', () => {
    for (const v of [...Object.values(locale.id), ...Object.values(locale.en)]) expect(v).not.toMatch(/\bSIT\b/i);
  });
});

describe('DefectFilterSheet Demand dan Priority (Requirement 34)', () => {
  const src = read('components/defect/DefectFilterSheet.tsx');
  const ticket = read('i18n/locales/defectTicket.ts');

  it('dropdown Demand setelah Status memakai Semua + DEMAND_FILTER_OPTIONS dan draft demand', () => {
    expect(src).toContain('nameOptions(DEMAND_FILTER_OPTIONS, draft.demand, t(\'defect.filter.all\'))');
    expect(src).toContain('update({ demand: fromSelectValue(v) })');
    expect(src.indexOf("t('defect.filter.status')")).toBeLessThan(src.indexOf("t('defect.filter.demand')"));
    expect(src).toContain('onApply(draft)');
  });

  it('demandDisabled menonaktifkan dropdown dengan catatan field tidak ditemukan', () => {
    expect(src).toContain('demandDisabled?: boolean');
    expect(src).toContain('disabled={demandDisabled}');
    expect(src).toContain("note={demandDisabled ? t('defect.ticket.field.notFound') : undefined}");
    expect(DICT.id['defect.ticket.field.notFound']).toBeTruthy();
    expect(ticket).toContain('defect.ticket.field.notFound');
  });

  it('Priority memakai priorityChoices (sumber yang sama dengan form) dengan Semua di depan', () => {
    expect(src).toContain('nameOptions(priorityChoices(priorityOptions)');
  });

  it('label Demand di filter sama dengan label form di tiap bahasa', () => {
    expect(DICT.id['defect.filter.demand']).toBe(DICT.id['defect.ticket.demand.label']);
    expect(DICT.en['defect.filter.demand']).toBe(DICT.en['defect.ticket.demand.label']);
  });
});

describe('defect.filter i18n keys', () => {
  it('every key used by the sheet and the screen exists in id and en', () => {
    const used = new Set([
      ...keysIn(read('components/defect/DefectFilterSheet.tsx')),
      ...keysIn(read('screens/HistoryScreen.tsx')),
      'defect.filter.error.dateOrder',
      'defect.filter.error.dateFormat',
      'defect.filter.add',
      'defect.filter.sheetTitle',
      'defect.filter.close',
      'defect.filter.apply',
    ]);
    for (const k of used) {
      expect(DICT.id[k]).toBeTruthy();
      expect(DICT.en[k]).toBeTruthy();
    }
    expect(DICT.id['defect.filter.add']).toBe('Tambah Filter');
    expect(DICT.en['defect.filter.add']).toBe('Add Filter');
    expect(DICT.id['defect.filter.sheetTitle']).toBe('Filter');
    expect(DICT.id['defect.filter.close']).toBe('Tutup');
    expect(DICT.en['defect.filter.close']).toBe('Close');
  });

  it('id and en have identical keys, all with the defect.filter. prefix', () => {
    expect(Object.keys(locale.id).sort()).toEqual(Object.keys(locale.en).sort());
    for (const k of Object.keys(locale.id)) expect(k.startsWith('defect.filter.')).toBe(true);
  });
});
