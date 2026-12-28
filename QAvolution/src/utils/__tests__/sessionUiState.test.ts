import { readFileSync } from 'fs';
import { join } from 'path';
import { isDeepStrictEqual } from 'util';
import fc from 'fast-check';
import { EMPTY_WORKSPACE_FILTER, type WorkspaceFilter } from '../../store/workspaceSummary';
import type { Project } from '../../types/scenario';
import { defaultFilters, type DefectFilters } from '../defectFilters';
import { projectTaskKey } from '../defectScope';
import { INITIAL_SESSION_UI, sanitizeForProduct, type SessionUiState } from '../sessionUiState';
import { DEFAULT_WORKSPACE_PAGE_SIZE, WORKSPACE_PAGE_SIZES } from '../workspacePaging';

// Phase 12 Enhancement 2 task 64.2: State_UI_Sesi dan Sanitasi_Produk (Requirement 66).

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

function state(over: Partial<SessionUiState> = {}): SessionUiState {
  return { ...INITIAL_SESSION_UI, ...over };
}

const PRODUCTS = ['P1', 'P2', 'P3'] as const;
const PROJECT_IDS = ['p0', 'p1', 'p2', 'p3'] as const;
const VALID_KEYS = ['ABC-1', 'QRIS-7', 'BRIMO25-100'];
// Tidak valid sebagai key tersimpan: huruf kecil, spasi tepi, link, format salah, kosong.
const INVALID_KEYS = ['abc-1', ' ABC-2 ', 'https://jira/browse/QRIS-7', 'ABC-', '', '  '];

const nullableText = fc.option(fc.string({ maxLength: 6 }), { nil: null });

const defectFiltersArb: fc.Arbitrary<DefectFilters> = fc.record({
  dateFrom: nullableText,
  dateTo: nullableText,
  priority: nullableText,
  status: nullableText,
  demand: nullableText,
  assignee: nullableText,
  // Id dari himpunan kecil (termasuk id yang tidak pernah ada di daftar project) atau null.
  projectId: fc.option(fc.constantFrom(...PROJECT_IDS, 'px'), { nil: null }),
  taskKey: nullableText,
});

const workspaceFilterArb: fc.Arbitrary<WorkspaceFilter> = fc.record({
  query: fc.string({ maxLength: 6 }),
  status: fc.constantFrom('all' as const, 'done' as const, 'inProgress' as const, 'draft' as const),
  dateFrom: nullableText,
  dateTo: nullableText,
});

const productIdArb = fc.option(fc.constantFrom(...PRODUCTS), { nil: null });

const sessionArb: fc.Arbitrary<SessionUiState> = fc.record({
  productId: productIdArb,
  defectFilters: defectFiltersArb,
  defectSearch: fc.string({ maxLength: 8 }),
  workspaceFilter: workspaceFilterArb,
  workspacePage: fc.integer({ min: 1, max: 50 }),
  workspacePageSize: fc.constantFrom(...WORKSPACE_PAGE_SIZES),
});

// jiraTaskKey valid, tidak valid, null (data rusak), atau tidak ada.
const keyFieldArb = fc.oneof(
  fc.constantFrom(...VALID_KEYS),
  fc.constantFrom(...INVALID_KEYS),
  fc.constant(null),
  fc.constant(undefined),
);

const projectsArb: fc.Arbitrary<Project[]> = fc
  .array(
    fc.record({
      id: fc.constantFrom(...PROJECT_IDS),
      productId: fc.constantFrom(...PRODUCTS),
      jiraTaskKey: keyFieldArb,
    }),
    { maxLength: 8 },
  )
  .map((items) =>
    items.map((it) => {
      const over: Partial<Project> = { id: it.id, productId: it.productId };
      if (it.jiraTaskKey !== undefined) over.jiraTaskKey = it.jiraTaskKey as unknown as string;
      return project(over);
    }),
  );

/** Masukan Sanitasi_Produk; `productId` target sering sama dengan `s.productId` agar kasus tanpa perubahan ikut teruji. */
const inputArb = fc
  .tuple(sessionArb, projectsArb, productIdArb, fc.boolean())
  .map(([s, projects, other, same]) => ({ s, projects, productId: same ? s.productId : other }));

/** Model referensi: projectId dipertahankan bila ada project dengan id itu di productId dan Jira_Task_Valid. */
function keepsProject(projects: readonly Project[], projectId: string, productId: string | null): boolean {
  return projects.some((p) => p.id === projectId && p.productId === productId && projectTaskKey(p) !== null);
}

describe('INITIAL_SESSION_UI', () => {
  it('berisi nilai awal tiap field', () => {
    expect(INITIAL_SESSION_UI.productId).toBeNull();
    expect(INITIAL_SESSION_UI.defectFilters).toEqual(defaultFilters());
    expect(INITIAL_SESSION_UI.defectSearch).toBe('');
    expect(INITIAL_SESSION_UI.workspaceFilter).toBe(EMPTY_WORKSPACE_FILTER);
    expect(INITIAL_SESSION_UI.workspacePage).toBe(1);
    expect(INITIAL_SESSION_UI.workspacePageSize).toBe(DEFAULT_WORKSPACE_PAGE_SIZE);
    expect(Object.keys(INITIAL_SESSION_UI).sort()).toEqual(
      ['defectFilters', 'defectSearch', 'productId', 'workspaceFilter', 'workspacePage', 'workspacePageSize'].sort(),
    );
  });
});

describe('sanitizeForProduct (contoh)', () => {
  const projects = [
    project({ id: 'a', productId: 'P1', jiraTaskKey: 'ABC-1' }),
    project({ id: 'b', productId: 'P2', jiraTaskKey: 'QRIS-7' }),
    project({ id: 'c', productId: 'P1' }),
    project({ id: 'd', productId: 'P1', jiraTaskKey: 'abc-1' }),
  ];

  it('projectId dari produk lain menjadi null', () => {
    const s = state({ productId: 'P1', defectFilters: { ...defaultFilters(), projectId: 'b', priority: 'High' } });
    const r = sanitizeForProduct(s, projects, 'P1');
    expect(r.defectFilters.projectId).toBeNull();
    expect(r.defectFilters.priority).toBe('High');
    expect(s.defectFilters.projectId).toBe('b');
  });

  it('project tanpa key valid menjadi null', () => {
    for (const id of ['c', 'd']) {
      const s = state({ productId: 'P1', defectFilters: { ...defaultFilters(), projectId: id } });
      expect(sanitizeForProduct(s, projects, 'P1').defectFilters.projectId).toBeNull();
    }
  });

  it('produk sama tidak mengubah workspacePage; produk berbeda membuat halaman 1', () => {
    const s = state({ productId: 'P1', workspacePage: 4 });
    expect(sanitizeForProduct(s, projects, 'P1').workspacePage).toBe(4);
    const r = sanitizeForProduct(s, projects, 'P2');
    expect(r.workspacePage).toBe(1);
    expect(r.productId).toBe('P2');
  });

  it('state yang sudah sesuai dikembalikan apa adanya', () => {
    const s = state({ productId: 'P1', workspacePage: 3, defectFilters: { ...defaultFilters(), projectId: 'a' } });
    expect(sanitizeForProduct(s, projects, 'P1')).toBe(s);
    const empty = state({ productId: 'P2' });
    expect(sanitizeForProduct(empty, projects, 'P2')).toBe(empty);
  });
});

describe('sanitizeForProduct (properti)', () => {
  // Feature: phase12-enhancement-2, Property 1: Aturan field Sanitasi_Produk
  it('Property 1: aturan field Sanitasi_Produk', () => {
    fc.assert(
      fc.property(inputArb, ({ s, projects, productId }) => {
        const before = JSON.parse(JSON.stringify(s));
        const r = sanitizeForProduct(s, projects, productId);
        const pid = s.defectFilters.projectId;
        const expectedPid = pid !== null && keepsProject(projects, pid, productId) ? pid : null;
        expect(r.defectFilters.projectId).toBe(expectedPid);
        expect(r.productId).toBe(productId);
        expect(r.workspacePage).toBe(s.productId !== productId ? 1 : s.workspacePage);
        expect(r.defectSearch).toBe(s.defectSearch);
        expect(r.workspaceFilter).toBe(s.workspaceFilter);
        expect(r.workspacePageSize).toBe(s.workspacePageSize);
        expect({ ...r.defectFilters, projectId: null }).toEqual({ ...s.defectFilters, projectId: null });
        // Masukan tidak dimutasi.
        expect(JSON.parse(JSON.stringify(s))).toEqual(before);
      }),
      { numRuns: 200 },
    );
  });

  // Feature: phase12-enhancement-2, Property 2: Sanitasi_Produk idempoten dan mempertahankan referensi
  it('Property 2: idempoten dan mempertahankan referensi', () => {
    fc.assert(
      fc.property(inputArb, ({ s, projects, productId }) => {
        const r = sanitizeForProduct(s, projects, productId);
        expect(sanitizeForProduct(r, projects, productId)).toBe(r);
        if (isDeepStrictEqual(r, s)) expect(r).toBe(s);
      }),
      { numRuns: 200 },
    );
  });
});

describe('Tes_Sumber kemurnian sessionUiState.ts', () => {
  const raw = readFileSync(join(__dirname, '..', 'sessionUiState.ts'), 'utf8');
  // Komentar dibuang: komentar kepala boleh menyebut AsyncStorage/SecureStore untuk menjelaskan masa hidup state.
  const code = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

  it('tanpa React, modul native, jaringan, AsyncStorage, dan SecureStore', () => {
    expect(code).not.toMatch(/from\s+['"]react['"]/);
    expect(code).not.toContain('react-native');
    expect(code).not.toMatch(/\bfetch\s*\(/);
    expect(code).not.toContain('AsyncStorage');
    expect(code).not.toContain('SecureStore');
  });

  it('komentar kepala menjelaskan masa hidup state', () => {
    expect(raw).toMatch(/memori/);
    expect(raw).toMatch(/logout/);
  });
});
