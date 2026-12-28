import fc from 'fast-check';
import { defaultFilters, isDefaultFilters, validateFilters, type DefectFilters } from '../defectFilters';
import { parseJiraIssueKey } from '../jiraIssueLink';
import {
  activeFilterCount,
  assigneeFromInput,
  ANY_OPTION,
  canApply,
  fromSelectValue,
  isDraftDirty,
  nameOptions,
  normalizeDraft,
  taskKeyFromInput,
  toSelectValue,
  validationMessageKey,
} from '../defectFilterPanel';

const dateArb = fc
  .tuple(fc.integer({ min: 2000, max: 2099 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 }))
  .map(([y, m, d]) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);

const maybeDate = fc.option(fc.oneof(dateArb, fc.constant('2024-13-45'), fc.constant('abc')), { nil: null });
const maybeName = fc.option(fc.constantFrom('High', 'Low', 'Done', 'Open'), { nil: null });

const maybePn = fc.option(fc.oneof(fc.stringMatching(/^\d{5,12}$/), fc.constantFrom('1234', '12a45', '')), { nil: null });

// Key valid, huruf kecil, link /browse/, dan teks tidak valid.
const maybeTaskKey = fc.option(
  fc.oneof(
    fc.tuple(fc.stringMatching(/^[A-Z][A-Z0-9]{1,7}$/), fc.integer({ min: 1, max: 99999 })).map(([p, n]) => `${p}-${n}`),
    fc.constantFrom('brimo25-12345', 'https://jira.example.com/browse/SQA-7', 'abc', 'SQA-', '12-3'),
  ),
  { nil: null },
);

const filtersArb: fc.Arbitrary<DefectFilters> = fc.record({
  dateFrom: maybeDate,
  dateTo: maybeDate,
  priority: maybeName,
  status: maybeName,
  demand: fc.option(fc.constantFrom('None', 'Agile', 'Waterfall'), { nil: null }),
  assignee: maybePn,
  projectId: fc.option(fc.constantFrom('p1', 'p2'), { nil: null }),
  taskKey: maybeTaskKey,
});

describe('defectFilterPanel examples', () => {
  it('maps validation reasons to i18n keys', () => {
    const base = defaultFilters();
    expect(validationMessageKey(base)).toBeNull();
    expect(validationMessageKey({ ...base, dateFrom: '2024-02-10', dateTo: '2024-02-01' })).toBe(
      'defect.filter.error.dateOrder',
    );
    expect(validationMessageKey({ ...base, dateFrom: '2024-13-01' })).toBe('defect.filter.error.dateFormat');
    expect(validationMessageKey({ ...base, assignee: '1234' })).toBe('defect.filter.error.assignee');
    expect(validationMessageKey({ ...base, assignee: '12345' })).toBeNull();
    expect(validationMessageKey({ ...base, taskKey: 'abc' })).toBe('defect.filter.taskKey.invalid');
    expect(validationMessageKey({ ...base, taskKey: 'BRIMO25-12345' })).toBeNull();
    expect(canApply({ ...base, taskKey: 'abc' })).toBe(false);
  });

  it('key Jira Task: input kosong menjadi null, nilai diterapkan sebagai key hasil parse (Requirement 52.2, 52.4)', () => {
    const base = defaultFilters();
    expect(taskKeyFromInput('')).toBeNull();
    expect(taskKeyFromInput('   ')).toBeNull();
    expect(taskKeyFromInput('brimo25-1')).toBe('brimo25-1');
    expect(normalizeDraft({ ...base, taskKey: 'brimo25-12345' }).taskKey).toBe('BRIMO25-12345');
    expect(normalizeDraft({ ...base, taskKey: 'https://jira.example.com/browse/SQA-7' }).taskKey).toBe('SQA-7');
    expect(normalizeDraft({ ...base, taskKey: '  ' }).taskKey).toBeNull();
    const other = { ...base, projectId: 'p1', priority: 'High', assignee: '12345' };
    expect(normalizeDraft(other)).toEqual(other);
  });
  it('invalid Assignee disables apply, valid or empty keeps it enabled (Requirement 45.4)', () => {
    expect(canApply({ ...defaultFilters(), assignee: 'abc' })).toBe(false);
    expect(canApply({ ...defaultFilters(), assignee: '12345678' })).toBe(true);
    expect(canApply(defaultFilters())).toBe(true);
  });

  it('assigneeFromInput maps blank text to null and keeps other text as typed', () => {
    expect(assigneeFromInput('')).toBeNull();
    expect(assigneeFromInput('   ')).toBeNull();
    expect(assigneeFromInput('9018')).toBe('9018');
  });

  it('default draft equals default applied and is not dirty', () => {
    expect(isDraftDirty(defaultFilters(), defaultFilters())).toBe(false);
    expect(isDraftDirty({ ...defaultFilters(), status: 'Done' }, defaultFilters())).toBe(true);
    expect(isDraftDirty({ ...defaultFilters(), demand: 'Agile' }, defaultFilters())).toBe(true);
    expect(isDraftDirty({ ...defaultFilters(), assignee: '12345' }, defaultFilters())).toBe(true);
    expect(isDraftDirty({ ...defaultFilters(), projectId: 'p1' }, defaultFilters())).toBe(true);
    expect(isDraftDirty({ ...defaultFilters(), taskKey: 'SQA-1' }, defaultFilters())).toBe(true);
  });

  it('disabled blocks apply even for a valid draft', () => {
    expect(canApply(defaultFilters(), false)).toBe(true);
    expect(canApply(defaultFilters(), true)).toBe(false);
  });

  it('nameOptions puts All first, drops blanks and duplicates, keeps a selected unknown value', () => {
    const opts = nameOptions(['High', '', 'High', 'Low'], 'Gone', 'Semua');
    expect(opts.map((o) => o.label)).toEqual(['Semua', 'High', 'Low', 'Gone']);
    expect(opts[0].value).toBe(ANY_OPTION);
    expect(nameOptions([], null, 'Semua')).toEqual([{ value: ANY_OPTION, label: 'Semua' }]);
    expect(fromSelectValue(toSelectValue(null))).toBeNull();
    expect(fromSelectValue(toSelectValue('High'))).toBe('High');
  });
});

describe('activeFilterCount', () => {
  it('examples', () => {
    expect(activeFilterCount(defaultFilters())).toBe(0);
    expect(activeFilterCount({ ...defaultFilters(), assignee: '90187245', status: 'Done' })).toBe(2);
    const all: DefectFilters = {
      dateFrom: '2024-01-01',
      dateTo: '2024-02-01',
      priority: 'High',
      status: 'Done',
      demand: 'Agile',
      assignee: '90187245',
      projectId: 'p1',
      taskKey: 'BRIMO25-12345',
    };
    // Rentang Created (Dari dan Sampai) dihitung satu field (Requirement 60.4, 60.5).
    expect(activeFilterCount(all)).toBe(7);
    expect(activeFilterCount({ ...all, projectId: null, taskKey: null })).toBe(5);
    expect(activeFilterCount({ ...defaultFilters(), dateFrom: '2024-01-01' })).toBe(1);
    expect(activeFilterCount({ ...defaultFilters(), dateTo: '2024-02-01' })).toBe(1);
    expect(activeFilterCount({ ...defaultFilters(), dateFrom: '2024-01-01', dateTo: '2024-02-01' })).toBe(1);
    expect(activeFilterCount({ ...defaultFilters(), demand: 'None' })).toBe(1);
    expect(activeFilterCount({ ...defaultFilters(), assignee: '90187245' })).toBe(1);
    expect(activeFilterCount({ ...defaultFilters(), projectId: 'p1' })).toBe(1);
    expect(activeFilterCount({ ...defaultFilters(), taskKey: 'BRIMO25-12345' })).toBe(1);
    expect(activeFilterCount({ ...defaultFilters(), projectId: 'p1', taskKey: 'BRIMO25-12345' })).toBe(2);
  });
});

// Feature: phase12-enhancement-filter, Property 3: Hitungan filter Defect_Tracker
// **Validates: Requirements 60.4, 60.5, 60.6, 60.7**
// Menggantikan tes "count never exceeds 8" dan bagian hitungan Property 16 Phase 12 Enhancement.
describe('Feature: phase12-enhancement-filter, Property 3: Hitungan filter Defect_Tracker', () => {
  it('counts one per field (date range once), stays within 0..7, ignores which date side is filled, and is 0 exactly for default filters', () => {
    fc.assert(
      fc.property(filtersArb, dateArb, dateArb, (f, d1, d2) => {
        const n = activeFilterCount(f);
        const expected = [
          f.projectId !== null,
          f.taskKey !== null,
          f.dateFrom !== null || f.dateTo !== null,
          f.priority !== null,
          f.status !== null,
          f.demand !== null,
          f.assignee !== null,
        ].filter(Boolean).length;
        expect(n).toBe(expected);
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThanOrEqual(7);
        // Hanya Dari, hanya Sampai, atau keduanya terisi: hitungan sama selama field lain tetap.
        const fromOnly = activeFilterCount({ ...f, dateFrom: d1, dateTo: null });
        expect(activeFilterCount({ ...f, dateFrom: null, dateTo: d2 })).toBe(fromOnly);
        expect(activeFilterCount({ ...f, dateFrom: d1, dateTo: d2 })).toBe(fromOnly);
        expect(activeFilterCount({ ...f, dateFrom: null, dateTo: null })).toBe(fromOnly - 1);
        expect(n === 0).toBe(isDefaultFilters(f));
      }),
      { numRuns: 100 },
    );
  });
});

// Feature: phase12-enhancement, Property 16: Validasi dan hitungan filter
// **Validates: Requirements 52.3, 52.8**
// Bagian hitungan dipindah ke Property 3 Phase 12 Enhancement Filter; validasi taskKey tetap di sini.
describe('Feature: phase12-enhancement, Property 16: Validasi dan hitungan filter', () => {
  // Key Jira Task acak: valid, huruf kecil, link /browse/, ?selectedIssue=, kosong, spasi, dan teks acak.
  const taskKeyArb = fc.option(
    fc.oneof(
      fc.tuple(fc.stringMatching(/^[A-Z][A-Z0-9]{1,7}$/), fc.integer({ min: 1, max: 99999 })).map(([p, n]) => `${p}-${n}`),
      fc.constantFrom(
        '',
        '   ',
        ' sqa-7 ',
        'https://jira.example.com/browse/SQA-7',
        'https://jira.example.com/secure/RapidBoard.jspa?selectedIssue=BRIMO25-12345',
        'abc',
        'SQA-',
        '12-3',
      ),
      fc.string({ maxLength: 12 }),
    ),
    { nil: null },
  );
  const p16FiltersArb: fc.Arbitrary<DefectFilters> = fc.record({
    dateFrom: maybeDate,
    dateTo: maybeDate,
    priority: maybeName,
    status: maybeName,
    demand: fc.option(fc.constantFrom('None', 'Agile', 'Waterfall', 'Bogus'), { nil: null }),
    assignee: maybePn,
    projectId: fc.option(fc.constantFrom('p1', 'p2', 'unknown'), { nil: null }),
    taskKey: taskKeyArb,
  });

  it("validateFilters returns reason 'taskKey' exactly when the key is non-blank, unparseable, and other fields are valid", () => {
    fc.assert(
      fc.property(p16FiltersArb, (f) => {
        const keyInvalid = f.taskKey !== null && f.taskKey.trim() !== '' && parseJiraIssueKey(f.taskKey) === null;
        const othersValid = validateFilters({ ...f, taskKey: null }).ok;
        const v = validateFilters(f);
        const isTaskKeyReason = !v.ok && v.reason === 'taskKey';
        expect(isTaskKeyReason).toBe(keyInvalid && othersValid);
        // Key kosong, spasi, atau valid tidak mengubah hasil validasi field lain.
        if (!keyInvalid) expect(v).toEqual(validateFilters({ ...f, taskKey: null }));
      }),
      { numRuns: 100 },
    );
  });
});

describe('defectFilterPanel properties', () => {
  it('isDraftDirty is false exactly when draft equals applied', () => {
    fc.assert(
      fc.property(filtersArb, filtersArb, (a, b) => {
        expect(isDraftDirty(a, a)).toBe(false);
        expect(isDraftDirty(a, { ...a })).toBe(false);
        expect(isDraftDirty(a, b)).toBe(JSON.stringify(a) !== JSON.stringify(b));
      }),
      { numRuns: 100 },
    );
  });

  it('apply is never allowed when validateFilters fails, and a message key exists then', () => {
    fc.assert(
      fc.property(filtersArb, fc.boolean(), (f, disabled) => {
        const ok = validateFilters(f).ok;
        if (!ok) {
          expect(canApply(f, disabled)).toBe(false);
          expect(validationMessageKey(f)).not.toBeNull();
        } else {
          expect(validationMessageKey(f)).toBeNull();
          expect(canApply(f, disabled)).toBe(!disabled);
        }
      }),
      { numRuns: 100 },
    );
  });
});
