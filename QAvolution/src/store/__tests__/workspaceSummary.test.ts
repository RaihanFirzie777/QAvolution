// Phase 9 task 2.2: tes workspaceSummary (Requirement 2, Property 1 sampai 3).
import fc from 'fast-check';
import { workspaceSummary } from '../workspaceSummary';
import { projectsNewestFirst } from '../deletion';
import { createSeedData } from '../seed';
import type { AppState } from '../../types/workspace';
import type { Project, ScenarioTestCase } from '../../types/scenario';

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
      { id: 'p2', title: 'Project p2', tcCount: 0 },
      { id: 'p3', title: 'Project p3', tcCount: 1 },
      { id: 'p0', title: 'Project p0', tcCount: 3 },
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
  // **Validates: Requirements 2.3, 2.4, 2.6**
  it('Property 2: only the product projects, newest first, tcCount equals its test cases', () => {
    fc.assert(
      fc.property(specsArb, fc.constantFrom(...PRODUCTS), (specs, productId) => {
        const state = buildState(specs);
        const out = workspaceSummary(state, productId);

        const expectedIds = projectsNewestFirst(state)
          .filter((p) => p.productId === productId)
          .map((p) => p.id);
        expect(out.rows.map((r) => r.id)).toEqual(expectedIds);

        const createdAtOf = new Map(state.projects.map((p) => [p.id, Date.parse(p.createdAt)]));
        for (let i = 1; i < out.rows.length; i++) {
          expect(createdAtOf.get(out.rows[i - 1].id)!).toBeGreaterThanOrEqual(
            createdAtOf.get(out.rows[i].id)!,
          );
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
