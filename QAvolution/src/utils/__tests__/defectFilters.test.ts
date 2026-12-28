import fc from 'fast-check';
import {
  buildFilterJql,
  combineExtraJql,
  defaultFilters,
  escapeJqlString,
  filterSummary,
  isAssigneeValid,
  isDefaultFilters,
  validateFilters,
  type DefectFilters,
} from '../defectFilters';
import { DEMAND_FILTER_OPTIONS } from '../defectChoices';
import { buildDefectScopeJql } from '../defectScope';

const labels = { all: 'Semua', from: 'Dari', to: 'Sampai', assignee: 'Assignee', project: 'Project', task: 'Task' };

const pnArb = fc.stringMatching(/^\d{5,12}$/);

const dateArb = fc
  .tuple(fc.integer({ min: 2000, max: 2099 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 }))
  .map(([y, m, d]) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);

describe('defectFilters examples', () => {
  it('default filters are default and give empty JQL', () => {
    expect(isDefaultFilters(defaultFilters())).toBe(true);
    expect(buildFilterJql(defaultFilters())).toBe('');
    expect(filterSummary(defaultFilters(), labels)).toBe('Semua');
  });

  it('builds clauses in fixed order', () => {
    const f: DefectFilters = {
      dateFrom: '2025-12-01',
      dateTo: '2025-12-15',
      priority: 'High',
      status: 'Open',
      demand: null,
      assignee: null,
      projectId: null,
      taskKey: null,
    };
    expect(buildFilterJql(f)).toBe(
      'created >= "2025-12-01" AND created <= "2025-12-15 23:59" AND priority = "High" AND status = "Open"',
    );
  });

  it('Project and Jira Task key never appear in the filter JQL (scope is handled by defectScope)', () => {
    expect(buildFilterJql({ ...defaultFilters(), projectId: 'p1', taskKey: 'BRIMO25-12345' })).toBe('');
    const f = { ...defaultFilters(), priority: 'High', projectId: 'p1', taskKey: 'BRIMO25-12345' };
    expect(buildFilterJql(f)).toBe('priority = "High"');
  });

  it('validates the Jira Task key with parseJiraIssueKey (reason taskKey)', () => {
    expect(validateFilters({ ...defaultFilters(), taskKey: 'abc' })).toEqual({ ok: false, reason: 'taskKey' });
    expect(validateFilters({ ...defaultFilters(), taskKey: 'SQA-' })).toEqual({ ok: false, reason: 'taskKey' });
    for (const ok of ['BRIMO25-12345', 'brimo25-12345', ' SQA-7 ', 'https://jira.example.com/browse/SQA-7']) {
      expect([ok, validateFilters({ ...defaultFilters(), taskKey: ok })]).toEqual([ok, { ok: true }]);
    }
    expect(validateFilters({ ...defaultFilters(), taskKey: null })).toEqual({ ok: true });
    expect(validateFilters({ ...defaultFilters(), taskKey: '  ' })).toEqual({ ok: true });
  });

  it('isDefaultFilters checks Project and Jira Task key', () => {
    expect(isDefaultFilters({ ...defaultFilters(), projectId: 'p1' })).toBe(false);
    expect(isDefaultFilters({ ...defaultFilters(), taskKey: 'SQA-1' })).toBe(false);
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

  it('integrates with buildDefectScopeJql', () => {
    const extra = combineExtraJql('ORDER BY created DESC', 'priority = "High"');
    expect(buildDefectScopeJql(['SQA-1'], extra)).toBe('parent = SQA-1 AND (priority = "High") ORDER BY created DESC');
    const extra2 = combineExtraJql('status != Cancelled ORDER BY created DESC', 'priority = "High"');
    expect(buildDefectScopeJql(['SQA-1', 'QRIS-7'], extra2)).toBe(
      'parent in (SQA-1, QRIS-7) AND ((status != Cancelled) AND priority = "High") ORDER BY created DESC',
    );
  });

  it('summarises filters', () => {
    const f: DefectFilters = {
      dateFrom: '2025-12-01',
      dateTo: '2025-12-15',
      priority: 'High',
      status: 'Open',
      demand: null,
      assignee: null,
      projectId: null,
      taskKey: null,
    };
    expect(filterSummary(f, labels)).toBe('01/12/2025 – 15/12/2025 · High · Open');
    expect(filterSummary({ ...f, demand: 'Agile' }, labels)).toBe('01/12/2025 – 15/12/2025 · High · Open · Agile');
    expect(filterSummary({ ...f, assignee: '90187245' }, labels)).toBe(
      '01/12/2025 – 15/12/2025 · High · Open · Assignee 90187245',
    );
    expect(filterSummary({ ...defaultFilters(), dateTo: '2025-12-15' }, labels)).toBe('Sampai 15/12/2025');
    expect(filterSummary({ ...defaultFilters(), assignee: ' 90187245 ' }, labels)).toBe('Assignee 90187245');
  });

  it('summarises Project (by title) and Jira Task key first', () => {
    const f = { ...defaultFilters(), projectId: 'p1', taskKey: 'brimo25-12345', priority: 'High' };
    expect(filterSummary(f, labels, { projectTitle: 'Mobile Banking' })).toBe(
      'Project Mobile Banking · Task BRIMO25-12345 · High',
    );
    expect(filterSummary({ ...defaultFilters(), taskKey: 'SQA-7' }, labels)).toBe('Task SQA-7');
    expect(filterSummary({ ...defaultFilters(), projectId: 'p1' }, labels, { projectTitle: ' Mobile ' })).toBe(
      'Project Mobile',
    );
    // Judul tidak diberikan: bagian Project dilewati.
    expect(filterSummary({ ...defaultFilters(), projectId: 'p1', status: 'Open' }, labels)).toBe('Open');
    // Judul diabaikan bila Project tidak dipilih.
    expect(filterSummary({ ...defaultFilters(), status: 'Open' }, labels, { projectTitle: 'X' })).toBe('Open');
    // Label kosong: nilai saja tanpa spasi di depan.
    expect(filterSummary({ ...defaultFilters(), taskKey: 'SQA-7' }, { ...labels, task: '' })).toBe('SQA-7');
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
    expect(buildFilterJql(defaultFilters())).toBe('');
    expect(buildFilterJql(defaultFilters(), { demandFieldId: 'customfield_1' })).toBe('');
  });

  it('keeps clause order fixed', () => {
    fc.assert(
      fc.property(
        fc.record({
          dateFrom: fc.option(dateArb, { nil: null }),
          dateTo: fc.option(dateArb, { nil: null }),
          priority: fc.option(fc.constantFrom('High', 'Low', 'Medium'), { nil: null }),
          status: fc.option(fc.constantFrom('Open', 'Done'), { nil: null }),
          demand: fc.option(fc.constantFrom(...DEMAND_FILTER_OPTIONS), { nil: null }),
          assignee: fc.option(pnArb, { nil: null }),
        }),
        (f) => {
          const jql = buildFilterJql(f, { demandFieldId: 'customfield_12345' });
          const idx = ['created >=', 'created <=', 'priority =', 'status =', 'cf[12345]', 'assignee ='].map((k) =>
            jql.indexOf(k),
          );
          const present = idx.filter((i) => i >= 0);
          expect(present).toEqual([...present].sort((a, b) => a - b));
          expect(present).toHaveLength(
            [f.dateFrom, f.dateTo, f.priority, f.status, f.demand, f.assignee].filter((v) => v !== null).length,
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

describe('defectFilters Assignee (Requirement 45.3, 45.4)', () => {
  it('has no taskId and defaults Assignee to null (semua assignee)', () => {
    expect(defaultFilters()).toEqual({
      dateFrom: null,
      dateTo: null,
      priority: null,
      status: null,
      demand: null,
      assignee: null,
      projectId: null,
      taskKey: null,
    });
    expect(isDefaultFilters({ ...defaultFilters(), assignee: '90187245' })).toBe(false);
  });

  it('accepts only digit PNs of 5 to 12 digits (edges and rejects)', () => {
    for (const ok of ['12345', '123456789012', ' 90187245 ']) expect(isAssigneeValid(ok)).toBe(true);
    expect(isAssigneeValid(null)).toBe(true);
    for (const bad of ['', '1234', '1234567890123', '12a45', '12 345', '-12345', 'Budi']) {
      expect([bad, isAssigneeValid(bad)]).toEqual([bad, false]);
    }
  });

  it('adds assignee = "<PN>" after the Demand clause', () => {
    const f = { ...defaultFilters(), priority: 'High', demand: 'None', assignee: '90187245' };
    expect(buildFilterJql(f, { demandFieldId: 'customfield_12345' })).toBe(
      'priority = "High" AND cf[12345] is EMPTY AND assignee = "90187245"',
    );
    // Assignee tidak bergantung pada field Demand.
    expect(buildFilterJql({ ...defaultFilters(), assignee: ' 90187245 ' })).toBe('assignee = "90187245"');
  });

  it('skips an invalid Assignee in JQL and reports reason assignee', () => {
    const f = { ...defaultFilters(), assignee: '12a45' };
    expect(buildFilterJql(f)).toBe('');
    expect(validateFilters(f)).toEqual({ ok: false, reason: 'assignee' });
    expect(validateFilters({ ...defaultFilters(), assignee: '' })).toEqual({ ok: false, reason: 'assignee' });
    expect(validateFilters({ ...defaultFilters(), assignee: '12345' })).toEqual({ ok: true });
  });

  // **Validates: Requirements 45.3, 45.4**
  it('property: Assignee is valid exactly when the trimmed text is 5 to 12 digits', () => {
    const textArb = fc.oneof(
      fc.string({ maxLength: 16 }),
      fc.stringMatching(/^\s?\d{0,14}\s?$/),
      pnArb,
    );
    fc.assert(
      fc.property(textArb, (s) => {
        const expected = /^\d{5,12}$/.test(s.trim());
        expect(isAssigneeValid(s)).toBe(expected);
        expect(validateFilters({ ...defaultFilters(), assignee: s }).ok).toBe(expected);
      }),
      { numRuns: 300 },
    );
  });

  // **Validates: Requirements 45.3**
  it('property: valid PN gives exactly one trailing assignee clause, invalid or null gives none', () => {
    fc.assert(
      fc.property(
        pnArb,
        fc.string({ maxLength: 16 }),
        fc.option(dateArb, { nil: null }),
        fc.option(fc.constantFrom('High', 'Low'), { nil: null }),
        (pn, text, dateFrom, priority) => {
          const base = { ...defaultFilters(), dateFrom, priority };
          const without = buildFilterJql(base);
          const withPn = buildFilterJql({ ...base, assignee: pn });
          expect(withPn).toBe(without === '' ? `assignee = "${pn}"` : `${without} AND assignee = "${pn}"`);
          expect(withPn.match(/assignee =/g)).toHaveLength(1);
          expect(buildFilterJql({ ...base, assignee: null })).toBe(without);
          if (!/^\d{5,12}$/.test(text.trim())) expect(buildFilterJql({ ...base, assignee: text })).toBe(without);
        },
      ),
      { numRuns: 150 },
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
