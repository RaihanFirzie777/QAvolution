// Phase 10 Part 3 (task 26.3): keputusan murni filter HistoryScreen.
// **Validates: Requirements 26.2, 26.3, 26.8, 13.6**
import fc from 'fast-check';
import { DICT } from '../../i18n/locales';
import {
  EMPTY_DEFAULT_KEY,
  EMPTY_FILTERED_KEY,
  effectiveApplied,
  emptyTextKey,
  fallbackPriorityNames,
} from '../defectFilterScope';
import { defaultFilters, type DefectFilters } from '../defectFilters';

const filtersArb: fc.Arbitrary<DefectFilters> = fc.record({
  taskId: fc.oneof(fc.constant('all'), fc.string({ minLength: 1, maxLength: 6 })),
  dateFrom: fc.oneof(fc.constant(null), fc.constant('2025-01-02')),
  dateTo: fc.oneof(fc.constant(null), fc.constant('2025-03-04')),
  priority: fc.oneof(fc.constant(null), fc.string({ minLength: 1, maxLength: 5 })),
  status: fc.oneof(fc.constant(null), fc.string({ minLength: 1, maxLength: 5 })),
  demand: fc.oneof(fc.constant(null), fc.constantFrom('None', 'Agile')),
});

describe('effectiveApplied', () => {
  const options = [{ id: 'g1', label: 'A · SIT-1' }];

  it('mengembalikan taskId tak dikenal ke all dan menjaga field lain', () => {
    const f: DefectFilters = { ...defaultFilters(), taskId: 'hilang', priority: 'High' };
    expect(effectiveApplied(f, options)).toEqual({ ...f, taskId: 'all' });
  });

  it('objek sama bila taskId masih ada atau all', () => {
    const a = { ...defaultFilters(), taskId: 'g1' };
    expect(effectiveApplied(a, options)).toBe(a);
    const b = defaultFilters();
    expect(effectiveApplied(b, [])).toBe(b);
  });

  it('properti: hasil selalu all atau id opsi, field lain tidak berubah, idempoten', () => {
    fc.assert(
      fc.property(filtersArb, (f) => {
        const r = effectiveApplied(f, options);
        expect(r.taskId === 'all' || options.some((o) => o.id === r.taskId)).toBe(true);
        expect({ ...r, taskId: '' }).toEqual({ ...f, taskId: '' });
        expect(effectiveApplied(r, options)).toEqual(r);
      }),
    );
  });
});

describe('emptyTextKey', () => {
  it('bawaan memakai teks lama, filter aktif memakai pesan cocok', () => {
    expect(emptyTextKey(defaultFilters())).toBe(EMPTY_DEFAULT_KEY);
    expect(emptyTextKey({ ...defaultFilters(), status: 'Open' })).toBe(EMPTY_FILTERED_KEY);
  });

  it('properti: kunci filter hanya bila ada satu field non-bawaan', () => {
    fc.assert(
      fc.property(filtersArb, (f) => {
        const isDefault =
          f.taskId === 'all' && f.dateFrom === null && f.dateTo === null && f.priority === null && f.status === null && f.demand === null;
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
