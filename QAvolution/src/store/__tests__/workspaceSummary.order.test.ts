// Phase 12 task 50.2: urutan Tabel_Workspace menurut akses terakhir (Requirement 45, Property 6).
import fc from 'fast-check';
import {
  workspaceSummary,
  filterWorkspaceRows,
  localDateKey,
  type WorkspaceFilter,
} from '../workspaceSummary';
import { activityStampOf, compareProjectsByActivity } from '../scenario';
import { createSeedData } from '../seed';
import type { AppState } from '../../types/workspace';
import type { Project, ProjectStatus } from '../../types/scenario';

const NOW = new Date('2025-03-10T08:00:00.000Z');
const PRODUCTS = ['brimo', 'qris', 'brinets'];
const STATUSES: ProjectStatus[] = ['Draft', 'Approved', 'Completed'];
const MIN_MS = 1_600_000_000_000;
const MAX_MS = 1_800_000_000_000;

/** Stempel acak: tanggal ISO valid, kosong, teks rusak, atau tidak ada (undefined). */
const isoArb = fc.integer({ min: MIN_MS, max: MAX_MS }).map((ms) => new Date(ms).toISOString());
const stampArb = fc.oneof(
  { weight: 4, arbitrary: isoArb },
  { weight: 1, arbitrary: fc.constantFrom('', 'bukan-tanggal', '2025-13-45T99:99:99Z') },
);
const lastActivityArb = fc.option(stampArb, { nil: undefined });

const projectSpecArb = fc.record({
  productId: fc.constantFrom(...PRODUCTS),
  status: fc.constantFrom(...STATUSES),
  createdAt: stampArb,
  lastActivityAt: lastActivityArb,
  title: fc.string({ maxLength: 6 }),
});

type ProjectSpec = {
  productId: string;
  status: ProjectStatus;
  createdAt: string;
  lastActivityAt: string | undefined;
  title: string;
};

function buildState(specs: ProjectSpec[]): AppState {
  const base = createSeedData(NOW);
  const projects: Project[] = specs.map((s, i) => {
    const project: Project = {
      id: `p${i}`,
      title: s.title,
      productId: s.productId,
      mode: 'manual',
      frdText: null,
      trdText: null,
      confluenceFolderUrl: null,
      status: s.status,
      createdAt: s.createdAt,
    };
    if (s.lastActivityAt !== undefined) project.lastActivityAt = s.lastActivityAt;
    return project;
  });
  return { ...base, projects, scenarioTestCases: [] };
}

const dayArb = fc
  .integer({ min: MIN_MS, max: MAX_MS })
  .map((ms) => localDateKey(new Date(ms).toISOString()) as string);
const filterArb: fc.Arbitrary<WorkspaceFilter> = fc.record({
  query: fc.string({ maxLength: 2 }),
  status: fc.constantFrom<WorkspaceFilter['status']>('all', 'done', 'inProgress', 'draft'),
  dateFrom: fc.option(dayArb, { nil: null }),
  dateTo: fc.option(dayArb, { nil: null }),
});

const timeOrMinusInf = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? Number.NEGATIVE_INFINITY : t;
};

describe('workspaceSummary: urutan akses terakhir (contoh)', () => {
  it('puts the most recently used project first and falls back to createdAt', () => {
    const state = buildState([
      { productId: 'brimo', status: 'Draft', createdAt: '2025-01-01T00:00:00.000Z', lastActivityAt: '2025-03-01T00:00:00.000Z', title: 'a' }, // p0
      { productId: 'brimo', status: 'Draft', createdAt: '2025-02-01T00:00:00.000Z', lastActivityAt: undefined, title: 'b' }, // p1
      { productId: 'brimo', status: 'Draft', createdAt: '2025-02-15T00:00:00.000Z', lastActivityAt: 'rusak', title: 'c' }, // p2
      { productId: 'qris', status: 'Draft', createdAt: '2025-04-01T00:00:00.000Z', lastActivityAt: undefined, title: 'd' }, // p3
    ]);
    expect(workspaceSummary(state, 'brimo').rows.map((r) => r.id)).toEqual(['p0', 'p2', 'p1']);
  });
});

describe('workspaceSummary: urutan akses terakhir (properti)', () => {
  // Feature: phase12-enhancement, Property 6: Urutan Tabel_Workspace
  // **Validates: Requirements 45.1, 45.2, 45.3**
  it('Property 6: rows follow compareProjectsByActivity and the filter keeps that order', () => {
    fc.assert(
      fc.property(
        fc.array(projectSpecArb, { maxLength: 15 }),
        fc.constantFrom(...PRODUCTS, 'tidak-ada'),
        filterArb,
        (specs, productId, filter) => {
          const state = buildState(specs);
          const before = JSON.stringify(state);
          const rows = workspaceSummary(state, productId).rows;
          const rowIds = rows.map((r) => r.id);

          const expected = state.projects
            .filter((p) => p.productId === productId)
            .slice()
            .sort(compareProjectsByActivity)
            .map((p) => p.id);
          expect(rowIds).toEqual(expected);

          // Stempel efektif (lastActivityAt valid, selain itu createdAt) tidak naik dari atas ke bawah.
          const byId = new Map(state.projects.map((p) => [p.id, p]));
          for (let i = 1; i < rowIds.length; i++) {
            const prev = timeOrMinusInf(activityStampOf(byId.get(rowIds[i - 1])!));
            const next = timeOrMinusInf(activityStampOf(byId.get(rowIds[i])!));
            expect(prev).toBeGreaterThanOrEqual(next);
          }

          // State tidak diubah (urutan state.projects tetap).
          expect(JSON.stringify(state)).toBe(before);

          // Hasil filter adalah subbarisan id baris dengan urutan yang sama.
          const outIdx = filterWorkspaceRows(rows, filter).map((r) => rowIds.indexOf(r.id));
          expect(outIdx.every((i) => i >= 0)).toBe(true);
          for (let i = 1; i < outIdx.length; i++) expect(outIdx[i]).toBeGreaterThan(outIdx[i - 1]);
        },
      ),
      { numRuns: 100 },
    );
  });
});
