import fc from 'fast-check';
import {
  buildFilterJql,
  combineExtraJql,
  defaultFilters,
  escapeJqlString,
  filterSummary,
  isDefaultFilters,
  validateFilters,
  type DefectFilters,
} from '../defectFilters';
import { DEMAND_FILTER_OPTIONS } from '../defectChoices';
import { buildGroupScopeJql } from '../defectGroupScope';

const labels = { all: 'Semua', from: 'Dari', to: 'Sampai' };

const dateArb = fc
  .tuple(fc.integer({ min: 2000, max: 2099 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 }))
  .map(([y, m, d]) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);

describe('defectFilters examples', () => {
  it('default filters are default and give empty JQL', () => {
    expect(isDefaultFilters(defaultFilters())).toBe(true);
    expect(buildFilterJql(defaultFilters())).toBe('');
    expect(filterSummary(defaultFilters(), labels)).toBe('Semua');
  });

  it('builds clauses in fixed order and ignores taskId', () => {
    const f: DefectFilters = {
      taskId: 'g1',
      dateFrom: '2025-12-01',
      dateTo: '2025-12-15',
      priority: 'High',
      status: 'Open',
      demand: null,
    };
    expect(buildFilterJql(f)).toBe(
      'created >= "2025-12-01" AND created <= "2025-12-15 23:59" AND priority = "High" AND status = "Open"',
    );
  });

  it('skips invalid dates and escapes quotes/backslashes', () => {
    const f = { ...defaultFilters(), dateFrom: '2025-02-30', priority: 'A"B\\C\n' };
    expect(buildFilterJql(f)).toBe('priority = "A\\"B\\\\C"');
  });

  it('validates format and order', () => {
    expect(validateFilters({ ...defaultFilters(), dateFrom: '2025-13-01' })).toEqual({ ok: false, reason: 'dateFormat' });
    expect(validateFilters({ ...defaultFilters(), dateFrom: '2025-12-02', dateTo: '2025-12-01' })).toEqual({
      ok: false,
      reason: 'dateOrder',
    });
    expect(validateFilters({ ...defaultFilters(), dateFrom: '2025-12-01', dateTo: '2025-12-01' })).toEqual({ ok: true });
  });

  it('combines list JQL and filter JQL keeping ORDER BY last', () => {
    expect(combineExtraJql('', '')).toBe('');
    expect(combineExtraJql('status != Cancelled', '')).toBe('status != Cancelled');
    expect(combineExtraJql('', 'priority = "High"')).toBe('priority = "High"');
    expect(combineExtraJql('a = 1 OR b = 2 ORDER BY created DESC', 'priority = "High"')).toBe(
      '(a = 1 OR b = 2) AND priority = "High" ORDER BY created DESC',
    );
  });

  it('integrates with buildGroupScopeJql', () => {
    const groups = [
      {
        id: 'g1',
        title: 'T',
        sitTaskKey: 'SQA-1',
        createdAt: '2025-01-01',
        defects: [{ jiraKey: 'SQA-2' }],
      },
    ] as unknown as Parameters<typeof buildGroupScopeJql>[0];
    const extra = combineExtraJql('ORDER BY created DESC', 'priority = "High"');
    expect(buildGroupScopeJql(groups, 'all', extra)).toBe(
      'parent in (SQA-1) AND (priority = "High") ORDER BY created DESC',
    );
    const extra2 = combineExtraJql('status != Cancelled ORDER BY created DESC', 'priority = "High"');
    expect(buildGroupScopeJql(groups, 'all', extra2)).toBe(
      'parent in (SQA-1) AND ((status != Cancelled) AND priority = "High") ORDER BY created DESC',
    );
  });

  it('summarises filters', () => {
    const f: DefectFilters = { taskId: 'all', dateFrom: '2025-12-01', dateTo: '2025-12-15', priority: 'High', status: 'Open', demand: null };
    expect(filterSummary(f, labels)).toBe('Semua · 01/12/2025 – 15/12/2025 · High · Open');
    expect(filterSummary({ ...f, demand: 'Agile' }, labels)).toBe('Semua · 01/12/2025 – 15/12/2025 · High · Open · Agile');
    expect(filterSummary({ ...defaultFilters(), taskId: 'g1', dateTo: '2025-12-15' }, { ...labels, taskLabel: 'Sprint 1' })).toBe(
      'Sprint 1 · Sampai 15/12/2025',
    );
  });
});

describe('defectFilters properties', () => {
  it('escapeJqlString never leaves an unpaired double quote', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary' }), (s) => {
        const out = escapeJqlString(s);
        // Setiap karakter hanya boleh berupa pasangan escape (\\ atau \") atau karakter biasa.
        const stripped = out.replace(/\\[\\"]/g, '');
        expect(stripped).not.toMatch(/["\\]/);
      }),
      { numRuns: 200 },
    );
  });

  it('default filters always produce empty JQL', () => {
    fc.assert(
      fc.property(fc.string(), (taskId) => {
        const f = { ...defaultFilters(), taskId };
        expect(buildFilterJql(f)).toBe('');
      }),
      { numRuns: 100 },
    );
  });

  it('keeps clause order fixed', () => {
    fc.assert(
      fc.property(
        fc.record({
          taskId: fc.string(),
          dateFrom: fc.option(dateArb, { nil: null }),
          dateTo: fc.option(dateArb, { nil: null }),
          priority: fc.option(fc.constantFrom('High', 'Low', 'Medium'), { nil: null }),
          status: fc.option(fc.constantFrom('Open', 'Done'), { nil: null }),
          demand: fc.option(fc.constantFrom(...DEMAND_FILTER_OPTIONS), { nil: null }),
        }),
        (f) => {
          const jql = buildFilterJql(f, { demandFieldId: 'customfield_12345' });
          const idx = ['created >=', 'created <=', 'priority =', 'status =', 'cf[12345]'].map((k) => jql.indexOf(k));
          const present = idx.filter((i) => i >= 0);
          expect(present).toEqual([...present].sort((a, b) => a - b));
          expect(present).toHaveLength(
            [f.dateFrom, f.dateTo, f.priority, f.status, f.demand].filter((v) => v !== null).length,
          );
        },
      ),
      { numRuns: 150 },
    );
  });

  it('validateFilters reports dateOrder exactly when from > to', () => {
    fc.assert(
      fc.property(dateArb, dateArb, (from, to) => {
        const r = validateFilters({ ...defaultFilters(), dateFrom: from, dateTo: to });
        if (from > to) expect(r).toEqual({ ok: false, reason: 'dateOrder' });
        else expect(r).toEqual({ ok: true });
      }),
      { numRuns: 150 },
    );
  });

  it('combineExtraJql is idempotent with empty strings', () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        expect(combineExtraJql(s, '')).toBe(s.trim());
        expect(combineExtraJql('', s)).toBe(s.trim());
        expect(combineExtraJql(combineExtraJql(s, ''), '')).toBe(combineExtraJql(s, ''));
      }),
      { numRuns: 100 },
    );
  });
});

describe('defectFilters Demand (Requirement 34)', () => {
  const FIELD = 'customfield_12345';

  it('default demand is null and counts as default', () => {
    expect(defaultFilters().demand).toBeNull();
    expect(isDefaultFilters({ ...defaultFilters(), demand: 'Agile' })).toBe(false);
  });

  it('builds Demand clauses: None is EMPTY, others equal, last in order', () => {
    const base = { ...defaultFilters(), priority: 'High', status: 'Open' };
    expect(buildFilterJql({ ...base, demand: 'None' }, { demandFieldId: FIELD })).toBe(
      'priority = "High" AND status = "Open" AND cf[12345] is EMPTY',
    );
    expect(buildFilterJql({ ...base, demand: 'Main Waterfall + Agile' }, { demandFieldId: FIELD })).toBe(
      'priority = "High" AND status = "Open" AND cf[12345] = "Main Waterfall + Agile"',
    );
  });

  it('skips Demand without field id or without selection', () => {
    expect(buildFilterJql({ ...defaultFilters(), demand: 'Agile' })).toBe('');
    expect(buildFilterJql({ ...defaultFilters(), demand: 'Agile' }, { demandFieldId: null })).toBe('');
    expect(buildFilterJql({ ...defaultFilters(), demand: 'Agile' }, { demandFieldId: '  ' })).toBe('');
    expect(buildFilterJql(defaultFilters(), { demandFieldId: FIELD })).toBe('');
  });

  it('validates demand against the option list', () => {
    expect(validateFilters({ ...defaultFilters(), demand: 'Agile' })).toEqual({ ok: true });
    expect(validateFilters({ ...defaultFilters(), demand: 'Kanban' })).toEqual({ ok: false, reason: 'demand' });
  });

  // **Validates: Requirements 34**
  it('Demand None gives is EMPTY, other options give = "...", no field id gives no clause', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...DEMAND_FILTER_OPTIONS),
        fc.integer({ min: 1, max: 999999 }),
        fc.option(dateArb, { nil: null }),
        (demand, n, dateFrom) => {
          const f = { ...defaultFilters(), dateFrom, demand };
          const jql = buildFilterJql(f, { demandFieldId: `customfield_${n}` });
          if (demand === 'None') expect(jql.endsWith(`cf[${n}] is EMPTY`)).toBe(true);
          else expect(jql.endsWith(`cf[${n}] = "${demand}"`)).toBe(true);
          expect(buildFilterJql(f)).toBe(buildFilterJql({ ...f, demand: null }));
          expect(buildFilterJql(f, { demandFieldId: null })).toBe(buildFilterJql({ ...f, demand: null }));
        },
      ),
      { numRuns: 100 },
    );
  });
});
