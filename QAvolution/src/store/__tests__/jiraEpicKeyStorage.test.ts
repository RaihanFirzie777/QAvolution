// Phase 9 task 128.1: tes murni penyimpanan jiraEpicKey di project (Requirement 92.4).
// Tanpa render UI. Data lama tanpa field tetap valid.
import { createImportedProject, type ImportProjectInput } from '../scenarioImport';
import { createProject } from '../scenario';
import { createSeedData } from '../seed';
import type { ImportedCaseDraft } from '../../utils/scenarioImport';
import type { AppState } from '../../types/workspace';
import type { ProjectInput } from '../../types/scenario';

const NOW = new Date('2025-03-10T08:00:00.000Z');
const SEED = { counter: 0, now: 1_700_000_000_000 };
const EPIC = 'SQABRIMO26-8976';

function baseState(): AppState {
  return createSeedData(NOW);
}

function manualInput(overrides: Partial<ProjectInput> = {}): ProjectInput {
  return {
    title: 'Transfer BI-FAST',
    productId: 'brimo',
    mode: 'manual',
    frdText: '',
    trdText: '',
    confluenceFolderUrl: '',
    ...overrides,
  };
}

function formInput(overrides: Partial<ImportProjectInput> = {}): ImportProjectInput {
  return { title: 'Login Test', productId: 'brimo', confluenceFolderUrl: '', ...overrides };
}

const draft: ImportedCaseDraft = {
  functionName: 'Login',
  name: 'Login berhasil',
  testData: '',
  steps: ['Buka aplikasi'],
  expectedResult: 'Masuk ke beranda',
};

describe('createProject: jiraEpicKey', () => {
  it('menyimpan key epic ke field jiraEpicKey project baru', () => {
    const base = baseState();
    const out = createProject(base, manualInput({ jiraEpicKey: EPIC }), NOW, SEED);

    expect(out.result.ok).toBe(true);
    if (!out.result.ok) return;
    const projectId = out.result.value.id;
    expect(out.result.value.jiraEpicKey).toBe(EPIC);
    const stored = out.state.projects.find((p) => p.id === projectId);
    expect(stored?.jiraEpicKey).toBe(EPIC);
  });

  it('menghapus spasi di sekitar key sebelum disimpan', () => {
    const out = createProject(baseState(), manualInput({ jiraEpicKey: `  ${EPIC}  ` }), NOW, SEED);

    expect(out.result.ok).toBe(true);
    if (!out.result.ok) return;
    expect(out.result.value.jiraEpicKey).toBe(EPIC);
  });

  it('tidak menulis field jiraEpicKey bila input tidak memberinya (data lama tetap valid)', () => {
    const out = createProject(baseState(), manualInput(), NOW, SEED);

    expect(out.result.ok).toBe(true);
    if (!out.result.ok) return;
    expect('jiraEpicKey' in out.result.value).toBe(false);
  });

  it('menolak key yang tidak berformat PROJEK-ANGKA dan state tidak berubah', () => {
    const base = baseState();
    const out = createProject(base, manualInput({ jiraEpicKey: 'sqabrimo-1' }), NOW, SEED);

    expect(out.result.ok).toBe(false);
    expect(out.state).toBe(base);
    if (out.result.ok) return;
    expect(out.result.errors.jiraEpicKey).toBeDefined();
  });
});

describe('createImportedProject: jiraEpicKey', () => {
  it('meneruskan jiraEpicKey ke project hasil impor', () => {
    const base = baseState();
    const out = createImportedProject(base, formInput({ jiraEpicKey: EPIC }), [draft], SEED);

    expect(out.result.ok).toBe(true);
    const created = out.state.projects.filter((p) => !base.projects.some((b) => b.id === p.id));
    expect(created).toHaveLength(1);
    expect(created[0].jiraEpicKey).toBe(EPIC);
    expect(created[0].source).toBe('import');
  });

  it('project hasil impor tanpa key tidak memiliki field jiraEpicKey', () => {
    const base = baseState();
    const out = createImportedProject(base, formInput(), [draft], SEED);

    const created = out.state.projects.filter((p) => !base.projects.some((b) => b.id === p.id));
    expect(created).toHaveLength(1);
    expect('jiraEpicKey' in created[0]).toBe(false);
  });

  it('key yang bertahan lewat JSON round trip tetap sama', () => {
    const out = createImportedProject(baseState(), formInput({ jiraEpicKey: EPIC }), [draft], SEED);
    const restored = JSON.parse(JSON.stringify(out.state)) as AppState;
    const created = restored.projects.find((p) => p.jiraEpicKey === EPIC);

    expect(created?.jiraEpicKey).toBe(EPIC);
  });
});
