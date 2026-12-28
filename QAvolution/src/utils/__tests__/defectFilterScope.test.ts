// Phase 10 Part 3 (task 26.3): keputusan murni filter DefectTrackerScreen.
// Phase 12 Enhancement (task 54.4): asersi Phase 10 Requirement 45.2 (tanpa filter Jira Task) diganti; filter
// Project dan key Jira Task ikut menentukan pesan tabel kosong.
// **Validates: Requirements 26.3, 26.8, 45.6, 52.8, 52.10**
import fc from 'fast-check';
import { DICT } from '../../i18n/locales';
import {
  EMPTY_DEFAULT_KEY,
  EMPTY_FILTERED_KEY,
  emptyTextKey,
  fallbackPriorityNames,
} from '../defectFilterScope';
import { defaultFilters, type DefectFilters } from '../defectFilters';

const filtersArb: fc.Arbitrary<DefectFilters> = fc.record({
  dateFrom: fc.oneof(fc.constant(null), fc.constant('2025-01-02')),
  dateTo: fc.oneof(fc.constant(null), fc.constant('2025-03-04')),
  priority: fc.oneof(fc.constant(null), fc.string({ minLength: 1, maxLength: 5 })),
  status: fc.oneof(fc.constant(null), fc.string({ minLength: 1, maxLength: 5 })),
  demand: fc.oneof(fc.constant(null), fc.constantFrom('None', 'Agile')),
  assignee: fc.oneof(fc.constant(null), fc.constant('90187245')),
  projectId: fc.oneof(fc.constant(null), fc.constant('p1')),
  taskKey: fc.oneof(fc.constant(null), fc.constantFrom('BRIMO25-12345', 'abc')),
});

describe('emptyTextKey', () => {
  it('bawaan memakai teks lama, filter aktif memakai pesan cocok', () => {
    expect(emptyTextKey(defaultFilters())).toBe(EMPTY_DEFAULT_KEY);
    expect(emptyTextKey({ ...defaultFilters(), status: 'Open' })).toBe(EMPTY_FILTERED_KEY);
    expect(emptyTextKey({ ...defaultFilters(), assignee: '90187245' })).toBe(EMPTY_FILTERED_KEY);
  });

  it('filter Project atau key Jira Task saja sudah dihitung filter aktif (Phase 12 Requirement 52.8)', () => {
    expect(emptyTextKey({ ...defaultFilters(), projectId: 'p1' })).toBe(EMPTY_FILTERED_KEY);
    expect(emptyTextKey({ ...defaultFilters(), taskKey: 'BRIMO25-12345' })).toBe(EMPTY_FILTERED_KEY);
    expect(emptyTextKey({ ...defaultFilters(), projectId: 'p1', taskKey: 'BRIMO25-12345' })).toBe(EMPTY_FILTERED_KEY);
    expect(defaultFilters().projectId).toBeNull();
    expect(defaultFilters().taskKey).toBeNull();
  });

  it('properti: kunci filter hanya bila ada satu field non-bawaan', () => {
    fc.assert(
      fc.property(filtersArb, (f) => {
        const isDefault =
          f.dateFrom === null &&
          f.dateTo === null &&
          f.priority === null &&
          f.status === null &&
          f.demand === null &&
          f.assignee === null &&
          f.projectId === null &&
          f.taskKey === null;
        expect(emptyTextKey(f)).toBe(isDefault ? EMPTY_DEFAULT_KEY : EMPTY_FILTERED_KEY);
      }),
    );
  });

  it('kunci ada di id dan en', () => {
    for (const lang of ['id', 'en'] as const) {
      expect(typeof DICT[lang][EMPTY_FILTERED_KEY]).toBe('string');
      expect(typeof DICT[lang][EMPTY_DEFAULT_KEY]).toBe('string');
    }
  });
});

describe('fallbackPriorityNames', () => {
  it('memakai daftar bawaan Highest, Critical, Medium, Low', () => {
    expect(fallbackPriorityNames()).toEqual(['Highest', 'Critical', 'Medium', 'Low']);
  });
});
