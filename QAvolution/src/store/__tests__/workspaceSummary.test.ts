// Phase 9 task 2.2: tes workspaceSummary (Requirement 2, Property 1 sampai 3).
import fc from 'fast-check';
import {
  workspaceSummary,
  workspaceGroups,
  statusGroup,
  filterWorkspaceRows,
  formatCreatedDate,
  isDateRangeInvalid,
  localDateKey,
  EMPTY_WORKSPACE_FILTER,
  type WorkspaceRow,
  type WorkspaceFilter,
} from '../workspaceSummary';
import { activityStampOf, compareProjectsByActivity } from '../scenario';
import { createSeedData } from '../seed';
import type { AppState } from '../../types/workspace';
import type { Project, ProjectStatus, ScenarioTestCase } from '../../types/scenario';

const NOW = new Date('2025-03-10T08:00:00.000Z');
const PRODUCTS = ['brimo', 'qris', 'brinets'];

function makeProject(id: string, productId: string, createdAt: string): Project {
  return {
    id,
    title: `Project ${id}`,
    productId,
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: null,
    status: 'Draft',
    createdAt,
  };
}

function makeCase(projectId: string, order: number): ScenarioTestCase {
  return {
    id: `${projectId}-tc${order}`,
    projectId,
    functionName: 'Fungsi',
    name: `Case ${order}`,
    testData: '',
    steps: ['Langkah'],
    expectedResult: 'Berhasil',
    order,
  };
}

type Spec = { productId: string; time: number; tc: number };

/** State kosong dari seed, lalu tambah project dan test case sesuai spec. */
function buildState(specs: Spec[]): AppState {
  const base = createSeedData(NOW);
  const projects = specs.map((s, i) => makeProject(`p${i}`, s.productId, new Date(s.time).toISOString()));
  const cases = specs.flatMap((s, i) =>
    Array.from({ length: s.tc }, (_, k) => makeCase(`p${i}`, k + 1)),
  );
  return { ...base, projects, scenarioTestCases: cases };
}

const specArb = fc.record({
  productId: fc.constantFrom(...PRODUCTS),
  time: fc.integer({ min: 1_600_000_000_000, max: 1_800_000_000_000 }),
  tc: fc.integer({ min: 0, max: 5 }),
});
const specsArb = fc.array(specArb, { maxLength: 12 });
const productArb = fc.constantFrom<string | null>(...PRODUCTS, null, 'tidak-ada');

describe('workspaceSummary: contoh', () => {
  it('returns total 0 and no rows for a null product', () => {
    const state = buildState([{ productId: 'brimo', time: 1_700_000_000_000, tc: 2 }]);
    expect(workspaceSummary(state, null)).toEqual({ total: 0, rows: [] });
  });

  it('returns total 0 for a product without projects', () => {
    const state = buildState([{ productId: 'brimo', time: 1_700_000_000_000, tc: 2 }]);
    expect(workspaceSummary(state, 'qris')).toEqual({ total: 0, rows: [] });
  });

  it('lists only projects of the product, newest first, with their TC counts', () => {
    const state = buildState([
      { productId: 'brimo', time: 1_700_000_000_000, tc: 3 }, // p0
      { productId: 'qris', time: 1_700_000_300_000, tc: 4 }, // p1, produk lain
      { productId: 'brimo', time: 1_700_000_200_000, tc: 0 }, // p2
      { productId: 'brimo', time: 1_700_000_100_000, tc: 1 }, // p3
    ]);
    const out = workspaceSummary(state, 'brimo');
    expect(out.total).toBe(3);
    expect(out.rows).toEqual([
      { id: 'p2', title: 'Project p2', tcCount: 0, status: 'draft', createdAt: new Date(1_700_000_200_000).toISOString() },
      { id: 'p3', title: 'Project p3', tcCount: 1, status: 'draft', createdAt: new Date(1_700_000_100_000).toISOString() },
      { id: 'p0', title: 'Project p0', tcCount: 3, status: 'draft', createdAt: new Date(1_700_000_000_000).toISOString() },
    ]);
  });

  it('does not mutate the input state', () => {
    const state = buildState([
      { productId: 'brimo', time: 1_700_000_000_000, tc: 1 },
      { productId: 'brimo', time: 1_700_000_100_000, tc: 1 },
    ]);
    const before = JSON.stringify(state);
    workspaceSummary(state, 'brimo');
    expect(JSON.stringify(state)).toBe(before);
  });
});

describe('workspaceSummary: properti', () => {
  // Feature: phase9-workspace-defect-tracker, Property 1: total sama dengan jumlah baris
  // **Validates: Requirements 2.2, 2.5**
  it('Property 1: total equals rows.length', () => {
    fc.assert(
      fc.property(specsArb, productArb, (specs, productId) => {
        const out = workspaceSummary(buildState(specs), productId);
        expect(out.total).toBe(out.rows.length);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase9-workspace-defect-tracker, Property 2: filter, urutan, tcCount
  // Phase 12 (Requirement 45): urutan menjadi akses terakhir (compareProjectsByActivity).
  // **Validates: Requirements 2.3, 2.4, 2.6**
  it('Property 2: only the product projects, most recently used first, tcCount equals its test cases', () => {
    fc.assert(
      fc.property(specsArb, fc.constantFrom(...PRODUCTS), (specs, productId) => {
        const state = buildState(specs);
        const out = workspaceSummary(state, productId);

        const expectedIds = state.projects
          .filter((p) => p.productId === productId)
          .sort(compareProjectsByActivity)
          .map((p) => p.id);
        expect(out.rows.map((r) => r.id)).toEqual(expectedIds);

        const stampOf = new Map(state.projects.map((p) => [p.id, Date.parse(activityStampOf(p))]));
        for (let i = 1; i < out.rows.length; i++) {
          expect(stampOf.get(out.rows[i - 1].id)!).toBeGreaterThanOrEqual(stampOf.get(out.rows[i].id)!);
        }

        for (const row of out.rows) {
          const project = state.projects.find((p) => p.id === row.id)!;
          expect(project.productId).toBe(productId);
          expect(row.tcCount).toBe(
            state.scenarioTestCases.filter((t) => t.projectId === row.id).length,
          );
        }
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase9-workspace-defect-tracker, Property 3: tanpa produk aktif
  // **Validates: Requirements 2.2, 2.5**
  it('Property 3: a null product gives total 0 and no rows', () => {
    fc.assert(
      fc.property(specsArb, (specs) => {
        expect(workspaceSummary(buildState(specs), null)).toEqual({ total: 0, rows: [] });
      }),
      { numRuns: 100 },
    );
  });
});

// Task 13.1: statusGroup dan workspaceGroups (Requirement 10, D20, Property 20).
const STATUSES: ProjectStatus[] = ['Draft', 'Approved', 'Completed'];
const KEYS = ['done', 'inProgress', 'draft'];

type SSpec = Spec & { status: ProjectStatus };

function buildStatusState(specs: SSpec[]): AppState {
  const state = buildState(specs);
  return { ...state, projects: state.projects.map((p, i) => ({ ...p, status: specs[i].status })) };
}

const sSpecArb = fc.record({
  productId: fc.constantFrom(...PRODUCTS),
  time: fc.integer({ min: 1_600_000_000_000, max: 1_800_000_000_000 }),
  tc: fc.integer({ min: 0, max: 5 }),
  status: fc.constantFrom(...STATUSES),
});
const sSpecsArb = fc.array(sSpecArb, { maxLength: 12 });

describe('workspaceGroups: contoh', () => {
  it('maps statuses to group keys', () => {
    expect(statusGroup('Completed')).toBe('done');
    expect(statusGroup('Approved')).toBe('inProgress');
    expect(statusGroup('Draft')).toBe('draft');
  });

  it('gives three empty groups for a null product or a product without projects', () => {
    const state = buildStatusState([{ productId: 'brimo', time: 1_700_000_000_000, tc: 1, status: 'Draft' }]);
    for (const pid of [null, 'qris']) {
      const groups = workspaceGroups(state, pid);
      expect(groups.map((g) => g.key)).toEqual(KEYS);
      expect(groups.every((g) => g.count === 0 && g.rows.length === 0)).toBe(true);
    }
  });

  it('puts one project per status in its group', () => {
    const state = buildStatusState([
      { productId: 'brimo', time: 1_700_000_000_000, tc: 1, status: 'Draft' }, // p0
      { productId: 'brimo', time: 1_700_000_100_000, tc: 2, status: 'Approved' }, // p1
      { productId: 'brimo', time: 1_700_000_200_000, tc: 3, status: 'Completed' }, // p2
    ]);
    const g = workspaceGroups(state, 'brimo');
    expect(g.map((x) => [x.key, x.count, x.rows.map((r) => r.id)])).toEqual([
      ['done', 1, ['p2']],
      ['inProgress', 1, ['p1']],
      ['draft', 1, ['p0']],
    ]);
  });

  it('orders newest first inside a group and ignores other products', () => {
    const state = buildStatusState([
      { productId: 'brimo', time: 1_700_000_000_000, tc: 0, status: 'Draft' }, // p0
      { productId: 'brimo', time: 1_700_000_300_000, tc: 0, status: 'Draft' }, // p1
      { productId: 'qris', time: 1_700_000_400_000, tc: 0, status: 'Draft' }, // p2
      { productId: 'brimo', time: 1_700_000_200_000, tc: 0, status: 'Draft' }, // p3
    ]);
    const draft = workspaceGroups(state, 'brimo')[2];
    expect(draft.rows.map((r) => r.id)).toEqual(['p1', 'p3', 'p0']);
    expect(draft.count).toBe(3);
  });
});

// Phase 10 task 49.1: filterWorkspaceRows (Requirement 49, A43). Tanggal dibangun dari komponen lokal
// agar tes sama di zona waktu mana pun.
function localIso(y: number, m: number, d: number, h = 12, min = 0): string {
  return new Date(y, m - 1, d, h, min).toISOString();
}

function mkRow(id: string, title: string, status: WorkspaceRow['status'], createdAt: string, tcCount = 1): WorkspaceRow {
  return { id, title, tcCount, status, createdAt };
}

const ROWS: WorkspaceRow[] = [
  mkRow('a', 'Transfer Payment', 'done', localIso(2025, 3, 12, 23, 30)),
  mkRow('b', 'Login OTP', 'inProgress', localIso(2025, 3, 10, 0, 0)),
  mkRow('c', 'payment QRIS', 'draft', localIso(2025, 3, 10, 23, 59)),
  mkRow('d', 'Top Up', 'draft', localIso(2025, 2, 1, 8, 0)),
];
const ids = (rows: WorkspaceRow[]) => rows.map((r) => r.id);
const withFilter = (patch: Partial<WorkspaceFilter>): WorkspaceFilter => ({ ...EMPTY_WORKSPACE_FILTER, ...patch });

describe('filterWorkspaceRows: contoh', () => {
  it('empty filter returns every row in the same order', () => {
    expect(ids(filterWorkspaceRows(ROWS, EMPTY_WORKSPACE_FILTER))).toEqual(['a', 'b', 'c', 'd']);
  });

  it('name search ignores case and edge spaces', () => {
    expect(ids(filterWorkspaceRows(ROWS, withFilter({ query: '  PAYMENT ' })))).toEqual(['a', 'c']);
    expect(ids(filterWorkspaceRows(ROWS, withFilter({ query: '   ' })))).toEqual(['a', 'b', 'c', 'd']);
  });

  it('status filter keeps only the chosen status', () => {
    expect(ids(filterWorkspaceRows(ROWS, withFilter({ status: 'draft' })))).toEqual(['c', 'd']);
    expect(ids(filterWorkspaceRows(ROWS, withFilter({ status: 'done' })))).toEqual(['a']);
  });

  it('date range is inclusive on local dates (00:00 and 23:59 of the edge days)', () => {
    expect(ids(filterWorkspaceRows(ROWS, withFilter({ dateFrom: '2025-03-10', dateTo: '2025-03-10' })))).toEqual(['b', 'c']);
    expect(ids(filterWorkspaceRows(ROWS, withFilter({ dateFrom: '2025-03-11' })))).toEqual(['a']);
    expect(ids(filterWorkspaceRows(ROWS, withFilter({ dateTo: '2025-02-28' })))).toEqual(['d']);
  });

  it('From later than To: the date filter is skipped but other filters still apply', () => {
    expect(isDateRangeInvalid('2025-03-12', '2025-03-10')).toBe(true);
    expect(isDateRangeInvalid('2025-03-10', '2025-03-10')).toBe(false);
    expect(ids(filterWorkspaceRows(ROWS, withFilter({ status: 'draft', dateFrom: '2025-03-12', dateTo: '2025-03-10' })))).toEqual(['c', 'd']);
  });

  it('combines query, status and dates with AND', () => {
    const f = withFilter({ query: 'payment', status: 'draft', dateFrom: '2025-03-01', dateTo: '2025-03-31' });
    expect(ids(filterWorkspaceRows(ROWS, f))).toEqual(['c']);
    expect(filterWorkspaceRows(ROWS, withFilter({ query: 'zzz' }))).toEqual([]);
  });

  it('formats the local created date as dd/mm/yyyy', () => {
    expect(localDateKey(localIso(2025, 1, 5, 23, 59))).toBe('2025-01-05');
    expect(formatCreatedDate(localIso(2025, 1, 5, 0, 0))).toBe('05/01/2025');
    expect(formatCreatedDate('bukan-tanggal')).toBe('-');
  });

  it('does not mutate rows or the filter', () => {
    const rows = ROWS.map((r) => ({ ...r }));
    const f = withFilter({ query: 'a', status: 'draft' });
    const before = JSON.stringify([rows, f]);
    filterWorkspaceRows(rows, f);
    expect(JSON.stringify([rows, f])).toBe(before);
  });
});

describe('filterWorkspaceRows: properti', () => {
  const dayArb = fc
    .integer({ min: 1_600_000_000_000, max: 1_800_000_000_000 })
    .map((ms) => localDateKey(new Date(ms).toISOString()) as string);
  const rowsArb = fc
    .array(
      fc.record({
        title: fc.string({ maxLength: 8 }),
        status: fc.constantFrom<WorkspaceRow['status']>('done', 'inProgress', 'draft'),
        time: fc.integer({ min: 1_600_000_000_000, max: 1_800_000_000_000 }),
        tcCount: fc.integer({ min: 0, max: 5 }),
      }),
      { maxLength: 15 },
    )
    .map((specs) =>
      specs.map((s, i): WorkspaceRow => ({ id: `r${i}`, title: s.title, tcCount: s.tcCount, status: s.status, createdAt: new Date(s.time).toISOString() })),
    );
  const filterArb: fc.Arbitrary<WorkspaceFilter> = fc.record({
    query: fc.string({ maxLength: 3 }),
    status: fc.constantFrom<WorkspaceFilter['status']>('all', 'done', 'inProgress', 'draft'),
    dateFrom: fc.option(dayArb, { nil: null }),
    dateTo: fc.option(dayArb, { nil: null }),
  });

  // Feature: phase10-defect-tracker, Property 49a: hasil adalah subset berurutan dari masukan
  // **Validates: Requirements 49.5, 49.6**
  it('result is an in-order subset of the input rows', () => {
    fc.assert(
      fc.property(rowsArb, filterArb, (rows, filter) => {
        const out = filterWorkspaceRows(rows, filter);
        const idx = out.map((r) => rows.indexOf(r));
        expect(idx.every((i) => i >= 0)).toBe(true);
        expect(idx).toEqual([...idx].sort((a, b) => a - b));
        expect(new Set(idx).size).toBe(idx.length);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase10-defect-tracker, Property 49b: filter kosong sama dengan semua baris
  // **Validates: Requirements 49.5**
  it('empty filter keeps all rows in order', () => {
    fc.assert(
      fc.property(rowsArb, (rows) => {
        const out = filterWorkspaceRows(rows, EMPTY_WORKSPACE_FILTER);
        expect(out).toEqual(rows);
        expect(out).not.toBe(rows);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase10-defect-tracker, Property 49c: tidak mengubah masukan
  // **Validates: Requirements 49.6**
  it('does not mutate the input rows or the filter', () => {
    fc.assert(
      fc.property(rowsArb, filterArb, (rows, filter) => {
        const before = JSON.stringify([rows, filter]);
        filterWorkspaceRows(rows, filter);
        expect(JSON.stringify([rows, filter])).toBe(before);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: phase10-defect-tracker, Property 49d: semua kriteria digabung AND
  // **Validates: Requirements 49.2, 49.3, 49.4, 49.5**
  it('equals the intersection of the single-criterion filters (invalid range skips dates)', () => {
    fc.assert(
      fc.property(rowsArb, filterArb, (rows, filter) => {
        const out = new Set(filterWorkspaceRows(rows, filter));
        const byQuery = new Set(filterWorkspaceRows(rows, withFilter({ query: filter.query })));
        const byStatus = new Set(filterWorkspaceRows(rows, withFilter({ status: filter.status })));
        const byDate = new Set(
          filterWorkspaceRows(rows, withFilter({ dateFrom: filter.dateFrom, dateTo: filter.dateTo })),
        );
        for (const r of rows) {
          expect(out.has(r)).toBe(byQuery.has(r) && byStatus.has(r) && byDate.has(r));
        }
        // Rentang tidak valid: filter tanggal tidak diterapkan.
        if (isDateRangeInvalid(filter.dateFrom, filter.dateTo)) expect(byDate.size).toBe(rows.length);
      }),
      { numRuns: 100 },
    );
  });
});

describe('workspaceGroups: properti', () => {
  // Feature: phase9-workspace-defect-tracker, Property 20: partisi grup status
  // **Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.6, 10.8**
  it('Property 20: groups partition the product projects by status, newest first', () => {
    fc.assert(
      fc.property(sSpecsArb, productArb, (specs, productId) => {
        const state = buildStatusState(specs);
        const groups = workspaceGroups(state, productId);
        const summary = workspaceSummary(state, productId);

        expect(groups.map((g) => g.key)).toEqual(KEYS);
        for (const g of groups) expect(g.count).toBe(g.rows.length);

        const ids = groups.flatMap((g) => g.rows.map((r) => r.id));
        expect(new Set(ids).size).toBe(ids.length);
        expect([...ids].sort()).toEqual(summary.rows.map((r) => r.id).sort());
        expect(groups.reduce((n, g) => n + g.count, 0)).toBe(summary.total);

        if (!productId) expect(ids).toEqual([]);

        const order = summary.rows.map((r) => r.id);
        for (const g of groups) {
          for (const row of g.rows) {
            const project = state.projects.find((p) => p.id === row.id)!;
            expect(project.productId).toBe(productId);
            expect(statusGroup(project.status)).toBe(g.key);
          }
          const idx = g.rows.map((r) => order.indexOf(r.id));
          expect(idx).toEqual([...idx].sort((a, b) => a - b));
        }
      }),
      { numRuns: 100 },
    );
  });
});
