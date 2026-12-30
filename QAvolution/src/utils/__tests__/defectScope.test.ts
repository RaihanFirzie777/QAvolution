import fc from 'fast-check';
import { compareProjectsByActivity } from '../../store/scenario';
import type { Project, ProjectStatus } from '../../types/scenario';
import {
  buildDefectScopeJql,
  defaultScopeKeys,
  projectTaskOptions,
  scopeKeysFor,
  type ScopeFilter,
} from '../defectScope';
import { parseJiraIssueKey } from '../jiraIssueLink';
import { windowFromRange, type SprintWindow } from '../sprint';

// Phase 12 task 53.2: cakupan Defect Tracker dari Jira_Task project.
// Phase 13 task 96.7: Cakupan_Bawaan = Approved berapa pun tanggalnya + Completed dengan createdAt di Jendela_Sprint.

function project(over: Partial<Project> = {}): Project {
  return {
    id: 'p1',
    title: 'Project',
    productId: 'P1',
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: null,
    status: 'Approved',
    createdAt: '2026-10-01T00:00:00.000Z',
    ...over,
  };
}

/** Key valid menurut definisi Key_Jira_Task tersimpan: lolos `parseJiraIssueKey(key) === key`. */
function validKeyOf(p: Project): string | null {
  const k = p.jiraTaskKey;
  return typeof k === 'string' && parseJiraIssueKey(k) === k ? k : null;
}

/** Model Cakupan_Bawaan (ditulis ulang, tidak memakai isInSprintWindow): Approved, atau Completed di jendela. */
function inDefaultScope(p: Project, window: SprintWindow): boolean {
  if (p.status === 'Approved') return true;
  if (p.status !== 'Completed') return false;
  const t = Date.parse(p.createdAt);
  return !Number.isNaN(t) && t >= window.startDate.getTime() && t <= window.endDate.getTime();
}

const PRODUCTS = ['P1', 'P2'] as const;
const STATUSES: ProjectStatus[] = ['Draft', 'Approved', 'Completed'];
const VALID_KEYS = ['ABC-1', 'ABC-2', 'QRIS-7', 'BRIMO25-100'];
// Tidak valid sebagai key tersimpan: huruf kecil, spasi tepi, link, format salah, kosong.
const INVALID_KEYS = ['abc-1', ' ABC-2 ', 'https://jira/browse/QRIS-7', 'ABC', 'ABC-', '', '  ', '1-ABC'];

const keyFieldArb = fc.oneof(
  fc.constantFrom(...VALID_KEYS),
  fc.constantFrom(...INVALID_KEYS),
  fc.constant(undefined),
);
const stampArb = fc.integer({ min: 0, max: 5 }).map((n) => new Date(Date.UTC(2026, 9, 1 + n)).toISOString());

const projectsArb = fc
  .array(
    fc.record({
      productId: fc.constantFrom(...PRODUCTS),
      status: fc.constantFrom(...STATUSES),
      jiraTaskKey: keyFieldArb,
      jiraTaskTitle: fc.option(fc.string({ maxLength: 8 }), { nil: undefined }),
      createdAt: stampArb,
      lastActivityAt: fc.option(fc.oneof(stampArb, fc.constant('rusak')), { nil: undefined }),
    }),
    { maxLength: 10 },
  )
  .map((items) =>
    items.map((it, i) => {
      const over: Partial<Project> = {
        id: `p${i}`,
        title: `Project ${i}`,
        productId: it.productId,
        status: it.status,
        createdAt: it.createdAt,
      };
      if (it.jiraTaskKey !== undefined) over.jiraTaskKey = it.jiraTaskKey;
      if (it.jiraTaskTitle !== undefined) over.jiraTaskTitle = it.jiraTaskTitle;
      if (it.lastActivityAt !== undefined) over.lastActivityAt = it.lastActivityAt;
      return project(over);
    }),
  );

const productIdArb = fc.constantFrom<string | null>('P1', 'P2', 'P9', null);

// Jendela 1-4 hari (waktu lokal) mulai 1-7 Oktober 2026, di sekitar rentang stampArb (1-6 Oktober UTC),
// sehingga createdAt bisa di dalam maupun di luar jendela.
const windowArb: fc.Arbitrary<SprintWindow> = fc
  .tuple(fc.integer({ min: 0, max: 6 }), fc.integer({ min: 0, max: 3 }))
  .map(([s, len]) => windowFromRange(new Date(2026, 9, 1 + s), new Date(2026, 9, 1 + s + len)));

describe('defectScope: contoh', () => {
  // Jendela_Sprint 2-4 Oktober 2026 (waktu lokal).
  const window = windowFromRange(new Date(2026, 9, 2), new Date(2026, 9, 4));
  // a: Approved dengan createdAt di luar jendela (tetap ikut Cakupan_Bawaan).
  const a = project({ id: 'a', jiraTaskKey: 'QRIS-7', createdAt: '2026-10-01T00:00:00.000Z' });
  const b = project({ id: 'b', jiraTaskKey: 'ABC-1', createdAt: '2026-10-03T00:00:00.000Z', jiraTaskTitle: 'SIT' });
  const sameKey = project({ id: 'c', jiraTaskKey: 'ABC-1' });
  const draft = project({ id: 'd', status: 'Draft', jiraTaskKey: 'ABC-9' });
  const noKey = project({ id: 'e' });
  const other = project({ id: 'f', productId: 'P2', jiraTaskKey: 'ZZZ-1' });
  const all = [a, b, sameKey, draft, noKey, other];
  // Completed di dalam jendela (ikut) dan di luar jendela (tidak ikut).
  const doneIn = project({
    id: 'g',
    status: 'Completed',
    jiraTaskKey: 'BRIMO25-100',
    createdAt: new Date(2026, 9, 3, 12).toISOString(),
  });
  const doneOut = project({
    id: 'h',
    status: 'Completed',
    jiraTaskKey: 'XYZ-3',
    createdAt: new Date(2026, 9, 10, 12).toISOString(),
  });
  const withDone = [...all, doneIn, doneOut];

  it('defaultScopeKeys: key Approved (berapa pun tanggalnya) dan Completed di jendela, unik, urut naik', () => {
    expect(defaultScopeKeys(withDone, 'P1', window)).toEqual(['ABC-1', 'BRIMO25-100', 'QRIS-7']);
    expect(defaultScopeKeys(all, 'P1', window)).toEqual(['ABC-1', 'QRIS-7']);
    expect(defaultScopeKeys(withDone, null, window)).toEqual([]);
  });

  it('projectTaskOptions: status apa pun, urut aktivitas, judul kosong bila tidak ada', () => {
    const opts = projectTaskOptions(all, 'P1');
    expect(opts.map((o) => o.projectId)).toEqual(['b', 'd', 'c', 'a']);
    expect(opts[0]).toEqual({ projectId: 'b', projectTitle: 'Project', status: 'Approved', taskKey: 'ABC-1', taskTitle: 'SIT' });
    expect(opts[3].taskTitle).toBe('');
  });

  it('scopeKeysFor: key (dinormalisasi) > project > bawaan', () => {
    expect(scopeKeysFor(withDone, 'P1', { projectId: 'a', taskKey: 'https://jira/browse/abc-5' }, window)).toEqual({
      keys: ['ABC-5'],
      source: 'key',
    });
    expect(scopeKeysFor(withDone, 'P1', { projectId: 'a', taskKey: 'bukan key' }, window)).toEqual({
      keys: ['QRIS-7'],
      source: 'project',
    });
    expect(scopeKeysFor(withDone, 'P1', { projectId: 'e', taskKey: null }, window)).toEqual({ keys: [], source: 'project' });
    expect(scopeKeysFor(withDone, 'P1', { projectId: 'f', taskKey: null }, window)).toEqual({ keys: [], source: 'project' });
    expect(scopeKeysFor(withDone, 'P1', { projectId: null, taskKey: null }, window)).toEqual({
      keys: ['ABC-1', 'BRIMO25-100', 'QRIS-7'],
      source: 'default',
    });
  });

  it('buildDefectScopeJql: keys kosong null, satu key parent = K, banyak key parent in', () => {
    expect(buildDefectScopeJql([], 'status != Done')).toBeNull();
    expect(buildDefectScopeJql(['ABC-1'], '')).toBe('parent = ABC-1');
    expect(buildDefectScopeJql(['ABC-1', 'ABC-1'], '')).toBe('parent = ABC-1');
    expect(buildDefectScopeJql(['ABC-1', 'QRIS-7'], '')).toBe('parent in (ABC-1, QRIS-7)');
  });

  it('buildDefectScopeJql: syarat tambahan dalam AND (...), ORDER BY di akhir, tanpa reporter/creator', () => {
    const jql = buildDefectScopeJql(['ABC-1'], 'status != Done ORDER BY created DESC');
    expect(jql).toBe('parent = ABC-1 AND (status != Done) ORDER BY created DESC');
    expect(buildDefectScopeJql(['ABC-1', 'QRIS-7'], '  order by created DESC ')).toBe(
      'parent in (ABC-1, QRIS-7) order by created DESC',
    );
    expect(buildDefectScopeJql(['ABC-1'], '   ')).toBe('parent = ABC-1');
    expect(jql).not.toMatch(/\b(reporter|creator)\b/i);
  });
});

// Feature: phase12-enhancement, Property 13: Cakupan bawaan dan opsi project
// **Validates: Requirements 51.1, 51.10, 52.1**
describe('Property 13: Cakupan bawaan dan opsi project', () => {
  it('defaultScopeKeys dan projectTaskOptions sesuai project produk itu', () => {
    fc.assert(
      fc.property(projectsArb, productIdArb, windowArb, (projects, productId, window) => {
        const ofProduct = productId === null ? [] : projects.filter((p) => p.productId === productId);

        const expectedKeys = [
          ...new Set(
            ofProduct
              .filter((p) => inDefaultScope(p, window))
              .map(validKeyOf)
              .filter((k): k is string => k !== null),
          ),
        ].sort();
        const keys = defaultScopeKeys(projects, productId, window);
        expect(keys).toEqual(expectedKeys);
        expect(new Set(keys).size).toBe(keys.length);
        for (let i = 1; i < keys.length; i++) expect(keys[i - 1] < keys[i]).toBe(true);

        const expectedOptions = ofProduct
          .filter((p) => validKeyOf(p) !== null)
          .sort(compareProjectsByActivity)
          .map((p) => ({
            projectId: p.id,
            projectTitle: p.title,
            status: p.status,
            taskKey: p.jiraTaskKey,
            taskTitle: p.jiraTaskTitle ?? '',
          }));
        expect(projectTaskOptions(projects, productId)).toEqual(expectedOptions);
      }),
      { numRuns: 200 },
    );
  });
});

// Feature: phase12-enhancement, Property 14: Prioritas cakupan
// **Validates: Requirements 51.2, 52.4, 52.5, 52.6, 52.11**
describe('Property 14: Prioritas cakupan', () => {
  const taskKeyArb = fc.oneof(
    fc.constantFrom('ABC-1', 'qris-7', ' BRIMO25-100 ', 'https://jira/browse/xyz-3', 'https://jira/x?selectedIssue=ABC-2'),
    fc.constantFrom('', '   ', 'abc', 'ABC-', 'bukan key'),
    fc.constant(null),
  );
  // Indeks project yang ada, id tak dikenal, string kosong, atau null.
  const projectPickArb = fc.oneof(
    fc.integer({ min: 0, max: 9 }).map((i) => ({ kind: 'index' as const, i })),
    fc.constant({ kind: 'unknown' as const }),
    fc.constant({ kind: 'empty' as const }),
    fc.constant({ kind: 'null' as const }),
  );

  it('taskKey valid > projectId > bawaan', () => {
    fc.assert(
      fc.property(
        projectsArb,
        productIdArb,
        taskKeyArb,
        projectPickArb,
        windowArb,
        (projects, productId, taskKey, pick, window) => {
          let projectId: string | null;
          if (pick.kind === 'index') projectId = projects.length === 0 ? 'zzz' : projects[pick.i % projects.length].id;
          else if (pick.kind === 'unknown') projectId = 'zzz';
          else if (pick.kind === 'empty') projectId = '';
          else projectId = null;
          const f: ScopeFilter = { projectId, taskKey };

          const res = scopeKeysFor(projects, productId, f, window);
          const parsed = taskKey === null ? null : parseJiraIssueKey(taskKey);
          if (parsed !== null) {
            expect(res).toEqual({ keys: [parsed], source: 'key' });
          } else if (projectId !== null && projectId !== '') {
            const target = projects.find((p) => p.id === projectId);
            const key = target !== undefined && target.productId === productId ? validKeyOf(target) : null;
            expect(res).toEqual({ keys: key === null ? [] : [key], source: 'project' });
          } else {
            expect(res).toEqual({ keys: defaultScopeKeys(projects, productId, window), source: 'default' });
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});

// Feature: phase12-enhancement, Property 15: JQL cakupan
// **Validates: Requirements 51.3, 51.4, 51.11**
describe('Property 15: JQL cakupan', () => {
  const condArb = fc.constantFrom('', '  ', 'status != Done', 'priority = High AND labels = sit', 'created >= -7d');
  const orderArb = fc.constantFrom('', 'ORDER BY created DESC', 'order by updated ASC', 'Order By priority');
  const padArb = fc.constantFrom('', ' ', '  ');
  const extraArb = fc
    .tuple(padArb, condArb, orderArb, padArb)
    .map(([l, c, o, r]) => ({ cond: c.trim(), order: o, extra: `${l}${c}${c !== '' && o !== '' ? ' ' : ''}${o}${r}` }));

  function parentKeys(head: string): string[] {
    const single = /^parent = (\S+)$/.exec(head);
    if (single) return [single[1]];
    const many = /^parent in \((.*)\)$/.exec(head);
    if (!many) throw new Error(`klausa parent tidak dikenal: ${head}`);
    return many[1].split(', ');
  }

  it('format parent, AND (...), ORDER BY di akhir, tanpa reporter/creator; kosong null', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...VALID_KEYS), { maxLength: 6 }), extraArb, (keys, { cond, order, extra }) => {
        const jql = buildDefectScopeJql(keys, extra);
        const unique = [...new Set(keys)];
        if (unique.length === 0) {
          expect(jql).toBeNull();
          return;
        }
        expect(jql).not.toBeNull();
        const s = jql as string;

        expect(s.startsWith(unique.length === 1 ? 'parent = ' : 'parent in (')).toBe(true);

        const orderMatches = s.match(/\border\s+by\b/gi) ?? [];
        expect(orderMatches.length).toBeLessThanOrEqual(1);
        const orderIdx = s.search(/\border\s+by\b/i);
        const body = orderIdx < 0 ? s : s.slice(0, orderIdx).trimEnd();
        if (order !== '') {
          expect(orderIdx).toBeGreaterThan(0);
          expect(s.endsWith(order)).toBe(true);
        } else {
          expect(orderIdx).toBe(-1);
        }

        const andIdx = body.indexOf(' AND (');
        const head = andIdx < 0 ? body : body.slice(0, andIdx);
        const found = parentKeys(head);
        expect([...found].sort()).toEqual([...unique].sort());
        expect(new Set(found).size).toBe(found.length);

        if (cond !== '') expect(body.slice(andIdx)).toBe(` AND (${cond})`);
        else expect(andIdx).toBe(-1);

        expect(s).not.toMatch(/\b(reporter|creator)\b/i);
      }),
      { numRuns: 200 },
    );
  });
});
