// Phase 8: store action Scenario_Generator (Revisi R1).
// Murni: hanya state transformation, tanpa side effect.

import type { ImportedCaseDraft } from '../utils/scenarioImport';
import type { IdSeed } from '../utils/ids';
import type { AppState } from '../types/workspace';
import type { Project, ScenarioTestCase } from '../types/scenario';
import { allIds, createProject, freshIds } from './scenario';
import type { Validated } from './mutations';

export type Out<T> = { state: AppState; result: Validated<T> };

export const IMPORT_MESSAGES = {
  emptyImport: 'Tidak ada test case yang dapat diimpor',
} as const;

/** Isian form Tombol_Generate yang sudah lolos validateImportForm. */
export interface ImportProjectInput {
  title: string;
  productId: string;
  confluenceFolderUrl?: string;
  /** Key epic Jira dari link yang sudah divalidasi layar (Phase 9 Requirement 92.4). */
  jiraEpicKey?: string;
  /** Key Jira Task yang sudah diperiksa layar (Phase 12 Requirement 48). */
  jiraTaskKey?: string;
  /** Judul issue Jira Task hasil pemeriksaan. */
  jiraTaskTitle?: string;
}

export interface ImportCreated {
  projectId: string;
  imported: number;
}

/**
 * Membuat Scenario_Project Draft baru beserta test case hasil impor, dalam satu perubahan state.
 *
 * - Form dicek lewat createProject (judul, produk, folder). Mode selalu `manual`,
 *   sehingga frdText dan trdText kosong (Requirement 2.7). `source` diisi `import`.
 * - Draft kosong menghasilkan error `emptyImport`. Project tidak dibuat.
 * - Setiap error menghasilkan state yang sama dengan input (atomik, Requirement 2.9).
 * - `order` berurutan 1..n mengikuti urutan draft (Requirement 8.6).
 * - ID test case dibuat dengan `freshIds` dan tidak bentrok dengan ID yang sudah ada.
 * - `sourceId` dan `scenarioType` hanya ditulis bila ada nilainya.
 * - Dedup `sourceId` sudah dilakukan mapper, dan project selalu baru, jadi tidak diulang di sini.
 *
 * Requirements: 2.2, 2.5, 2.6, 2.7, 2.9, 8.6, 8.7, 19.2, 19.3
 */
export function createImportedProject(
  state: AppState,
  input: ImportProjectInput,
  drafts: ImportedCaseDraft[],
  seed: IdSeed,
): Out<ImportCreated> {
  // Form project. createProject juga memvalidasi judul, produk, dan folder.
  const created = createProject(
    state,
    {
      title: input.title,
      productId: input.productId,
      mode: 'manual',
      frdText: '',
      trdText: '',
      confluenceFolderUrl: input.confluenceFolderUrl ?? '',
      ...(input.jiraEpicKey !== undefined && { jiraEpicKey: input.jiraEpicKey }),
      ...(input.jiraTaskKey !== undefined && { jiraTaskKey: input.jiraTaskKey }),
      ...(input.jiraTaskTitle !== undefined && { jiraTaskTitle: input.jiraTaskTitle }),
    },
    new Date(seed.now),
    seed,
  );
  if (!created.result.ok) {
    return { state, result: { ok: false, errors: created.result.errors } };
  }

  if (drafts.length === 0) {
    return { state, result: { ok: false, errors: { drafts: IMPORT_MESSAGES.emptyImport } } };
  }

  // Tandai asal impor. Project ini diganti dengan salinan yang punya source 'import'.
  const project: Project = { ...created.result.value, source: 'import' };
  const projectsWithSource = created.state.projects.map((p) => (p.id === project.id ? project : p));
  const newIds = freshIds(
    drafts.map(() => 'STC'),
    seed,
    allIds(created.state),
  );

  const newTestCases: ScenarioTestCase[] = drafts.map((draft, i) => ({
    id: newIds[i],
    projectId: project.id,
    order: i + 1,
    functionName: draft.functionName,
    name: draft.name,
    testData: draft.testData,
    steps: draft.steps,
    expectedResult: draft.expectedResult,
    ...(draft.sourceId !== undefined && { sourceId: draft.sourceId }),
    ...(draft.scenarioType !== undefined && { scenarioType: draft.scenarioType }),
  }));

  return {
    state: {
      ...created.state,
      projects: projectsWithSource,
      scenarioTestCases: [...created.state.scenarioTestCases, ...newTestCases],
    },
    result: { ok: true, value: { projectId: project.id, imported: newTestCases.length } },
  };
}
