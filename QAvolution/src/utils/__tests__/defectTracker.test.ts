import fc from 'fast-check';
import {
  actionsEnabled,
  canQueryJira,
  CHART_ISSUE_LIMIT,
  chartSearchInput,
  createRequestToken,
  defectGroupPageStatus,
  defectPageStatus,
  type DefectGroupPageStatus,
  type DefectPageStatus,
  showChartLimitNote,
} from '../defectTracker';
import { buildGroupScopeJql, hasTicketedGroup } from '../defectGroupScope';

// Phase 10 Part 3, task 6.1. **Validates: Requirements 1.4, 2.2, 7.1, 13.3**

describe('defectPageStatus', () => {
  it('memetakan PAT dan JQL ke status halaman', () => {
    expect(defectPageStatus(null, 'parent in (A-1)')).toBe('checking');
    expect(defectPageStatus(false, 'parent in (A-1)')).toBe('noPat');
    expect(defectPageStatus(false, null)).toBe('noPat');
    expect(defectPageStatus(true, null)).toBe('noSit');
    expect(defectPageStatus(true, 'parent in (A-1)')).toBe('ready');
  });

  it('tanpa SIT tersimpan Jira tidak dipanggil, aksi tetap aktif bila PAT ada', () => {
    const status = defectPageStatus(true, buildGroupScopeJql([], 'all'));
    expect(status).toBe('noSit');
    expect(canQueryJira(status)).toBe(false);
    expect(actionsEnabled(status)).toBe(true);
  });

  it('properti: Jira hanya dipanggil bila PAT ada dan JQL terisi; tanpa PAT aksi nonaktif', () => {
    fc.assert(
      fc.property(fc.constantFrom<boolean | null>(null, false, true), fc.option(fc.string(), { nil: null }), (pat, jql) => {
        const status: DefectPageStatus = defectPageStatus(pat, jql);
        expect(canQueryJira(status)).toBe(pat === true && jql !== null);
        expect(actionsEnabled(status)).toBe(pat === true);
      }),
    );
  });
});

// Revisi, task 8.3. **Validates: Requirements 1.4, 1.5, 2.2, 13.3**
describe('defectGroupPageStatus', () => {
  it('memetakan PAT dan kelompok bertiket ke status halaman', () => {
    expect(defectGroupPageStatus(null, true)).toBe('checking');
    expect(defectGroupPageStatus(false, true)).toBe('noPat');
    expect(defectGroupPageStatus(false, false)).toBe('noPat');
    expect(defectGroupPageStatus(true, false)).toBe('empty');
    expect(defectGroupPageStatus(true, true)).toBe('ready');
  });

  it('tanpa kelompok bertiket Jira tidak dipanggil, aksi tetap aktif bila PAT ada', () => {
    const status = defectGroupPageStatus(true, hasTicketedGroup([]));
    expect(status).toBe('empty');
    expect(canQueryJira(status)).toBe(false);
    expect(actionsEnabled(status)).toBe(true);
  });

  it('properti: Jira hanya dipanggil bila PAT ada dan ada kelompok bertiket; tanpa PAT aksi nonaktif', () => {
    fc.assert(
      fc.property(fc.constantFrom<boolean | null>(null, false, true), fc.boolean(), (pat, ticketed) => {
        const status: DefectGroupPageStatus = defectGroupPageStatus(pat, ticketed);
        expect(canQueryJira(status)).toBe(pat === true && ticketed);
        expect(actionsEnabled(status)).toBe(pat === true);
      }),
      { numRuns: 100 },
    );
  });
});

describe('chartSearchInput', () => {
  it('satu halaman 100 tiket dari awal', () => {
    expect(CHART_ISSUE_LIMIT).toBe(100);
    expect(chartSearchInput('parent in (A-1)')).toEqual({ jql: 'parent in (A-1)', startAt: 0, maxResults: 100 });
  });
});

// **Validates: Requirements 7.5**
describe('showChartLimitNote', () => {
  it('catatan 100 tiket hanya bila total lebih dari 100', () => {
    expect(showChartLimitNote(0)).toBe(false);
    expect(showChartLimitNote(99)).toBe(false);
    expect(showChartLimitNote(100)).toBe(false);
    expect(showChartLimitNote(101)).toBe(true);
  });

  it('properti: tampil tepat saat total melebihi batas', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100000 }), (total) => {
        expect(showChartLimitNote(total)).toBe(total > CHART_ISSUE_LIMIT);
      }),
    );
  });
});

describe('createRequestToken', () => {
  it('hanya token terbaru yang berlaku', () => {
    const tokens = createRequestToken();
    const a = tokens.next();
    expect(tokens.isCurrent(a)).toBe(true);
    const b = tokens.next();
    expect(tokens.isCurrent(a)).toBe(false);
    expect(tokens.isCurrent(b)).toBe(true);
    tokens.next(); // dibatalkan (unmount)
    expect(tokens.isCurrent(b)).toBe(false);
  });
});
