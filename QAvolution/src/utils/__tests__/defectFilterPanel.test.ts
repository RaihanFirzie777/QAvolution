import fc from 'fast-check';
import { defaultFilters, isDefaultFilters, validateFilters, type DefectFilters } from '../defectFilters';
import {
  activeFilterCount,
  assigneeFromInput,
  filterButtonLabel,
  ANY_OPTION,
  canApply,
  fromSelectValue,
  isDraftDirty,
  nameOptions,
  toSelectValue,
  validationMessageKey,
} from '../defectFilterPanel';

const dateArb = fc
  .tuple(fc.integer({ min: 2000, max: 2099 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 }))
  .map(([y, m, d]) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);

const maybeDate = fc.option(fc.oneof(dateArb, fc.constant('2024-13-45'), fc.constant('abc')), { nil: null });
const maybeName = fc.option(fc.constantFrom('High', 'Low', 'Done', 'Open'), { nil: null });

const maybePn = fc.option(fc.oneof(fc.stringMatching(/^\d{5,12}$/), fc.constantFrom('1234', '12a45', '')), { nil: null });

const filtersArb: fc.Arbitrary<DefectFilters> = fc.record({
  dateFrom: maybeDate,
  dateTo: maybeDate,
  priority: maybeName,
  status: maybeName,
  demand: fc.option(fc.constantFrom('None', 'Agile', 'Waterfall'), { nil: null }),
  assignee: maybePn,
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

describe('activeFilterCount and filterButtonLabel', () => {
  it('examples', () => {
    expect(activeFilterCount(defaultFilters())).toBe(0);
    expect(activeFilterCount({ ...defaultFilters(), assignee: '90187245', status: 'Done' })).toBe(2);
    expect(
      activeFilterCount({ dateFrom: '2024-01-01', dateTo: '2024-02-01', priority: 'High', status: 'Done', demand: 'Agile', assignee: '90187245' }),
    ).toBe(6);
    expect(activeFilterCount({ ...defaultFilters(), demand: 'None' })).toBe(1);
    expect(activeFilterCount({ ...defaultFilters(), assignee: '90187245' })).toBe(1);
    expect(filterButtonLabel(0, 'Add Filter')).toBe('Add Filter');
    expect(filterButtonLabel(3, 'Add Filter')).toBe('Add Filter · 3');
  });

  it('each non-default field adds exactly one and the count never exceeds 6', () => {
    fc.assert(
      fc.property(filtersArb, (f) => {
        const base = defaultFilters();
        const n = activeFilterCount(f);
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThanOrEqual(6);
        expect(activeFilterCount(base)).toBe(0);
        const expected = [f.dateFrom !== null, f.dateTo !== null, f.priority !== null, f.status !== null, f.demand !== null, f.assignee !== null].filter(Boolean).length;
        expect(n).toBe(expected);
        expect(activeFilterCount({ ...base, assignee: f.assignee })).toBe(f.assignee !== null ? 1 : 0);
        expect(activeFilterCount({ ...base, dateFrom: f.dateFrom })).toBe(f.dateFrom !== null ? 1 : 0);
        expect(activeFilterCount({ ...base, dateTo: f.dateTo })).toBe(f.dateTo !== null ? 1 : 0);
        expect(activeFilterCount({ ...base, priority: f.priority })).toBe(f.priority !== null ? 1 : 0);
        expect(activeFilterCount({ ...base, status: f.status })).toBe(f.status !== null ? 1 : 0);
        expect(activeFilterCount({ ...base, demand: f.demand })).toBe(f.demand !== null ? 1 : 0);
        expect(activeFilterCount(f) === 0).toBe(isDefaultFilters(f));
      }),
      { numRuns: 100 },
    );
  });

  it('label is the base label at 0 and "base · N" above 0', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 6 }), fc.constantFrom('Add Filter', 'Tambah Filter'), (n, base) => {
        expect(filterButtonLabel(n, base)).toBe(n === 0 ? base : `${base} · ${n}`);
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
