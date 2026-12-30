import fc from 'fast-check';
import * as fs from 'fs';
import * as path from 'path';
import type { Project, ProjectStatus } from '../../types/scenario';
import {
  DONE_DEFECT_JQL,
  IN_PROGRESS_DEFECT_JQL,
  RATE_EMPTY,
  RATE_NOTE_KEY,
  defectRate,
  defectRateView,
  formatRate,
  scopeScenarioCount,
  type CategoryView,
  type ScenarioScope,
  type ScopeScenarioInput,
} from '../defectRate';
import type { ScopeResolution, ScopeSource } from '../defectScope';
import { parseJiraIssueKey } from '../jiraIssueLink';
import { windowFromRange, type SprintWindow } from '../sprint';

// Phase 12 Enhancement 2 task 68.2: Defect Rate (Requirement 68).
// Phase 13 task 96.7: cakupan default = Approved berapa pun tanggalnya + Completed dengan createdAt di jendela.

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

// ---------------------------------------------------------------------------------------------------------------
// Model referensi (ditulis ulang dari Glossary, tidak memakai defectRate.ts).
// ---------------------------------------------------------------------------------------------------------------

/** Key_Jira_Task tersimpan yang valid: lolos `parseJiraIssueKey(key) === key`. */
function modelValidKey(p: Project): string | null {
  const k = p.jiraTaskKey;
  return typeof k === 'string' && parseJiraIssueKey(k) === k ? k : null;
}

/** Cakupan_Bawaan: Approved berapa pun tanggalnya, atau Completed dengan createdAt di jendela (inklusif). */
function modelInDefaultScope(p: Project, window: SprintWindow): boolean {
  if (p.status === 'Approved') return true;
  if (p.status !== 'Completed') return false;
  const t = Date.parse(p.createdAt);
  return !Number.isNaN(t) && t >= window.startDate.getTime() && t <= window.endDate.getTime();
}

function modelScopeProjects(
  projects: readonly Project[],
  productId: string | null,
  scope: ScopeResolution,
  projectId: string | null,
  window: SprintWindow,
): Project[] {
  if (productId === null) return [];
  const out: Project[] = [];
  for (const p of projects) {
    if (p.productId !== productId) continue;
    const key = modelValidKey(p);
    if (key === null) continue;
    if (scope.source === 'default' && modelInDefaultScope(p, window)) out.push(p);
    else if (scope.source === 'key' && scope.keys.length > 0 && key === scope.keys[0]) out.push(p);
    else if (scope.source === 'project' && projectId !== null && projectId !== '' && p.id === projectId) {
      out.push(p);
      break;
    }
  }
  return out;
}

function modelScenarioCount(input: ScopeScenarioInput): ScenarioScope {
  const list = modelScopeProjects(input.projects, input.productId, input.scope, input.projectId, input.window);
  if (list.length === 0) return input.scope.source === 'default' ? { kind: 'noScenario' } : { kind: 'unlinked' };
  let count = 0;
  for (const p of list) count += input.tcCountOf(p.id);
  if (count === 0) return { kind: 'noScenario' };
  return { kind: 'ok', count, projects: list.map((p) => p.id) };
}

// ---------------------------------------------------------------------------------------------------------------
// Generator
// ---------------------------------------------------------------------------------------------------------------

const MAX_PROJECTS = 10;
const PRODUCTS = ['P1', 'P2'] as const;
const STATUSES: ProjectStatus[] = ['Draft', 'Approved', 'Completed'];
const VALID_KEYS = ['ABC-1', 'ABC-2', 'QRIS-7', 'BRIMO25-100'];
// Tidak valid sebagai key tersimpan: huruf kecil, spasi tepi, link, format salah, kosong.
const INVALID_KEYS = ['abc-1', ' ABC-2 ', 'https://jira/browse/QRIS-7', 'ABC', 'ABC-', '', '1-ABC'];
const SOURCES: ScopeSource[] = ['default', 'project', 'key'];

const projectsArb = fc
  .array(
    fc.record({
      productId: fc.constantFrom(...PRODUCTS),
      status: fc.constantFrom(...STATUSES),
      jiraTaskKey: fc.oneof(fc.constantFrom(...VALID_KEYS), fc.constantFrom(...INVALID_KEYS), fc.constant(undefined)),
      // 1-6 Oktober 2026 UTC atau timestamp rusak; di dalam maupun di luar windowArb.
      createdAt: fc.oneof(
        fc.integer({ min: 0, max: 5 }).map((n) => new Date(Date.UTC(2026, 9, 1 + n)).toISOString()),
        fc.constant('rusak'),
      ),
    }),
    { maxLength: MAX_PROJECTS },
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
      return project(over);
    }),
  );

// Jendela 1-4 hari (waktu lokal) mulai 1-7 Oktober 2026.
const windowArb: fc.Arbitrary<SprintWindow> = fc
  .tuple(fc.integer({ min: 0, max: 6 }), fc.integer({ min: 0, max: 3 }))
  .map(([s, len]) => windowFromRange(new Date(2026, 9, 1 + s), new Date(2026, 9, 1 + s + len)));

// Key cakupan dari himpunan key project atau key lain yang tidak dipakai project mana pun.
const scopeArb: fc.Arbitrary<ScopeResolution> = fc.record({
  source: fc.constantFrom(...SOURCES),
  keys: fc.array(fc.constantFrom(...VALID_KEYS, 'ZZZ-9'), { maxLength: 3 }),
});

const projectIdArb = fc.oneof(
  fc.integer({ min: 0, max: MAX_PROJECTS - 1 }).map((i) => `p${i}`),
  fc.constantFrom<string | null>('px', '', null),
);

const tcCountsArb = fc.array(fc.integer({ min: 0, max: 20 }), {
  minLength: MAX_PROJECTS,
  maxLength: MAX_PROJECTS,
});

describe('defectRate: properti', () => {
  // Feature: phase12-enhancement-2, Property 8: Cakupan scenario sesuai model
  it('Property 8: scopeScenarioCount sama dengan model referensi', () => {
    // **Validates: Requirements 68.1, 68.2, 68.3, 68.4, 68.5, 68.19**
    fc.assert(
      fc.property(
        projectsArb,
        fc.constantFrom<string | null>('P1', 'P2', 'P9', null),
        scopeArb,
        projectIdArb,
        tcCountsArb,
        windowArb,
        (projects, productId, scope, projectId, counts, window) => {
          const tcCountOf = (id: string) => counts[Number(id.slice(1))] ?? 0;
          const input: ScopeScenarioInput = { projects, productId, scope, projectId, window, tcCountOf };
          expect(scopeScenarioCount(input)).toEqual(modelScenarioCount(input));
        },
      ),
      { numRuns: 100 },
    );
  });

  // Feature: phase12-enhancement-2, Property 9: Nilai dan format Defect_Rate
  it('Property 9: nilai dan format Defect_Rate', () => {
    // **Validates: Requirements 68.6, 68.7, 68.20**
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 10000 }), fc.integer({ min: 1, max: 10000 }), (total, scenarios) => {
        // Total_Defect semua status dibagi Jumlah_Scenario.
        const v = defectRate(total, scenarios);
        expect(v).toBe((total / scenarios) * 100);
        const value = v as number;
        const en = formatRate(value, 'en');
        const id = formatRate(value, 'id');
        expect(en).toMatch(/^\d+\.\d%$/);
        expect(id).toMatch(/^\d+,\d%$/);
        expect(id.replace(',', '.')).toBe(en);
        expect(Math.abs(parseFloat(en) - value)).toBeLessThanOrEqual(0.05 + 1e-9);
      }),
      { numRuns: 100 },
    );

    const nonInteger = fc.double({ noNaN: true, noDefaultInfinity: true }).filter((n) => !Number.isInteger(n));
    const special = fc.constantFrom(NaN, Infinity, -Infinity);
    const badScenarios = fc.oneof(fc.integer({ max: 0 }), nonInteger, special);
    const badTotal = fc.oneof(fc.integer({ max: -1 }), nonInteger, special);
    const anyNumber = fc.oneof(fc.integer(), fc.double());
    fc.assert(
      fc.property(
        fc.oneof(
          fc.tuple(anyNumber, badScenarios),
          fc.tuple(badTotal, anyNumber),
        ),
        ([total, scenarios]) => {
          expect(defectRate(total, scenarios)).toBeNull();
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe('defectRate: contoh', () => {
  it('formatRate: satu desimal, koma untuk id, titik untuk en, tidak hingga menjadi Tanda_Kosong', () => {
    expect(formatRate(12.5, 'id')).toBe('12,5%');
    expect(formatRate(12.5, 'en')).toBe('12.5%');
    expect(formatRate(0, 'id')).toBe('0,0%');
    expect(formatRate(150, 'en')).toBe('150.0%');
    expect(formatRate(NaN, 'id')).toBe('–');
    expect(RATE_EMPTY).toBe('–');
  });

  it('defectRate: contoh desain dan masukan tidak sah menjadi null', () => {
    expect(defectRate(5, 40)).toBe(12.5);
    // Contoh Requirement 99: 5 defect / 100 scenario -> 5,0%.
    expect(defectRate(5, 100)).toBe(5);
    expect(formatRate(defectRate(5, 100) as number, 'id')).toBe('5,0%');
    for (const s of [0, -1, 1.5, NaN]) expect(defectRate(5, s)).toBeNull();
    for (const t of [-1, 1.5]) expect(defectRate(t, 40)).toBeNull();
  });

  it('defectRateView: tabel semua kombinasi ScenarioScope dan CategoryView', () => {
    const ok: ScenarioScope = { kind: 'ok', count: 40, projects: ['a'] };
    const unlinked: ScenarioScope = { kind: 'unlinked' };
    const noScenario: ScenarioScope = { kind: 'noScenario' };
    const loading: CategoryView = { kind: 'loading' };
    // Total_Defect 5 = 2 Open + 1 In Progress + 2 Done.
    const five: CategoryView = { kind: 'ok', counts: { open: 2, inProgress: 1, done: 2, total: 5, unresolved: 3 } };
    const error: CategoryView = { kind: 'error' };

    expect(defectRateView(ok, loading)).toEqual({ kind: 'loading' });
    // Defect_Rate = Total_Defect (semua status) / Jumlah_Scenario * 100 = 5 / 40 * 100.
    expect(defectRateView(ok, five)).toEqual({
      kind: 'ok',
      total: 5,
      open: 2,
      inProgress: 1,
      done: 2,
      unresolved: 3,
      scenarios: 40,
      value: 12.5,
    });
    expect(defectRateView(ok, error)).toEqual({ kind: 'error' });
    for (const categories of [loading, five, error]) {
      expect(defectRateView(unlinked, categories)).toEqual({ kind: 'unlinked' });
      expect(defectRateView(noScenario, categories)).toEqual({ kind: 'noScenario' });
    }
    // Total_Defect tidak sah membuat nilai null, jadi tampilan galat.
    expect(
      defectRateView(ok, { kind: 'ok', counts: { open: -1, inProgress: 0, done: 0, total: -1, unresolved: -1 } }),
    ).toEqual({ kind: 'error' });
  });

  describe('scopeScenarioCount', () => {
    const tc = (n: number) => () => n;
    // Jendela_Sprint 2-4 Oktober 2026 (waktu lokal).
    const window = windowFromRange(new Date(2026, 9, 2), new Date(2026, 9, 4));

    it('sumber key tanpa project yang cocok menjadi unlinked', () => {
      const projects = [project({ id: 'a', jiraTaskKey: 'ABC-1' })];
      const scope: ScopeResolution = { keys: ['QRIS-7'], source: 'key' };
      expect(
        scopeScenarioCount({ projects, productId: 'P1', scope, projectId: null, window, tcCountOf: tc(5) }),
      ).toEqual({ kind: 'unlinked' });
    });

    it('sumber default tanpa Project_Cakupan (Draft, Completed di luar jendela) menjadi noScenario', () => {
      const projects = [
        project({ id: 'a', status: 'Draft', jiraTaskKey: 'ABC-1', createdAt: new Date(2026, 9, 3, 12).toISOString() }),
        project({ id: 'b', status: 'Completed', jiraTaskKey: 'ABC-2', createdAt: new Date(2026, 9, 10, 12).toISOString() }),
      ];
      const scope: ScopeResolution = { keys: [], source: 'default' };
      expect(
        scopeScenarioCount({ projects, productId: 'P1', scope, projectId: null, window, tcCountOf: tc(5) }),
      ).toEqual({ kind: 'noScenario' });
    });

    it('sumber project hanya memakai projectId walau project lain berbagi key', () => {
      const projects = [
        project({ id: 'a', jiraTaskKey: 'ABC-1' }),
        project({ id: 'b', jiraTaskKey: 'ABC-1' }),
        project({ id: 'c', jiraTaskKey: 'ABC-1', status: 'Draft' }),
      ];
      const counts: Record<string, number> = { a: 3, b: 7, c: 11 };
      const scope: ScopeResolution = { keys: ['ABC-1'], source: 'project' };
      expect(
        scopeScenarioCount({ projects, productId: 'P1', scope, projectId: 'b', window, tcCountOf: (id) => counts[id] }),
      ).toEqual({ kind: 'ok', count: 7, projects: ['b'] });
    });
  });

  it('konstanta RATE_NOTE_KEY, DONE_DEFECT_JQL, dan IN_PROGRESS_DEFECT_JQL', () => {
    expect(RATE_NOTE_KEY).toEqual({
      unlinked: 'defect.rate.unlinked',
      noScenario: 'defect.rate.noScenario',
      error: 'defect.rate.failed',
    });
    expect(DONE_DEFECT_JQL).toBe('statusCategory = Done');
    expect(IN_PROGRESS_DEFECT_JQL).toBe('statusCategory = "In Progress"');
  });

  it('OPEN_DEFECT_JQL tidak lagi diekspor', () => {
    const mod = jest.requireActual<Record<string, unknown>>('../defectRate');
    expect(mod).not.toHaveProperty('OPEN_DEFECT_JQL');
    expect(mod.DONE_DEFECT_JQL).toBe('statusCategory = Done');
  });

  it('Tes_Sumber: defectRate.ts murni (tanpa React, modul native, dan jaringan)', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'defectRate.ts'), 'utf8');
    expect(src).not.toMatch(/from 'react'/);
    expect(src).not.toContain('react-native');
    expect(src).not.toContain('fetch(');
    expect(src).not.toContain('AsyncStorage');
    expect(src).not.toContain('SecureStore');
  });
});
