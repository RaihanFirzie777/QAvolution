// Phase 8 task 12.2: tes store createImportedProject (Revisi R1).
// Project Draft dan test case hasil impor dibuat dalam satu perubahan state.
import fc from 'fast-check';
import { createImportedProject, IMPORT_MESSAGES, type ImportProjectInput } from '../scenarioImport';
import { createProject } from '../scenario';
import { createSeedData } from '../seed';
import type { ImportedCaseDraft } from '../../utils/scenarioImport';
import type { AppState } from '../../types/workspace';
import type { ScenarioTestCase } from '../../types/scenario';

const NOW = new Date('2025-03-10T08:00:00.000Z');
const SEED = { counter: 0, now: 1_700_000_000_000 };
const FOLDER = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=12345';

function baseState(): AppState {
  return createSeedData(NOW);
}

function formInput(overrides: Partial<ImportProjectInput> = {}): ImportProjectInput {
  return { title: 'Login Test', productId: 'brimo', confluenceFolderUrl: '', ...overrides };
}

function baseDraft(overrides: Partial<ImportedCaseDraft> = {}): ImportedCaseDraft {
  return {
    functionName: 'Login',
    name: 'Login berhasil',
    testData: 'username: user@test.com, password: pass123',
    steps: ['Buka aplikasi', 'Masuk menu login', 'Isi username'],
    expectedResult: 'Masuk ke beranda',
    ...overrides,
  };
}

/** Project baru: id yang tidak ada di state awal. */
function newProjectId(before: AppState, after: AppState): string {
  const beforeIds = new Set(before.projects.map((p) => p.id));
  const created = after.projects.filter((p) => !beforeIds.has(p.id));
  if (created.length !== 1) throw new Error(`expected one new project, got ${created.length}`);
  return created[0].id;
}

describe('createImportedProject: validasi form', () => {
  it('rejects a blank title and leaves state unchanged', () => {
    const base = baseState();
    const out = createImportedProject(base, formInput({ title: '   ' }), [baseDraft()], SEED);

    expect(out.result.ok).toBe(false);
    if (!out.result.ok) expect(out.result.errors.title).toBe('Judul project wajib diisi');
    expect(out.state).toBe(base);
  });

  it('rejects a product outside the catalog and leaves state unchanged', () => {
    const base = baseState();
    const out = createImportedProject(base, formInput({ productId: 'bukan-produk' }), [baseDraft()], SEED);

    expect(out.result.ok).toBe(false);
    if (!out.result.ok) expect(typeof out.result.errors.productId).toBe('string');
    expect(out.state).toBe(base);
  });

  it('rejects an invalid folder link and leaves state unchanged', () => {
    const base = baseState();
    const out = createImportedProject(
      base,
      formInput({ confluenceFolderUrl: 'http://evil.example.com/x' }),
      [baseDraft()],
      SEED,
    );

    expect(out.result.ok).toBe(false);
    if (!out.result.ok) expect(typeof out.result.errors.confluenceFolderUrl).toBe('string');
    expect(out.state).toBe(base);
  });
});

describe('createImportedProject: impor kosong bersifat atomik', () => {
  it('creates no project when the draft list is empty', () => {
    const base = baseState();
    const out = createImportedProject(base, formInput(), [], SEED);

    expect(out.result.ok).toBe(false);
    if (!out.result.ok) expect(out.result.errors.drafts).toBe(IMPORT_MESSAGES.emptyImport);
    expect(out.state).toBe(base);
    expect(out.state.projects).toHaveLength(base.projects.length);
    expect(out.state.scenarioTestCases).toHaveLength(base.scenarioTestCases.length);
  });
});

describe('createImportedProject: project Draft baru', () => {
  it('creates a Draft manual project with trimmed title and no FRD or TRD', () => {
    const base = baseState();
    const out = createImportedProject(base, formInput({ title: '  Login Test  ' }), [baseDraft()], SEED);

    expect(out.result.ok).toBe(true);
    const projectId = newProjectId(base, out.state);
    const project = out.state.projects.find((p) => p.id === projectId);
    expect(project).toMatchObject({
      title: 'Login Test',
      productId: 'brimo',
      status: 'Draft',
      mode: 'manual',
      source: 'import',
      frdText: null,
      trdText: null,
      confluenceFolderUrl: null,
    });
  });

  it('stores a valid folder link on the new project', () => {
    const base = baseState();
    const out = createImportedProject(base, formInput({ confluenceFolderUrl: FOLDER }), [baseDraft()], SEED);

    expect(out.result.ok).toBe(true);
    const project = out.state.projects.find((p) => p.id === newProjectId(base, out.state));
    expect(project?.confluenceFolderUrl).toBe(FOLDER);
  });

  it('keeps every existing project and test case unchanged', () => {
    const base = baseState();
    const out = createImportedProject(base, formInput(), [baseDraft({ sourceId: 'TC-1' })], SEED);

    expect(out.state.projects.slice(0, base.projects.length)).toEqual(base.projects);
    expect(out.state.scenarioTestCases.slice(0, base.scenarioTestCases.length)).toEqual(
      base.scenarioTestCases,
    );
  });

  it('returns the new project id and the imported count', () => {
    const base = baseState();
    const out = createImportedProject(base, formInput(), [baseDraft(), baseDraft({ name: 'Kedua' })], SEED);

    expect(out.result.ok).toBe(true);
    if (out.result.ok) {
      expect(out.result.value).toEqual({ projectId: newProjectId(base, out.state), imported: 2 });
    }
  });

  it('writes sourceId and scenarioType only when they have a value', () => {
    const base = baseState();
    const out = createImportedProject(
      base,
      formInput(),
      [baseDraft({ sourceId: 'TC-1', scenarioType: 'Abnormal' }), baseDraft({ name: 'Tanpa field' })],
      SEED,
    );

    const projectId = newProjectId(base, out.state);
    const [first, second] = out.state.scenarioTestCases.filter((tc) => tc.projectId === projectId);
    expect(first.sourceId).toBe('TC-1');
    expect(first.scenarioType).toBe('Abnormal');
    expect(second).not.toHaveProperty('sourceId');
    expect(second).not.toHaveProperty('scenarioType');
    expect(first).not.toHaveProperty('jiraKey');
  });
});

describe('Property 6 (versi R1): project baru memuat tepat hasil impor', () => {
  const nonBlank = fc.string({ minLength: 1, maxLength: 12 }).filter((s) => s.trim().length > 0);

  const draftArb: fc.Arbitrary<ImportedCaseDraft> = fc.record({
    functionName: nonBlank,
    name: nonBlank,
    testData: fc.string({ maxLength: 12 }),
    steps: fc.array(nonBlank, { minLength: 1, maxLength: 3 }),
    expectedResult: nonBlank,
    sourceId: fc.option(fc.string({ minLength: 1, maxLength: 8 }), { nil: undefined }),
    scenarioType: fc.option(fc.constantFrom('Normal' as const, 'Variasi' as const, 'Abnormal' as const), {
      nil: undefined,
    }),
  });

  const titleArb = fc.string({ minLength: 1, maxLength: 20 }).filter((s) => s.trim().length > 0);

  it('for m >= 1 drafts, creates one Draft project with m test cases ordered 1..m and unique ids', () => {
    fc.assert(
      fc.property(fc.array(draftArb, { minLength: 1, maxLength: 8 }), titleArb, (drafts, title) => {
        const base = baseState();
        const out = createImportedProject(base, formInput({ title }), drafts, SEED);
        expect(out.result.ok).toBe(true);
        if (!out.result.ok) return;

        const projectId = out.result.value.projectId;
        expect(out.state.projects).toHaveLength(base.projects.length + 1);
        const project = out.state.projects.find((p) => p.id === projectId);
        expect(project?.status).toBe('Draft');
        expect(project?.mode).toBe('manual');
        expect(project?.source).toBe('import');
        expect(project?.frdText).toBeNull();
        expect(project?.trdText).toBeNull();

        const created = out.state.scenarioTestCases.filter((tc) => tc.projectId === projectId);
        expect(created).toHaveLength(drafts.length);
        expect(created.map((tc) => tc.order)).toEqual(drafts.map((_, i) => i + 1));
        expect(new Set(created.map((tc) => tc.id)).size).toBe(drafts.length);
        expect(created.map((tc) => tc.name)).toEqual(drafts.map((d) => d.name));
        created.forEach((tc, i) => {
          expect(tc.sourceId).toBe(drafts[i].sourceId);
          expect(tc.scenarioType).toBe(drafts[i].scenarioType);
        });

        // Test case lama tidak berubah.
        expect(out.state.scenarioTestCases.filter((tc) => tc.projectId !== projectId)).toEqual(
          base.scenarioTestCases,
        );
      }),
      { numRuns: 100 },
    );
  });

  it('for m = 0, leaves state unchanged and creates no project', () => {
    fc.assert(
      fc.property(titleArb, (title) => {
        const base = baseState();
        const out = createImportedProject(base, formInput({ title }), [], SEED);
        expect(out.result.ok).toBe(false);
        expect(out.state).toBe(base);
      }),
      { numRuns: 50 },
    );
  });
});

describe('Property 10: sourceId dan scenarioType bertahan lewat serialisasi', () => {
  it('round-trips the imported test cases through JSON', () => {
    const base = baseState();
    const out = createImportedProject(
      base,
      formInput(),
      [
        baseDraft({ sourceId: 'TC-001', scenarioType: 'Normal' }),
        baseDraft({ sourceId: 'TC-002', scenarioType: 'Variasi' }),
        baseDraft({ scenarioType: 'Abnormal' }),
      ],
      SEED,
    );

    const restored = JSON.parse(JSON.stringify(out.state)) as AppState;
    const projectId = newProjectId(base, out.state);
    const original = out.state.scenarioTestCases.filter((tc) => tc.projectId === projectId);
    const roundTripped = restored.scenarioTestCases.filter((tc) => tc.projectId === projectId);

    expect(roundTripped).toEqual(original);
    const cases: ScenarioTestCase[] = roundTripped;
    expect(cases[0].sourceId).toBe('TC-001');
    expect(cases[1].scenarioType).toBe('Variasi');
    expect(cases[2].sourceId).toBeUndefined();
    expect(cases[2].scenarioType).toBe('Abnormal');
  });
});

describe('sumber project (source): impor dan form manual', () => {
  it('project dari form manual tidak menulis source, sehingga dibaca sebagai manual', () => {
    const base = baseState();
    const created = createProject(
      base,
      { title: 'Manual', productId: 'brimo', mode: 'manual', frdText: '', trdText: '', confluenceFolderUrl: '' },
      NOW,
      SEED,
    );

    expect(created.result.ok).toBe(true);
    if (!created.result.ok) return;
    expect(created.result.value).not.toHaveProperty('source');
  });

  it('project hasil impor membawa source import, dan project lama tetap tanpa source', () => {
    const base = baseState();
    const out = createImportedProject(base, formInput(), [baseDraft()], SEED);
    const projectId = newProjectId(base, out.state);

    expect(out.state.projects.find((p) => p.id === projectId)?.source).toBe('import');
    for (const p of base.projects) {
      expect(p).not.toHaveProperty('source');
    }
  });

  it('source import bertahan lewat JSON round trip', () => {
    const base = baseState();
    const out = createImportedProject(base, formInput(), [baseDraft()], SEED);
    const restored = JSON.parse(JSON.stringify(out.state)) as AppState;
    const projectId = newProjectId(base, out.state);

    expect(restored.projects.find((p) => p.id === projectId)?.source).toBe('import');
  });
});
