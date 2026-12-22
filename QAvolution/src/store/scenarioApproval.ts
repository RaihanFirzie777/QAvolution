// src/store/scenarioApproval.ts
// Phase 9 task 32.1 dan Phase 11 task 6.1: langkah halaman SC saat Setuju dan Lanjutkan.
//
// Dua jalur:
// - Project belum punya halaman SC di folder: sinkronisasi Jira, buat halaman SC (port createSc), lalu setujui.
//   Penolakan `duplicate` hanya untuk balapan create (Phase 11 Requirement 2.4).
// - Project tertaut (scShared) atau halaman berjudul sama sudah ada di folder: tanpa sinkronisasi Jira dan
//   tanpa membuat atau menulis halaman (Requirement 2.1). Key Jira Test diambil dari halaman, TC lokal
//   dibandingkan dengan halaman, dan bila ada selisih persetujuan menunggu pilihan user (Requirement 2.2, 2.3).
//
// Modul ini tanpa React dan tanpa jaringan langsung; jaringan masuk lewat port (createSc, find, read).

import { findExistingScPage, readScPage } from '../services/confluenceSync';
import { PUBLISH_MESSAGES } from '../services/confluencePublish';
import type {
  PublishDeps,
  ScSkeletonBlockReason,
  ScSkeletonInput,
  ScSkeletonOutcome,
} from '../services/confluencePublish';
import type { Project, ScPageRef } from '../types/scenario';
import type { AppState } from '../types/workspace';
import { diffContent, matchTestCases } from '../utils/sharedSync';
import type { Validated } from './mutations';
import {
  applyRemoteContent,
  linkProjectToExistingSc,
  SCENARIO_MESSAGES,
  scenarioTestCasesForProject,
  setProjectJiraScPagePatched,
  setProjectJiraTestKey,
  setProjectScPage,
  setSyncMarkers,
  validateReadyForApproval,
  type RemoteContentItem,
} from './scenario';
import { linkInputFromPage } from './scenarioLink';
import { testCasesWithoutJiraTest, type JiraSyncOutcome } from './scenarioJira';

export type CreateScPage = (input: ScSkeletonInput) => Promise<ScSkeletonOutcome>;

/** config: project tidak ada atau bukan Draft. invalid: test case belum lengkap. busy: persetujuan lain berjalan. */
export type ApprovalBlockReason = 'config' | 'invalid' | 'busy' | ScSkeletonBlockReason;

/**
 * Pilihan user saat TC lokal berbeda dengan halaman.
 * followRemote ("Ikuti Confluence"): isi TC lokal yang berpasangan diganti isi halaman.
 * keepLocal ("Tautkan tanpa mengubah TC"): isi TC tidak diubah, selisih ditandai dan tidak disinkronkan.
 */
export type ApprovalDecision = 'followRemote' | 'keepLocal';

/** Selisih TC lokal dengan halaman SC. Dasar dialog selisih di layar tinjauan. */
export type ApprovalReview = {
  /** Nomor sama tetapi nama Scenario berbeda. */
  nameDiffers: Array<{ tcId: string; order: number; localName: string; remoteName: string }>;
  /** TC lokal yang tidak ada di halaman ("Tidak ada di halaman", tidak dikirim). */
  localOnly: Array<{ tcId: string; order: number; name: string }>;
  /** TC di halaman yang tidak ada di aplikasi. Informasi saja, tidak ditambahkan. */
  remoteOnly: Array<{ position: number; testCaseNo: number | null; name: string }>;
};

/** Hasil createScPageForApproval. `existing: true` berarti halaman berjudul sama sudah ada dan tidak ada yang dibuat. */
export type CreateScPageOutcome =
  | { ok: true; page: ScPageRef; existing?: undefined }
  | { ok: true; page: ScPageRef; existing: true }
  | { ok: false; reason: ApprovalBlockReason; message: string };

/**
 * Hasil approveProjectWithSc.
 * - ok true: project disetujui. `linked: true` bila project memakai halaman yang sudah ada (tanpa membuat halaman).
 *   jiraWarning: pesan gagal Jira (Requirement 99.1); halaman tetap dibuat.
 * - needsReview: ada selisih TC dengan halaman. Tidak ada yang diubah dan project belum disetujui. Panggil ulang
 *   dengan `decision`.
 * - lainnya: ditolak, project tetap Draft.
 */
export type ApprovalPageOutcome =
  | { ok: true; page: ScPageRef; linked?: boolean; /** Pesan gagal Jira (Requirement 99.1). SC Page tetap dibuat. */ jiraWarning?: string }
  | { ok: false; reason: 'needsReview'; message: string; review: ApprovalReview }
  | { ok: false; reason: ApprovalBlockReason; message: string };

/**
 * Membuat halaman SC untuk project Draft. Tidak mengubah state. Tidak ada halaman dibuat bila hasilnya
 * ok false (pencarian gagal, link folder kosong, create gagal, atau balapan `duplicate`). Judul yang sudah
 * ada dikembalikan sebagai `existing: true` (jalur tertaut), bukan penolakan.
 */
export async function createScPageForApproval(
  state: AppState,
  projectId: string,
  createSc: CreateScPage,
): Promise<CreateScPageOutcome> {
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
  const page: ScPageRef = { pageId: out.pageId, pageUrl: out.pageUrl };
  return out.existing ? { ok: true, existing: true, page } : { ok: true, page };
}

export type ApprovalDeps = {
  /** Membaca state terbaru (dipanggil ulang setelah tiap perubahan dan permintaan jaringan). */
  getState: () => AppState;
  /** Menerapkan satu perubahan murni ke state dan menyimpannya (satu commit). */
  update: (reduce: (s: AppState) => AppState) => void;
  publishDeps: PublishDeps;
  /** Sinkronisasi Test Set dan Test Jira. Hanya dipanggil bila halaman akan dibuat. */
  syncJira: (projectId: string) => Promise<JiraSyncOutcome>;
  /** createScSkeleton. Hanya dipanggil bila halaman akan dibuat. */
  createSc: CreateScPage;
  /** Aksi store approveProject. */
  approve: (projectId: string) => Validated<Project>;
  /** Dapat diganti di tes. Bawaan: findExistingScPage dan readScPage. */
  find?: typeof findExistingScPage;
  read?: typeof readScPage;
};

const NOT_APPLIED_MESSAGE = 'Data masih dimuat';

function reviewOf(match: ReturnType<typeof matchTestCases>): ApprovalReview {
  return {
    nameDiffers: match.pairs
      .filter((p) => p.nameDiffers)
      .map((p) => ({
        tcId: p.local.id,
        order: p.local.order,
        localName: p.local.name,
        remoteName: p.remote.name,
      })),
    localOnly: match.localOnly.map((tc) => ({ tcId: tc.id, order: tc.order, name: tc.name })),
    remoteOnly: match.remoteOnly.map((r) => ({ position: r.position, testCaseNo: r.testCaseNo, name: r.name })),
  };
}

/** Pesan ringkas bagi pemanggil yang tidak menerjemahkan alasan `needsReview`. */
const NEEDS_REVIEW_MESSAGE = 'Daftar TC berbeda dengan halaman SC';

/**
 * Setuju dan Lanjutkan (Requirement 15 dan Phase 11 Requirement 2). Tidak pernah melempar.
 *
 * Project yang belum menemukan halamannya: sinkronisasi Jira, buat halaman, simpan scPage, setujui.
 * Project tertaut atau yang halamannya ketemu saat Approve: baca halaman, ambil key Jira Test, bandingkan TC.
 * Tanpa selisih langsung disetujui. Dengan selisih dan tanpa `decision`, hasilnya `needsReview` dan tidak ada
 * perubahan state, jaringan hanya membaca. Project yang ditautkan tidak pernah menulis ke halaman.
 */
export async function runProjectApproval(
  projectId: string,
  decision: ApprovalDecision | undefined,
  deps: ApprovalDeps,
): Promise<ApprovalPageOutcome> {
  try {
    const find = deps.find ?? findExistingScPage;
    const read = deps.read ?? readScPage;

    const start = deps.getState();
    const project = start.projects.find((p) => p.id === projectId);
    if (!project) return { ok: false, reason: 'config', message: SCENARIO_MESSAGES.projectNotFound };
    if (project.status !== 'Draft') return { ok: false, reason: 'config', message: SCENARIO_MESSAGES.badTransition };
    const ready = validateReadyForApproval(start, projectId);
    if (!ready.ok) return { ok: false, reason: 'invalid', message: ready.message };

    // 1. Tentukan halaman yang dipakai: tertaut, atau ditemukan saat Approve (Requirement 2.4).
    let page: ScPageRef | null = null;
    if (project.scShared === true && project.scPage) {
      page = project.scPage;
    } else {
      // Kegagalan pencarian (jaringan, tanpa PAT, folder kosong) tidak menghentikan di sini: alur lama
      // melaporkan alasan yang sama lewat createScSkeleton.
      const found = await find({ folderUrl: project.confluenceFolderUrl, projectTitle: project.title }, deps.publishDeps);
      if (found.ok && found.found) page = { pageId: found.pageId, pageUrl: found.pageUrl };
    }

    // 2. Halaman belum ada: alur lama (Jira, lalu buat halaman).
    let jiraWarning: string | undefined;
    if (page === null) {
      const jira = await deps.syncJira(projectId);
      const made = await createScPageForApproval(deps.getState(), projectId, deps.createSc);
      if (!made.ok) return made;
      if (made.existing !== true) {
        deps.update((s) => setProjectScPage(s, projectId, made.page));
        // SC Page dibangun dengan jiraTestKeys terbaru. Bila semua TC punya key, tandai sudah ter-update (Requirement 100.5).
        const tcs = scenarioTestCasesForProject(deps.getState(), projectId);
        const latest = deps.getState().projects.find((p) => p.id === projectId);
        if (tcs.length > 0 && testCasesWithoutJiraTest(tcs, latest?.jiraTestKeys).length === 0) {
          deps.update((s) => setProjectJiraScPagePatched(s, projectId));
        }
        const approved = deps.approve(projectId);
        if (!approved.ok) {
          const message = Object.values(approved.errors)[0] ?? SCENARIO_MESSAGES.badTransition;
          return { ok: false, reason: 'config', message };
        }
        return jira.status === 'failed' ? { ok: true, page: made.page, jiraWarning: jira.message } : { ok: true, page: made.page };
      }
      // Balapan: halaman muncul antara pencarian dan create. Pakai halaman itu (jalur tertaut).
      page = made.page;
      if (jira.status === 'failed') jiraWarning = jira.message;
    }

    // 3. Jalur tertaut: hanya membaca halaman. Tidak ada sinkronisasi Jira, create, atau penulisan ke halaman.
    const remote = await read({ pageId: page.pageId, folderUrl: project.confluenceFolderUrl }, deps.publishDeps);
    if (!remote.ok) return { ok: false, reason: 'searchFailed', message: remote.message };

    const state = deps.getState();
    const current = state.projects.find((p) => p.id === projectId);
    if (!current || current.status !== 'Draft') {
      return { ok: false, reason: 'config', message: SCENARIO_MESSAGES.badTransition };
    }
    const localTcs = scenarioTestCasesForProject(state, projectId);
    const match = matchTestCases(localTcs, remote.tcs);
    const nameDiffers = match.pairs.filter((p) => p.nameDiffers);
    const hasDiff = nameDiffers.length > 0 || match.localOnly.length > 0 || match.remoteOnly.length > 0;

    if (hasDiff && decision === undefined) {
      return { ok: false, reason: 'needsReview', message: NEEDS_REVIEW_MESSAGE, review: reviewOf(match) };
    }

    // 4. Tautkan (bila belum) dan ambil key Jira Test dari halaman, tanpa menimpa key lokal.
    const followRemote = hasDiff && decision === 'followRemote';
    const at = deps.publishDeps.now().toISOString();
    if (current.scShared === true) {
      const own = current.jiraTestKeys ?? {};
      for (const pair of match.pairs) {
        if (pair.nameDiffers && !followRemote) continue;
        const key = pair.remote.jiraKey?.trim() ?? '';
        if (key !== '' && (own[pair.local.id] ?? '').trim() === '') {
          deps.update((s) => setProjectJiraTestKey(s, projectId, pair.local.id, key));
        }
      }
    } else {
      const { input } = linkInputFromPage(localTcs, remote.tcs, page, at, { includeNameDiffers: followRemote });
      deps.update((s) => linkProjectToExistingSc(s, projectId, input));
    }
    const linked = deps.getState().projects.find((p) => p.id === projectId);
    if (!linked || linked.scShared !== true || linked.scPage?.pageId !== page.pageId) {
      return { ok: false, reason: 'config', message: NOT_APPLIED_MESSAGE };
    }
    // Halaman milik user lain: tandai sudah ter-update supaya tidak ada penulisan macro Jira ke halaman.
    deps.update((s) => setProjectJiraScPagePatched(s, projectId));

    // 5. Terapkan pilihan user dan catat TC yang tidak disinkronkan (Requirement 2.2, 2.3).
    let mismatchedTcIds: string[] = [];
    if (hasDiff && decision === 'followRemote') {
      const patches: RemoteContentItem[] = [];
      for (const pair of match.pairs) {
        const diff = diffContent(pair.local, pair.remote);
        if (diff.skipped) {
          // TC halaman tidak lengkap: isi lokal tidak ditimpa, jadi selisih nama tetap ditandai.
          if (pair.nameDiffers) mismatchedTcIds.push(pair.local.id);
        } else if (diff.changed.length > 0) {
          patches.push({ tcId: pair.local.id, patch: diff.patch });
        }
      }
      if (patches.length > 0) deps.update((s) => applyRemoteContent(s, projectId, patches));
    } else if (hasDiff) {
      mismatchedTcIds = nameDiffers.map((p) => p.local.id);
    }
    const missingTcIds = match.localOnly.map((tc) => tc.id);
    deps.update((s) => setSyncMarkers(s, projectId, { mismatchedTcIds, missingTcIds, lastSyncedAt: at }));

    // 6. Setujui.
    const approved = deps.approve(projectId);
    if (!approved.ok) {
      const message = Object.values(approved.errors)[0] ?? SCENARIO_MESSAGES.badTransition;
      return { ok: false, reason: 'config', message };
    }
    return { ok: true, page, linked: true, ...(jiraWarning !== undefined && { jiraWarning }) };
  } catch {
    return { ok: false, reason: 'config', message: PUBLISH_MESSAGES.unexpected };
  }
}
