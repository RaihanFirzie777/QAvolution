// src/store/scenarioApproval.ts
// Phase 9 task 32.1: langkah pembuatan halaman SC saat Setuju dan Lanjutkan.
//
// Urutan: validasi project, lalu pembuatan halaman SC lewat port createSc (cek judul dan create
// di dalamnya). Hanya bila halaman berhasil dibuat, pemanggil menyimpan scPage lalu menyetujui project.
// Modul ini tanpa React dan tanpa jaringan; jaringan masuk lewat createSc.

import type { ScSkeletonBlockReason, ScSkeletonInput, ScSkeletonOutcome } from '../services/confluencePublish';
import type { ScPageRef } from '../types/scenario';
import type { AppState } from '../types/workspace';
import { SCENARIO_MESSAGES, scenarioTestCasesForProject, validateReadyForApproval } from './scenario';

export type CreateScPage = (input: ScSkeletonInput) => Promise<ScSkeletonOutcome>;

/** config: project tidak ada atau bukan Draft. invalid: test case belum lengkap. busy: persetujuan lain berjalan. */
export type ApprovalBlockReason = 'config' | 'invalid' | 'busy' | ScSkeletonBlockReason;

export type ApprovalPageOutcome =
  | { ok: true; page: ScPageRef; /** Pesan gagal Jira (Requirement 99.1). SC Page tetap dibuat. */ jiraWarning?: string }
  | { ok: false; reason: ApprovalBlockReason; message: string };

/**
 * Membuat halaman SC untuk project Draft. Tidak mengubah state. Tidak ada halaman dibuat bila
 * hasilnya ok false (judul sudah ada, pencarian gagal, link folder kosong, atau create gagal).
 */
export async function createScPageForApproval(
  state: AppState,
  projectId: string,
  createSc: CreateScPage,
): Promise<ApprovalPageOutcome> {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return { ok: false, reason: 'config', message: SCENARIO_MESSAGES.projectNotFound };
  if (project.status !== 'Draft') return { ok: false, reason: 'config', message: SCENARIO_MESSAGES.badTransition };

  const ready = validateReadyForApproval(state, projectId);
  if (!ready.ok) return { ok: false, reason: 'invalid', message: ready.message };

  const out = await createSc({
    projectTitle: project.title,
    folderUrl: project.confluenceFolderUrl,
    testCases: scenarioTestCasesForProject(state, projectId),
    jiraTestKeys: project.jiraTestKeys,
  });
  if (!out.ok) return { ok: false, reason: out.reason, message: out.message };
  return { ok: true, page: { pageId: out.pageId, pageUrl: out.pageUrl } };
}
