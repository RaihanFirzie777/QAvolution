import fc from 'fast-check';
import { draftContinueStep } from '../draftSave';
import { createProject, projectsForResume } from '../scenario';
import { STATE_VERSION } from '../seed';
import type { Project, ProjectInput, ProjectStatus } from '../../types/scenario';
import type { AppState } from '../../types/workspace';

const EMPTY: AppState = {
  version: STATE_VERSION,
  activeProductId: null,
  requirements: [],
  testCases: [],
  evidence: [],
  activities: [],
  projects: [],
  scenarioTestCases: [],
  projectRuns: [],
  lastFolderUrlByProduct: {},
};
const NOW = new Date('2025-01-02T03:04:05.000Z');
const SEED = { counter: 0, now: 1735787045000 };

const textArb = fc.string({ minLength: 1, maxLength: 20 }).filter((s) => s.trim() !== '');
const inputArb = fc.record({
  title: textArb,
  productId: fc.constantFrom('brimo', 'qita'),
  mode: fc.constantFrom('manual' as const, 'ai' as const),
  frdText: textArb,
  trdText: fc.string({ maxLength: 20 }),
  confluenceFolderUrl: fc.constant(''),
});

const project = (status: ProjectStatus): Project =>
  ({ id: 'PRJ-1', title: 't', productId: 'brimo', mode: 'manual', frdText: null, trdText: null, confluenceFolderUrl: null, status, createdAt: NOW.toISOString() }) as Project;

describe('Property 21: Simpan ke Draft', () => {
  // Feature: phase9-workspace-defect-tracker, Property 21: Simpan ke Draft
  // **Validates: Requirements 9.10, 9.11, 9.12, 9.13**
  it('createProject yang berhasil selalu Draft, muncul di projectsForResume, dan bisa dilanjutkan ke editor', () => {
    fc.assert(
      fc.property(inputArb, (raw) => {
        const { state, result } = createProject(EMPTY, raw as unknown as ProjectInput, NOW, SEED);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.value.status).toBe('Draft');
        expect(projectsForResume(state, raw.productId).map((p) => p.id)).toContain(result.value.id);
        expect(draftContinueStep(result.value)).toBe('editor');
      }),
      { numRuns: 100 },
    );
  });
});

describe('draftContinueStep', () => {
  // Approved (Dalam proses) kini punya langkah 'run' (Phase 9 task 33.1): project yang sudah
  // disetujui dilanjutkan dari Workspace langsung ke testing. Completed tetap tanpa langkah
  // karena sudah selesai dan tidak punya tombol Lanjutkan.
  it('mengembalikan editor untuk Draft, run untuk Approved, dan null untuk Completed', () => {
    expect(draftContinueStep(project('Draft'))).toBe('editor');
    expect(draftContinueStep(project('Approved'))).toBe('run');
    expect(draftContinueStep(project('Completed'))).toBeNull();
  });
});
