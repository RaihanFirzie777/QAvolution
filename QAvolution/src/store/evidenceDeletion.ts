// src/store/evidenceDeletion.ts
// Phase 11 task 16.1 (Requirement 10.1, 10.2, 10.4, 10.5, 10.7, asumsi A7): menghapus evidence yang sudah
// terkirim, juga dari halaman SC di Confluence.
//
// Berisi keputusan murni (boleh dihapus atau tidak), rencana nama berkas, pembersihan sentEvidenceIds, dan
// orkestrasi satu penghapusan lewat layanan deleteScEvidence. Tidak menyentuh berkas lokal, draft, atau Result TC:
// layar menghapus berkas dan entri draft hanya setelah hasil di sini ok:true (Requirement 10.7).
import {
  deleteScEvidence,
  type PublishDeps,
  type ScEvidenceDeleteInput,
  type ScEvidenceDeleteOutcome,
} from '../services/confluencePublish';
import type { Project, RunTestCaseResult } from '../types/scenario';
import type { AppState } from '../types/workspace';
import { attachmentPlan, existingNamesOf } from '../utils/confluenceBody';
import { scenarioTestCasesForProject } from './scenario';
import { buildRunResults } from './scenarioUpload';

export const EVIDENCE_DELETE_MESSAGES = {
  projectNotFound: 'Project tidak ditemukan',
  notDeletable: 'Evidence ini tidak bisa dihapus dari halaman SC',
  evidenceNotFound: 'Evidence tidak ditemukan di draft project',
  tcNotFound: 'Test case tidak ditemukan',
  loading: 'Data masih dimuat',
  unexpected: 'Evidence gagal dihapus dari Confluence',
} as const;

/**
 * Evidence terkirim yang boleh dihapus dari halaman SC: id ada di sentEvidenceIds, project punya halaman SC,
 * dan project belum Completed. Selain itu evidence terkirim tetap terkunci (perilaku lama).
 */
export function isDeletableSentEvidence(project: Project | undefined, evidenceId: string): boolean {
  if (!project || !project.scPage) return false;
  if (project.status === 'Completed') return false;
  return (project.sentEvidenceIds ?? []).includes(evidenceId);
}

/**
 * Id evidence terkirim yang tetap terkunci (tombol hapus disembunyikan): terkirim tetapi tidak boleh dihapus
 * dari halaman SC. Evidence yang belum terkirim tidak pernah terkunci.
 */
export function lockedSentEvidenceIds(project: Project | undefined): ReadonlySet<string> {
  return new Set((project?.sentEvidenceIds ?? []).filter((id) => !isDeletableSentEvidence(project, id)));
}

export type EvidenceDeletionPlan =
  | { ok: true; testCaseNo: number; filenames: string[]; evidenceIds: string[] }
  | { ok: false; reason: 'projectNotFound' | 'notDeletable' | 'tcNotFound' | 'evidenceNotFound'; message: string };

/**
 * Menyusun rencana penghapusan: nomor TC dan nama berkas lampiran milik evidence yang dipilih. Nama dihitung dari
 * draft project dengan attachmentPlan dan PN tester yang sama seperti saat unggah, sehingga hanya berkas milik
 * evidence itu yang disentuh (evidence user lain di TC yang sama tidak ikut). Fungsi murni.
 */
export function evidenceDeletionPlan(
  state: AppState,
  projectId: string,
  input: { tcId: string; evidenceIds: readonly string[] },
  testerPn: string | null | undefined,
): EvidenceDeletionPlan {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return { ok: false, reason: 'projectNotFound', message: EVIDENCE_DELETE_MESSAGES.projectNotFound };
  const ids = Array.from(new Set(input.evidenceIds));
  if (ids.length === 0 || !ids.every((id) => isDeletableSentEvidence(project, id))) {
    return { ok: false, reason: 'notDeletable', message: EVIDENCE_DELETE_MESSAGES.notDeletable };
  }
  const testCases = scenarioTestCasesForProject(state, projectId);
  const index = testCases.findIndex((tc) => tc.id === input.tcId);
  if (index < 0) return { ok: false, reason: 'tcNotFound', message: EVIDENCE_DELETE_MESSAGES.tcNotFound };
  const testCaseNo = index + 1;

  const draft: Record<string, RunTestCaseResult> = {};
  for (const r of project.draftResults ?? []) draft[r.scenarioTestCaseId] = r;
  const results = buildRunResults(testCases, draft);
  const plan = attachmentPlan({ results }, testerPn, existingNamesOf(project, results, testerPn)).filter(
    (p) => p.testCaseNo === testCaseNo,
  );
  const filenames: string[] = [];
  for (const id of ids) {
    const found = plan.find((p) => p.evidenceId === id);
    if (!found) return { ok: false, reason: 'evidenceNotFound', message: EVIDENCE_DELETE_MESSAGES.evidenceNotFound };
    // Nama yang tersimpan saat unggah dipakai lebih dulu; evidence terkirim lama memakai nama turunan rencana.
    const stored = project.sentFilenames?.[id];
    filenames.push(typeof stored === 'string' && stored !== '' ? stored : found.filename);
  }
  return { ok: true, testCaseNo, filenames, evidenceIds: ids };
}

/**
 * Mengeluarkan id dari sentEvidenceIds project. Fungsi murni: state masukan tidak diubah; state yang sama
 * dikembalikan bila tidak ada id yang keluar (atau project tidak ada). Draft dan Result tidak disentuh.
 */
export function removeSentEvidenceIds(state: AppState, projectId: string, evidenceIds: readonly string[]): AppState {
  const drop = new Set(evidenceIds);
  const project = state.projects.find((p) => p.id === projectId);
  const prior = project?.sentEvidenceIds;
  const names = project?.sentFilenames;
  const dropIds = !!prior && prior.some((id) => drop.has(id));
  const dropNames = !!names && Object.keys(names).some((id) => drop.has(id));
  if (!project || (!dropIds && !dropNames)) return state;
  const next: Project = { ...project };
  if (prior) next.sentEvidenceIds = prior.filter((id) => !drop.has(id));
  // Nama berkas ikut dibersihkan; objeknya tetap ada (walau kosong) agar project tetap memakai penamaan baru.
  if (names) next.sentFilenames = Object.fromEntries(Object.entries(names).filter(([id]) => !drop.has(id)));
  return {
    ...state,
    projects: state.projects.map((p) => (p.id === projectId ? next : p)),
  };
}

export type DeleteScEvidenceReason =
  | 'projectNotFound'
  | 'notDeletable'
  | 'tcNotFound'
  | 'evidenceNotFound'
  | 'loading'
  | 'config'
  | 'pageMissing'
  | 'searchFailed'
  | 'failed'
  /** Lampiran terhapus tetapi halaman tidak bisa ditulis ulang: dianggap gagal, evidence lokal dipertahankan. */
  | 'pageError';

export type DeleteScEvidenceOutcome =
  | { ok: true; testCaseNo: number; filenames: string[] }
  | { ok: false; reason: DeleteScEvidenceReason; message: string };

export type DeleteScEvidenceDeps = {
  /** Membaca state terbaru. */
  getState: () => AppState;
  publishDeps: PublishDeps;
  /** Dipanggil hanya setelah penghapusan di halaman sukses penuh; menerapkan removeSentEvidenceIds ke store. */
  onDeleted: (evidenceIds: string[]) => void;
  /** Dapat diganti di tes. Bawaan: deleteScEvidence layanan. */
  remove?: (input: ScEvidenceDeleteInput, deps: PublishDeps) => Promise<ScEvidenceDeleteOutcome>;
};

/**
 * Menghapus evidence terkirim dari halaman SC. Sukses penuh = ok:true tanpa pageError (lampiran yang sudah tidak ada
 * dihitung berhasil). Hanya pada sukses penuh `onDeleted` dipanggil dan ok:true dikembalikan; layar lalu menghapus
 * berkas lokal dan entri draft. Gagal apa pun (config, jaringan, izin, pageError, galat tak terduga) mengembalikan
 * ok:false tanpa mengubah state; mengulang aman. Tidak pernah throw.
 */
export async function deleteScEvidenceForProject(
  projectId: string,
  input: { tcId: string; evidenceIds: readonly string[] },
  testerPn: string | null | undefined,
  deps: DeleteScEvidenceDeps,
): Promise<DeleteScEvidenceOutcome> {
  try {
    const state = deps.getState();
    const plan = evidenceDeletionPlan(state, projectId, input, testerPn);
    if (!plan.ok) return { ok: false, reason: plan.reason, message: plan.message };
    const project = state.projects.find((p) => p.id === projectId);
    // Halaman SC dibuka lewat tautan halaman yang sama dengan pengiriman (layar memakai scPage.pageUrl).
    const folderUrl = project?.scPage?.pageUrl?.trim() || project?.confluenceFolderUrl?.trim() || null;
    const run = deps.remove ?? deleteScEvidence;
    const out = await run(
      {
        pageId: project?.scPage?.pageId ?? null,
        folderUrl,
        testCaseNo: plan.testCaseNo,
        testCases: scenarioTestCasesForProject(state, projectId),
        filenames: plan.filenames,
      },
      deps.publishDeps,
    );
    if (!out.ok) return { ok: false, reason: out.reason, message: out.message };
    if (out.pageError !== undefined) return { ok: false, reason: 'pageError', message: out.pageError };
    deps.onDeleted(plan.evidenceIds);
    return { ok: true, testCaseNo: plan.testCaseNo, filenames: plan.filenames };
  } catch {
    return { ok: false, reason: 'failed', message: EVIDENCE_DELETE_MESSAGES.unexpected };
  }
}
