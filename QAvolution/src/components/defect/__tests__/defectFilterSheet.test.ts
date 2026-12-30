// Phase 10 Part 3 (task 31.1): tes sumber ringan untuk DefectFilterSheet (Requirement 32, 26.4 sampai 26.7).
// **Validates: Requirements 32.1, 32.2, 32.3, 32.4, 32.5**
// Phase 12 Enhancement (task 54.4): filter Project dan key Jira Task menggantikan asersi Phase 10 Requirement 45.1.
// **Validates: Requirements 52.1, 52.2, 52.3, 52.7, 52.10**
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';
import locale from '../../../i18n/locales/defectFilterPanel';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const keysIn = (text: string) => [...text.matchAll(/t\('(defect\.filter\.[^']+)'/g)].map((m) => m[1]);

describe('DefectFilterSheet', () => {
  const src = read('components/defect/DefectFilterSheet.tsx');
  const frame = read('components/FilterSheetFrame.tsx');
  const logic = read('utils/defectFilterPanel.ts');

  it('panel lama sudah diganti sheet', () => {
    expect(fs.existsSync(path.join(SRC, 'components', 'defect', 'DefectFilterPanel.tsx'))).toBe(false);
  });

  it('uses SelectField, CalendarPicker, and validateFilters (via the pure helpers)', () => {
    expect(src).toContain('<SelectField');
    expect(src).toContain('<CalendarPicker');
    expect(logic).toMatch(/validateFilters\(/);
  });

  it('isi sheet: Project, key Jira Task, From/To, Priority, Status, Demand, lalu Assignee (Phase 12 Requirement 52.1, 52.2, 52.10)', () => {
    for (const gone of ['taskId', 'groupFilterOptions', 'resolveGroupFilter', 'ALL_GROUPS', "'defect.filter.task'", 'groups']) {
      expect([gone, src.includes(gone)]).toEqual([gone, false]);
    }
    expect(Object.keys(locale.id)).not.toContain('defect.filter.task');
    expect(Object.keys(locale.en)).not.toContain('defect.filter.task');
    expect(src.match(/<SelectField/g)).toHaveLength(4); // Project, Priority, Status, Demand
    expect(src).toContain('projectOptions: readonly ProjectTaskOption[];');
    expect(src).toContain("{ value: ANY_OPTION, label: t('defect.filter.project.all') }");
    expect(src).toContain('label: `${o.projectTitle} · ${o.taskKey}`');
    expect(src).toContain('onChange={(v) => update({ projectId: fromSelectValue(v) })}');
    expect(src).toContain("placeholder={t('defect.filter.taskKey.ph')}");
    expect(DICT.id['defect.filter.taskKey.ph']).toContain('BRIMO25-12345');
    expect(DICT.en['defect.filter.taskKey.ph']).toContain('BRIMO25-12345');
    const order = [
      "t('defect.filter.project')",
      "t('defect.filter.taskKey')",
      "t('defect.filter.taskKey.hint')",
      "t('defect.filter.created')",
      "t('defect.filter.priority')",
      "t('defect.filter.status')",
      "t('defect.filter.demand')",
      "t('defect.filter.assignee')",
      "t('defect.filter.apply')",
    ].map((k) => src.indexOf(k));
    for (const p of order) expect(p).toBeGreaterThan(0);
    expect(order).toEqual([...order].sort((x, y) => x - y));
  });

  it('input Assignee: kosong berarti semua, galat dan Apply nonaktif bila tidak valid (Requirement 45.3, 45.4)', () => {
    expect(src).toContain('<Input');
    expect(src).toContain("value={draft.assignee ?? ''}");
    expect(src).toContain('onChangeText={(text) => update({ assignee: assigneeFromInput(text) })}');
    expect(src).toContain('invalid={!isAssigneeValid(draft.assignee)}');
    expect(src).toContain('keyboardType="number-pad"');
    expect(src).toContain('disabled={!applyEnabled}');
    // Hanya key Jira Task yang diperiksa saat Apply; galat lain tetap menonaktifkan Apply.
    expect(src).toContain('const applyEnabled = canApply(draft) || onlyTaskKeyInvalid;');
    expect(src).toContain("const onlyTaskKeyInvalid = validationKey === 'defect.filter.taskKey.invalid';");
    expect(src).toContain('{errorKey !== null ? <ErrorText text={t(errorKey)} /> : null}');
    expect(src.indexOf("t('defect.filter.assignee')")).toBeLessThan(src.indexOf('{errorKey !== null ? <ErrorText'));
    expect(DICT.id['defect.filter.error.assignee']).toBe('PN harus berupa angka 5 sampai 12 digit');
    expect(DICT.en['defect.filter.error.assignee']).toBe('PN must be digits only, 5 to 12 digits');
    expect(DICT.id['defect.filter.assignee']).toBe('Assignee (PN)');
    expect(DICT.en['defect.filter.assignee']).toBe('Assignee (PN)');
  });

  // Phase 12 Enhancement Filter (task 60.1, 60.2): kerangka sheet pindah ke components/FilterSheetFrame.tsx.
  // **Validates: Requirements 61.9, 61.10, 61.11**
  it('memakai FilterSheetFrame dengan judul, label tutup, dan onClose sheet Defect', () => {
    expect(src).toContain('<FilterSheetFrame');
    expect(src).toContain("title={t('defect.filter.sheetTitle')}");
    expect(src).toContain("closeA11y={t('defect.filter.close')}");
    expect(src).toContain('onClose={rest.onClose}');
    expect(src).toContain('<SheetContent {...rest} />');
    for (const gone of ['<Modal', 'BackGuard', '<ScrollView', 'SHEET_MAX_RATIO', 'useBackClosable', 'SafeAreaProvider']) {
      expect([gone, src.includes(gone)]).toEqual([gone, false]);
    }
    // CalendarPicker tetap di SheetContent dengan batas tanggal yang sama.
    expect(src.indexOf('<CalendarPicker')).toBeGreaterThan(src.indexOf('function SheetContent('));
    expect(src.indexOf('<CalendarPicker')).toBeLessThan(src.indexOf('export default function DefectFilterSheet('));
    expect(src).toContain('minDate={minDate}');
    expect(src).toContain('maxDate={maxDate}');
  });

  // Asersi kerangka (Modal, SafeAreaProvider, tinggi 85%, backdrop, tombol tutup, BackGuard) ada di
  // components/__tests__/filterSheetFrame.test.ts (task 60.2).

  it('calls onApply only from Apply and Reset, and closes afterwards', () => {
    const code = src
      .split('\n')
      .filter((l) => !l.trim().startsWith('//'))
      .join('\n');
    expect(code.match(/onApply\(/g)?.length).toBe(2);
    // Apply lewat validateFilters: key tidak valid memberi galat di field dan sheet tetap terbuka (Requirement 52.3).
    expect(src).toMatch(
      /applyAndClose = \(\) => \{\s*const v = validateFilters\(draft\);\s*if \(!v\.ok\) \{\s*if \(v\.reason === 'taskKey'\) setTaskKeyError\(true\);\s*return;[^\n]*\s*\}\s*onApply\(normalizeDraft\(draft\)\);\s*onClose\(\);\s*\}/,
    );
    expect(src).toContain("{taskKeyError ? <ErrorText text={t('defect.filter.taskKey.invalid')} /> : null}");
    expect(src).toContain('invalid={taskKeyError}');
    expect(src.indexOf("t('defect.filter.taskKey.invalid')")).toBeLessThan(src.indexOf("t('defect.filter.created')"));
    // Reset mengosongkan Project dan key bersama filter lain (Requirement 52.7).
    expect(src).toMatch(/resetAndClose = \(\) => \{\s*onApply\(defaultFilters\(\)\);\s*onClose\(\);\s*\}/);
    expect(src).toContain('onPress={applyAndClose}');
    expect(src).toContain('onPress={resetAndClose}');
  });

  it('draft dibuang saat ditutup: isi hanya dipasang saat terlihat dan draft mulai dari applied', () => {
    // Phase 13 Part 2: isi dipasang selama mounted (terlihat atau animasi tutup), lalu dilepas.
    expect(frame).toContain('{mounted ? (');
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

// Phase 12 Enhancement 2 (task 67.8): saran key Jira Task di bawah Field_Key_Task.
// **Validates: Requirements 67.13, 67.14, 67.15, 67.16, 67.17, 67.18, 67.19, 67.20, 67.21, 67.22**
describe('DefectFilterSheet saran key Jira Task (Requirement 67)', () => {
  const src = read('components/defect/DefectFilterSheet.tsx');

  it('menerima prop pickIssues opsional (Requirement 67.21)', () => {
    expect(src).toContain('pickIssues?: (input: JiraPickInput) => Promise<ClientResult<JiraPickedIssue[]>>;');
    expect(src).toMatch(/function SheetContent\(\{[\s\S]*?\bpickIssues,\s*\}: BodyProps\)/);
  });

  it('bukan Pola_Saran menyembunyikan daftar; Saran_Lokal langsung pada render yang sama (Requirement 67.13, 67.18)', () => {
    expect(src).toMatch(/if \(!shouldSuggest\(text\)\) \{\s*setSuggestFor\(null\);\s*return;\s*\}/);
    expect(src).toContain('setSuggestFor(query);');
    expect(src).toContain('localSuggestions(projectOptions, suggestFor)');
    expect(src).toMatch(/suggestFor === null\s*\?\s*\[\]\s*:\s*mergeSuggestions\(/);
    expect(src).toContain('remote.input === suggestFor ? remote.items : []');
    expect(src).toMatch(
      /onChangeText=\{\(text\) => \{\s*setTaskKeyError\(false\);\s*update\(\{ taskKey: taskKeyFromInput\(text\) \}\);\s*scheduleSuggest\(text\);\s*\}\}/,
    );
  });

  it('picker dipanggil sesudah Jeda_Saran hanya bila Saran_Lokal kurang (Requirement 67.14)', () => {
    expect(src).toContain(
      'if (pickIssues === undefined || !needsRemote(query, localSuggestions(projectOptions, query))) return;',
    );
    expect(src).toMatch(/suggestTimer\.current = setTimeout\([\s\S]*?pickIssues\(\{ query \}\)[\s\S]*?\}, SUGGEST_DELAY_MS\);/);
  });

  it('teks berubah atau sheet ditutup membatalkan jeda dan respons usang diabaikan (Requirement 67.15, 67.16, 67.22)', () => {
    expect(src).toMatch(/const scheduleSuggest = \(text: string\) => \{\s*cancelSuggest\(\);\s*const mine = suggestToken\.current;/);
    expect(src).toContain('clearTimeout(suggestTimer.current)');
    expect(src).toContain('suggestToken.current += 1;');
    expect(src).toContain('if (mine !== suggestToken.current) return;');
    expect(src).toContain('useEffect(() => cancelSuggest, [])');
  });

  it('picker gagal atau melempar: hanya Saran_Lokal, tanpa pesan galat (Requirement 67.17)', () => {
    expect(src).toContain('setRemote({ input: query, items: r.ok ? r.value : [] });');
    expect(src).toContain('if (mine === suggestToken.current) setRemote({ input: query, items: [] });');
    // Tidak ada ErrorText baru untuk saran: hanya galat key dan galat validasi lain.
    expect(src.match(/<ErrorText/g)).toHaveLength(2);
  });

  it('daftar di bawah Input key, sebelum galat key dan petunjuk (Requirement 67.13)', () => {
    const order = [
      "placeholder={t('defect.filter.taskKey.ph')}",
      '<TaskKeySuggestions items={suggestions} onPick={pickSuggestion} />',
      "{taskKeyError ? <ErrorText text={t('defect.filter.taskKey.invalid')} /> : null}",
      "t('defect.filter.taskKey.hint')",
    ].map((k) => src.indexOf(k));
    for (const p of order) expect(p).toBeGreaterThan(0);
    expect(order).toEqual([...order].sort((x, y) => x - y));
    expect(src.match(/<TaskKeySuggestions/g)).toHaveLength(1);
  });

  it('memilih saran mengisi field, menghapus galat, dan menyembunyikan daftar (Requirement 67.19, 67.20)', () => {
    expect(src).toMatch(
      /const pickSuggestion = \(key: string\) => \{\s*cancelSuggest\(\);\s*setTaskKeyError\(false\);\s*update\(\{ taskKey: key \}\);\s*setSuggestFor\(null\);\s*\};/,
    );
    // Validasi key tetap hanya di applyAndClose (asersi Apply di atas).
    expect(src.match(/setTaskKeyError\(true\)/g)).toHaveLength(1);
  });
});

describe('DefectFilterSheet Demand dan Priority (Requirement 34)', () => {
  const src = read('components/defect/DefectFilterSheet.tsx');
  const ticket = read('i18n/locales/defectTicket.ts');

  it('dropdown Demand setelah Status memakai Semua + DEMAND_FILTER_OPTIONS dan draft demand', () => {
    expect(src).toContain('nameOptions(DEMAND_FILTER_OPTIONS, draft.demand, t(\'defect.filter.all\'))');
    expect(src).toContain('update({ demand: fromSelectValue(v) })');
    expect(src.indexOf("t('defect.filter.status')")).toBeLessThan(src.indexOf("t('defect.filter.demand')"));
    expect(src).toContain('onApply(normalizeDraft(draft))');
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
      ...keysIn(read('screens/DefectTrackerScreen.tsx')),
      'defect.filter.error.dateOrder',
      'defect.filter.error.dateFormat',
      'defect.filter.error.assignee',
      'defect.filter.summary.assignee',
      'defect.filter.summary.project',
      'defect.filter.summary.task',
      'defect.filter.project',
      'defect.filter.project.all',
      'defect.filter.taskKey',
      'defect.filter.taskKey.ph',
      'defect.filter.taskKey.invalid',
      'defect.filter.taskKey.hint',
      'defect.filter.sheetTitle',
      'defect.filter.close',
      'defect.filter.apply',
    ]);
    for (const k of used) {
      expect(DICT.id[k]).toBeTruthy();
      expect(DICT.en[k]).toBeTruthy();
    }
    // Tombol Add Filter diganti FilterButton (`filter.button`), kunci lama dihapus (Requirement 62.7).
    expect(DICT.id['defect.filter.add']).toBeUndefined();
    expect(DICT.en['defect.filter.add']).toBeUndefined();
    expect(DICT.id['defect.filter.sheetTitle']).toBe('Filter');
    expect(DICT.id['defect.filter.close']).toBe('Tutup');
    expect(DICT.en['defect.filter.close']).toBe('Close');
  });

  it('id and en have identical keys, all with the defect.filter. prefix', () => {
    expect(Object.keys(locale.id).sort()).toEqual(Object.keys(locale.en).sort());
    for (const k of Object.keys(locale.id)) expect(k.startsWith('defect.filter.')).toBe(true);
  });
});
