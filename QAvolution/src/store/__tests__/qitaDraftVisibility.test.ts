// Phase 9 task 28.1: regresi project Qita yang disimpan ke Draft.
// Saat activeProductId = 'qita', project Draft harus tampil di ringkasan Workspace
// (workspaceSummary) dan di daftar Dashboard (projectsForResume), baik dari form
// project biasa maupun dari impor Generate, dan tetap ada setelah state disimpan
// lalu dibaca lagi (roundtrip penyimpanan).
import { PRODUCT_APPS } from '../../constants/config';
import { createEmptyState, deserialize, serialize } from '../../services/workspaceStorage';
import type { AppState } from '../../types/workspace';
import { setActiveProduct } from '../mutations';
import { createProject, projectsForResume } from '../scenario';
import { createImportedProject } from '../scenarioImport';
import { workspaceSummary } from '../workspaceSummary';

const NOW = new Date('2026-03-10T08:00:00.000Z');
const SEED = { counter: 0, now: NOW.getTime() };

function activeQita(): AppState {
  return setActiveProduct(createEmptyState(), 'qita');
}

describe('Qita: project Draft tampil saat Qita aktif (task 28.1)', () => {
  it("PRODUCT_APPS berisi id 'qita' yang dipakai form", () => {
    expect(PRODUCT_APPS.some((p) => p.id === 'qita')).toBe(true);
  });

  it('project manual Qita tersimpan Draft tampil di workspaceSummary dan projectsForResume', () => {
    const state = activeQita();
    const created = createProject(
      state,
      {
        title: 'Onboarding Qita',
        productId: state.activeProductId ?? '',
        mode: 'manual',
        frdText: '',
        trdText: '',
        confluenceFolderUrl: '',
      },
      NOW,
      SEED,
    );
    expect(created.result.ok).toBe(true);
    if (!created.result.ok) return;
    const id = created.result.value.id;

    const summary = workspaceSummary(created.state, 'qita');
    expect(summary.total).toBe(1);
    expect(summary.rows.map((r) => r.id)).toEqual([id]);

    expect(projectsForResume(created.state, 'qita').map((p) => p.id)).toEqual([id]);
  });

  it('project hasil impor Generate untuk Qita tampil di workspaceSummary dan projectsForResume', () => {
    const state = activeQita();
    const imported = createImportedProject(
      state,
      { title: 'Impor Qita', productId: 'qita', confluenceFolderUrl: '' },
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
    );
    expect(imported.result.ok).toBe(true);
    if (!imported.result.ok) return;
    const id = imported.result.value.projectId;

    expect(workspaceSummary(imported.state, 'qita').rows.map((r) => r.id)).toEqual([id]);
    expect(projectsForResume(imported.state, 'qita').map((p) => p.id)).toEqual([id]);
  });

  it('project Qita tetap tampil setelah state disimpan lalu dibaca lagi', () => {
    const state = activeQita();
    const created = createProject(
      state,
      { title: 'Qita tersimpan', productId: 'qita', mode: 'manual', frdText: '', trdText: '', confluenceFolderUrl: '' },
      NOW,
      SEED,
    );
    expect(created.result.ok).toBe(true);
    if (!created.result.ok) return;
    const id = created.result.value.id;

    const reloaded = deserialize(serialize(created.state));
    expect(reloaded).not.toBeNull();
    if (!reloaded) return;
    expect(reloaded.activeProductId).toBe('qita');
    expect(projectsForResume(reloaded, 'qita').map((p) => p.id)).toEqual([id]);
    expect(workspaceSummary(reloaded, 'qita').rows.map((r) => r.id)).toEqual([id]);
  });

  it('project Qita tidak muncul untuk produk lain', () => {
    const state = activeQita();
    const created = createProject(
      state,
      { title: 'Qita saja', productId: 'qita', mode: 'manual', frdText: '', trdText: '', confluenceFolderUrl: '' },
      NOW,
      SEED,
    );
    expect(created.result.ok).toBe(true);
    expect(workspaceSummary(created.state, 'brimo').total).toBe(0);
    expect(projectsForResume(created.state, 'brimo')).toEqual([]);
  });
});
