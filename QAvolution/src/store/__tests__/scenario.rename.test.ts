// Phase 9 task 86.1: renameProject (Requirement 69) untuk project Draft.
import { createProject, renameProject, setProjectStatus, SCENARIO_MESSAGES } from '../scenario';
import { createSeedData } from '../seed';
import type { ProjectInput } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

const NOW = new Date('2025-03-10T08:00:00.000Z');
const SEED = { counter: 0, now: 1_700_000_000_000 };

function draftFixture(): { state: AppState; id: string } {
  const input: ProjectInput = {
    title: 'Login',
    productId: 'brimo',
    mode: 'manual',
    frdText: '',
    trdText: '',
    confluenceFolderUrl: '',
  };
  const out = createProject(createSeedData(NOW), input, NOW, SEED);
  if (!out.result.ok) throw new Error('fixture project failed');
  return { state: out.state, id: out.result.value.id };
}

describe('renameProject (Requirement 69)', () => {
  it('mengganti judul Draft dengan versi yang sudah di-trim dan tidak mengubah field lain', () => {
    const { state, id } = draftFixture();
    const before = state.projects.find((p) => p.id === id)!;
    const out = renameProject(state, id, '  Login ulang  ');
    expect(out.result.ok).toBe(true);
    const after = out.state.projects.find((p) => p.id === id)!;
    expect(after).toEqual({ ...before, title: 'Login ulang' });
    expect(after.status).toBe('Draft');
    expect(out.state.scenarioTestCases).toBe(state.scenarioTestCases);
    expect(out.state.activities).toBe(state.activities);
    expect(out.state.projectRuns).toBe(state.projectRuns);
  });

  it('judul kosong atau spasi saja ditolak dan state tidak berubah', () => {
    const { state, id } = draftFixture();
    for (const blank of ['', '   ']) {
      const out = renameProject(state, id, blank);
      expect(out.result).toEqual({ ok: false, errors: { title: SCENARIO_MESSAGES.titleBlank } });
      expect(out.state).toBe(state);
    }
  });

  it('judul yang sama dengan yang tersimpan mengembalikan state yang sama', () => {
    const { state, id } = draftFixture();
    const out = renameProject(state, id, '  Login ');
    expect(out.result.ok).toBe(true);
    expect(out.state).toBe(state);
  });

  it('project yang sudah Approved tidak bisa diganti namanya', () => {
    const { state, id } = draftFixture();
    const approved = setProjectStatus(state, id, 'Approved').state;
    const out = renameProject(approved, id, 'Baru');
    expect(out.result.ok).toBe(false);
    expect(out.state).toBe(approved);
  });

  it('id project yang tidak ada mengembalikan state yang sama', () => {
    const { state } = draftFixture();
    const out = renameProject(state, 'PRJ-TIDAK-ADA', 'Baru');
    expect(out.result).toEqual({ ok: false, errors: { projectId: SCENARIO_MESSAGES.projectNotFound } });
    expect(out.state).toBe(state);
  });
});
