// Field opsional Project.source: validateState menerima 'import', 'manual', dan data lama tanpa field.
import { createImportedProject } from '../../store/scenarioImport';
import { createProject } from '../../store/scenario';
import { createSeedData } from '../../store/seed';
import { serialize, deserialize, validateState } from '../workspaceStorage';
import type { AppState } from '../../types/workspace';

const NOW = new Date('2025-03-10T08:00:00.000Z');
const SEED = { counter: 0, now: 1_700_000_000_000 };

function importedState(): AppState {
  const base = createSeedData(NOW);
  return createImportedProject(
    base,
    { title: 'Impor', productId: 'brimo', confluenceFolderUrl: '' },
    [
      {
        functionName: 'Login',
        name: 'Login berhasil',
        testData: '',
        steps: ['Buka aplikasi'],
        expectedResult: 'Masuk',
      },
    ],
    SEED,
  ).state;
}

function withProjectField(state: AppState, mutate: (project: Record<string, unknown>) => void): unknown {
  const raw = JSON.parse(JSON.stringify(state)) as { projects: Record<string, unknown>[] };
  raw.projects.forEach(mutate);
  return raw;
}

describe('validateState: field source pada project', () => {
  it('accepts a state whose imported project has source import', () => {
    const state = importedState();
    expect(validateState(state)).toBe(true);
    expect(validateState(JSON.parse(serialize(state)))).toBe(true);
  });

  it('accepts a manual project that has no source field (data lama)', () => {
    const base = createSeedData(NOW);
    const created = createProject(
      base,
      { title: 'Manual', productId: 'brimo', mode: 'manual', frdText: '', trdText: '', confluenceFolderUrl: '' },
      NOW,
      SEED,
    );
    expect(created.result.ok).toBe(true);
    const raw = withProjectField(created.state, (p) => delete p.source);
    expect(validateState(raw)).toBe(true);
  });

  it('accepts source manual', () => {
    const raw = withProjectField(importedState(), (p) => {
      p.source = 'manual';
    });
    expect(validateState(raw)).toBe(true);
  });

  it('rejects an unknown source value', () => {
    const raw = withProjectField(importedState(), (p) => {
      p.source = 'overlay';
    });
    expect(validateState(raw)).toBe(false);
  });

  it('rejects a null source', () => {
    const raw = withProjectField(importedState(), (p) => {
      p.source = null;
    });
    expect(validateState(raw)).toBe(false);
  });

  it('keeps source import through deserialize and serialize', () => {
    const state = importedState();
    const restored = deserialize(serialize(state));
    expect(restored?.projects.find((p) => p.source === 'import')).toBeDefined();
    expect(restored?.version).toBe(2);
  });
});
