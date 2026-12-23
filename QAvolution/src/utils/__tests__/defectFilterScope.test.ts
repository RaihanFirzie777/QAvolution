// Phase 10 Part 3 (task 26.3): keputusan murni filter DefectTrackerScreen.
// **Validates: Requirements 26.3, 26.8, 45.2, 45.6**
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
});

describe('emptyTextKey', () => {
  it('bawaan memakai teks lama, filter aktif memakai pesan cocok', () => {
    expect(emptyTextKey(defaultFilters())).toBe(EMPTY_DEFAULT_KEY);
    expect(emptyTextKey({ ...defaultFilters(), status: 'Open' })).toBe(EMPTY_FILTERED_KEY);
    expect(emptyTextKey({ ...defaultFilters(), assignee: '90187245' })).toBe(EMPTY_FILTERED_KEY);
  });

  it('properti: kunci filter hanya bila ada satu field non-bawaan', () => {
    fc.assert(
      fc.property(filtersArb, (f) => {
        const isDefault =
          f.dateFrom === null && f.dateTo === null && f.priority === null && f.status === null && f.demand === null && f.assignee === null;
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
