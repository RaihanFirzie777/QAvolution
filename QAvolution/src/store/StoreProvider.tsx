// src/store/StoreProvider.tsx
// React context for the Phase 3 workspace store.
//
// - Loads the persisted state once on mount via loadState (Req 2.5, 2.6, 11.1, 11.2).
// - dispatch(reduce) applies a pure change to the in-memory state and then
//   persists it with saveState (Req 2.4, 11.3, 11.7).
// - A failed save keeps the in-memory state and sets saveError; the next
//   successful save clears it (Req 11.6).
// - The storage handle defaults to AsyncStorage and can be injected for tests.
//
// The current state is mirrored in a ref so that consecutive dispatches in the
// same tick each build on the latest state instead of a stale render snapshot.
// Saves run through a promise chain so writes reach storage in dispatch order.

import type { IssueRow } from '../utils/defectIssueRow';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { IdSeed } from '../utils/ids';
import {
  archiveActivity,
  createTestCase as createTestCaseMutation,
  recordEvidence as recordEvidenceMutation,
  restoreActivity,
  setActiveProduct as setActiveProductMutation,
  type Validated,
} from './mutations';
import {
  applyJiraStatusesToGroups as applyJiraStatusesToGroupsMutation,
  deleteDefectGroup as deleteDefectGroupMutation,
  markDefectAttachment as markDefectAttachmentMutation,
  markDefectCreated as markDefectCreatedMutation,
  removeDefectByKey as removeDefectByKeyMutation,
  saveDefectGroup as saveDefectGroupMutation,
} from './defectGroups';
import type { DefectGroup } from '../utils/defectGroup';
import {
  clearSprintRange as clearSprintRangeMutation,
  setSprintRange as setSprintRangeMutation,
} from './sprintRange';
import { touchProject } from './projectActivity';
import {
  recordDefectActivity as recordDefectActivityMutation,
  type DefectActivityType,
} from './defectActivity';
import { deleteScenarioProject as deleteScenarioProjectCommand } from './deletion';
import { removeSeedRecords } from './seedCleanup';
import { createImportedProject, type ImportProjectInput } from './scenarioImport';
import type { ImportedCaseDraft } from '../utils/scenarioImport';
import {
  createProjectFromSharedPage as createProjectFromSharedPageCommand,
  type SharedImportResult,
  type SharedProjectInput,
} from './scenarioSharedImport';
import {
  addScenarioTestCase as addScenarioTestCaseCommand,
  confirmProjectRun,
  createProject as createProjectCommand,
  deleteScenarioTestCase as deleteScenarioTestCaseCommand,
  markProjectCompleted as markProjectCompletedCommand,
  recordProjectActivity,
  renameProject as renameProjectCommand,
  updateDraftInfo as updateDraftInfoCommand,
  type DraftInfoInput,
  recordTcSendDraft,
  applyRemoteContent as applyRemoteContentCommand,
  applyRemoteResults as applyRemoteResultsCommand,
  linkProjectToExistingSc as linkProjectToExistingScCommand,
  markSent as markSentCommand,
  recordSentResults as recordSentResultsCommand,
  resolveConflict as resolveConflictCommand,
  setSyncMarkers as setSyncMarkersCommand,
  type CollaboratorCacheExtra,
  type ConflictChoice,
  type LinkExistingScInput,
  type ProjectAction,
  type RemoteContentItem,
  type RemoteResultItem,
  type SyncMarkersInput,
  SCENARIO_MESSAGES,
  saveProjectDraft,
  scenarioTestCasesForProject,
  setProjectJiraScPagePatched,
  setProjectJiraTestKey,
  setProjectJiraTestSet,
  setProjectJiraTestSetLinked,
  setProjectJiraTask as setProjectJiraTaskCommand,
  type ProjectJiraTask,
  setProjectCollaborators as setProjectCollaboratorsCommand,
  setProjectShareCode as setProjectShareCodeCommand,
  setProjectStatus,
  setRunConfluence,
  previewRunFor,
  updateScenarioTestCase as updateScenarioTestCaseCommand,
  validateReadyForApproval,
} from './scenario';
import { CONFLUENCE_ALLOWED_HOST_SUFFIXES, DEVICE_LABELS, PRODUCT_APPS } from '../constants/config';
import { confluenceClient } from '../services/confluence';
import {
  createScSkeleton,
  updateScPageJiraMacros,
  PUBLISH_MESSAGES,
  publishRun as publishRunOrchestrator,
  retryPublish as retryPublishOrchestrator,
  sendTcEvidence as sendTcEvidenceOrchestrator,
  type PublishDeps,
  type PublishOutcome,
  type TcSendOutcome,
} from '../services/confluencePublish';
import { runProjectApproval, type ApprovalDecision, type ApprovalPageOutcome } from './scenarioApproval';
import { SHARE_MESSAGES, shareProjectLink, type ShareOutcome } from './scenarioShare';
import {
  recordSelfAsCollaborator,
  refreshProjectCollaborators,
  type CollabRefreshOutcome,
  type RecordSelfOutcome,
} from './collabSync';
import { fetchDisplayName } from '../services/profile';
import { linkExistingScForProject as linkExistingScForProjectCore, type LinkExistingScOutcome } from './scenarioLink';
import {
  deleteScEvidenceForProject,
  EVIDENCE_DELETE_MESSAGES,
  removeSentEvidenceIds,
  type DeleteScEvidenceOutcome,
} from './evidenceDeletion';
import { syncSharedProject as syncSharedProjectCore, writtenResultsOf, type SyncOutcome } from './sharedSyncEngine';
import {
  JIRA_SYNC_UNEXPECTED_MESSAGE,
  runJiraSyncUnlessShared,
  syncJiraTestsForProject,
  testCasesWithoutJiraTest,
  type JiraSyncOutcome,
  type JiraSyncResult,
} from './scenarioJira';
import { createJiraClient } from '../services/jiraClient';
import {
  generateSqaFromScPage as generateSqaFromScPageCore,
  SQA_RUN_KEYS,
  type SqaGenerateInput,
  type SqaGenerateResult,
} from '../services/sqaGenerate';
import type { JiraFetchFn } from '../services/jira';
import { existingNamesOf } from '../utils/confluenceBody';
import {
  scDocumentFromPage,
  scDocumentFromProject,
  scTitleFromPageTitle,
  type ScDocument,
} from '../utils/scDocument';
import { savedResultsOf } from './projectProgress';
import { jiraCredentials } from '../utils/jiraCredentials';
import { evidenceExists, evidenceFileSize } from '../services/evidenceFiles';
import { createEvidenceStorage } from '../services/evidenceStorage';
import { expoCacheDownloadPort, expoEvidenceFs, removeInCache, scPreviewDir } from '../services/expoAdapters';
import {
  createConfluenceAttachmentFetcher,
  type ConfluenceAttachmentFetcher,
} from '../services/confluenceAttachments';
import { readScPageWithEvidence } from '../services/confluenceSync';
import { expoPdfPort } from '../services/pdfAdapters';
import {
  SCX_ERROR_BUILD,
  exportFromLink,
  exportFromProject,
  type ExportOutcome,
  type ExportStep,
  type ScExportDeps,
} from '../services/scPdfExport';
import type { ScPdfLabels } from '../utils/scPdfHtml';
import { useI18n } from '../i18n/I18nProvider';
import { confluenceCredentials } from '../utils/confluenceCredentials';
import type { ConfluenceAuth } from '../types/confluence';
import type { Session } from '../types/session';
import { loadState, saveState, STATE_VERSION, type StorageLike } from '../services/workspaceStorage';
import type { AppState, Evidence, EvidenceInput, TestCase, TestCaseInput } from '../types/workspace';
import type {
  Project,
  ProjectCollaborator,
  ProjectInput,
  ProjectRun,
  RunResult,
  RunTestCaseResult,
  RunTester,
  ScenarioTestCase,
  ScenarioTestCaseInput,
} from '../types/scenario';

/** Indonesian message shown when a save fails (Req 11.6). */
export const SAVE_ERROR_MESSAGE = 'Data gagal disimpan.';

// Penghapusan file evidence. remove tidak pernah melempar dan hanya menghapus uri di folder evidence.
const defaultEvidenceStorage = createEvidenceStorage(expoEvidenceFs, () => '');

/**
 * Urutan hapus project: simpan state baru dulu, lalu hapus file evidence hanya bila simpan berhasil.
 * Resolve false tanpa memanggil removeEvidence bila simpan gagal (file tetap ada, data tersimpan
 * tidak menunjuk file yang hilang). Setiap uri dipanggil tepat sekali. removeEvidence yang
 * melempar tidak membatalkan hasil: error ditelan agar UI tidak terganggu.
 */
export async function saveThenRemoveEvidence(
  save: (next: AppState) => Promise<boolean>,
  removeEvidence: (uri: string) => Promise<void>,
  next: AppState,
  evidenceUris: readonly string[],
): Promise<boolean> {
  const saved = await save(next);
  if (!saved) return false;
  await Promise.all(
    evidenceUris.map((uri) =>
      Promise.resolve()
        .then(() => removeEvidence(uri))
        .catch(() => undefined),
    ),
  );
  return true;
}

export type StoreContextValue = {
  state: AppState;
  loading: boolean;
  saveError: string | null; // Indonesian message when a save fails (Req 11.6)
  dispatch: (reduce: (s: AppState) => AppState) => void; // applies, then persists
  setActiveProduct: (productId: string | null) => void;
  createTestCase: (productId: string, input: TestCaseInput) => Validated<TestCase>;
  recordEvidence: (testCaseId: string, input: EvidenceInput) => Validated<Evidence>;
  archive: (activityId: string) => void;
  restore: (activityId: string) => void;
  // Phase 4 scenario actions. `action` menentukan jenis entri Recent History (Req 26).
  createProject: (input: ProjectInput, action?: ProjectAction) => Validated<Project>;
  approveProject: (projectId: string) => Validated<Project>;
  addScenarioTestCase: (projectId: string, input: ScenarioTestCaseInput) => Validated<ScenarioTestCase>;
  updateScenarioTestCase: (testCaseId: string, input: ScenarioTestCaseInput) => Validated<ScenarioTestCase>;
  deleteScenarioTestCase: (testCaseId: string) => Validated<null>;
  deleteScenarioProject: (projectId: string) => Validated<{ evidenceUris: string[] }>;
  confirmRun: (
    projectId: string,
    results: RunTestCaseResult[],
    finishedAt: Date,
    tester: RunTester,
    folderUrl: string,
  ) => Validated<ProjectRun>;
  /** Menyimpan draft hasil TC project (Pass/Fail/Blocked dan evidence). Tidak mengubah status. */
  saveRunDraft: (projectId: string, results: RunTestCaseResult[]) => void;
  /** Tombol "Tandai selesai": Approved -> Completed. Satu-satunya jalan ke Completed. */
  markProjectCompleted: (projectId: string, tester: RunTester) => Validated<Project>;
  /** Mengganti nama project Draft (Req 69). Tidak mengubah status dan tidak menambah Recent History. */
  renameProject: (projectId: string, title: string) => Validated<Project>;
  /** Phase 13 Draft Redesign: nama, folder Confluence, Epic, dan Jira Task project Draft (Requirement 90). */
  updateDraftInfo: (projectId: string, input: DraftInfoInput) => Validated<Project>;
  /** Mencatat bahwa user membuka project (lastActivityAt), supaya naik di tabel project terbaru Dashboard. */
  openProject: (projectId: string) => void;
  // Phase 8 (Revisi R1): membuat project Draft beserta test case hasil impor dalam satu commit
  createProjectFromImport: (
    input: ImportProjectInput,
    drafts: ImportedCaseDraft[],
    action?: ProjectAction,
  ) => Validated<{ projectId: string; imported: number }>;
  /**
   * Phase 11 task 11.1: membuat project Approved dari halaman SC yang dibagikan (satu commit, satu entri Recent
   * History). Project dengan scPage.pageId yang sama tidak digandakan: hasilnya `existing: true`.
   */
  createProjectFromSharedPage: (input: SharedProjectInput) => SharedImportResult;
  // Phase 9: Rentang_Kustom sprint per produk (ISO YYYY-MM-DD)
  setSprintRange: (productId: string, start: string, end: string) => void;
  clearSprintRange: (productId: string) => void;
  // Phase 10 Part 3: Defect Tracker (Defect_Group)
  /** Upsert per id dengan updatedAt = sekarang. */
  saveDefectGroup: (group: DefectGroup) => void;
  /** true bila terhapus; false bila tidak ada, sudah punya tiket, atau data masih dimuat. */
  deleteDefectGroup: (groupId: string) => boolean;
  markDefectCreated: (groupId: string, defectId: string, jiraKey: string) => void;
  markDefectAttachment: (groupId: string, defectId: string, ok: boolean, note?: string) => void;
  applyJiraStatusesToGroups: (issues: readonly IssueRow[]) => void;
  /** Membuang catatan lokal defect ber-key itu dari semua kelompok (kelompok kosong ikut dibuang). */
  removeDefectByKey: (jiraKey: string) => void;
  /**
   * Requirement 44: satu entri Recent History pada produk aktif, satu commit.
   * Dilewati tanpa galat bila tidak ada produk aktif atau data masih dimuat.
   */
  recordDefectActivity: (type: DefectActivityType, description: string) => void;
  // Phase 4 Confluence actions (session comes from the caller)
  publishRun: (runId: string, session: Session) => Promise<PublishOutcome>;
  retryPublish: (runId: string, session: Session) => Promise<PublishOutcome>;
  // Phase 9 Requirement 15 (task 32.1): Setuju dan Lanjutkan membuat halaman SC lalu menyetujui project
  // Phase 11 task 6.1: project tertaut (atau yang halamannya ketemu saat Approve) tidak menjalankan Jira dan
  // tidak membuat halaman. Selisih TC dengan halaman memberi { ok: false, reason: 'needsReview', review }; panggil
  // ulang dengan decision ('followRemote' | 'keepLocal') setelah user memilih.
  approveProjectWithSc: (
    projectId: string,
    session: Session,
    decision?: ApprovalDecision,
  ) => Promise<ApprovalPageOutcome>;
  // Phase 9 Requirement 99.3: ulangi sinkronisasi Test Set dan Test Jira dari Continue testing
  syncJiraTestsForProjectNow: (projectId: string, session: Session) => Promise<JiraSyncResult>;
  // Phase 9 Requirement 15: kirim evidence per TC
  sendTcEvidence: (args: SendTcArgs, session: Session) => Promise<TcSendOutcome>;
  /**
   * Phase 11 task 16.1: menghapus evidence terkirim dari halaman SC (lampiran dan referensinya). Hanya untuk
   * evidence di sentEvidenceIds pada project ber-scPage yang belum Completed. ok:true (tanpa pageError) berarti
   * id sudah keluar dari sentEvidenceIds dan layar boleh menghapus berkas lokal dan entri draft. Gagal apa pun:
   * ok:false dan state tidak berubah. Tidak mengubah Result TC dan tidak menyentuh evidence user lain.
   */
  deleteScEvidence: (
    projectId: string,
    input: { tcId: string; evidenceIds: string[] },
    session: Session,
  ) => Promise<DeleteScEvidenceOutcome>;
  // Phase 11: project bersama. Tiap aksi satu commit; tidak berlaku untuk project Completed (kecuali tautan).
  /** Menautkan project ke halaman SC yang sudah ada (scPage, scShared, Base_Hasil, key Jira Test). */
  linkProjectToExistingSc: (projectId: string, input: LinkExistingScInput) => void;
  /**
   * Task 5.1: setelah project dibuat, cari halaman SC berjudul project di folder-nya dan tautkan bila ketemu.
   * Hanya membaca dari Confluence. Tidak pernah melempar; kegagalan, tanpa PAT, tanpa folder, atau halaman
   * tidak ketemu menghasilkan { status: 'skipped' } tanpa mengubah project. Tanpa PAT tidak ada panggilan jaringan.
   */
  linkExistingScForProject: (projectId: string, session: Session) => Promise<LinkExistingScOutcome>;
  /** Menerapkan hasil dari halaman ke draftResults dan Base_Hasil (hanya TC milik project). */
  applyRemoteResults: (projectId: string, items: RemoteResultItem[], at: string) => void;
  /** Menerapkan isi TC dari halaman (hanya functionName, name, testData, steps, expectedResult). */
  applyRemoteContent: (projectId: string, patches: RemoteContentItem[]) => void;
  /** Menyelesaikan satu bentrok hasil: 'remote' memakai nilai halaman, 'local' mempertahankan hasil lokal. */
  resolveSyncConflict: (
    projectId: string,
    tcId: string,
    choice: ConflictChoice,
    remoteValue: RunResult | null,
  ) => void;
  /** Memperbarui Base_Hasil dengan hasil yang berhasil dikirim ke Confluence. */
  markSentResults: (projectId: string, items: RemoteResultItem[]) => void;
  /** Menyimpan penanda sinkronisasi (mismatch, bentrok, tidak ada di halaman, waktu sinkronisasi). */
  setSyncMarkers: (projectId: string, markers: SyncMarkersInput) => void;
  /**
   * Task 7.1: membaca halaman SC project tertaut, menggabungkan hasil (tiga arah) dan isi, dan menerapkannya ke
   * store (lihat sharedSyncEngine). Hanya membaca dari Confluence. Tidak pernah melempar. Satu pembacaan sekaligus
   * per project: panggilan saat pembacaan berjalan mengembalikan promise yang sama.
   */
  syncSharedProject: (projectId: string, session: Session) => Promise<SyncOutcome>;
  // Phase 11 Part 2 task 20.1 (Requirement 12): kode pengaman link bagikan. Hanya untuk Pembuat.
  /** Menyimpan (atau membuang bila null) kode bagikan 6 digit di project. Hanya di HP Pembuat. */
  setProjectShareCode: (projectId: string, code: string | null) => void;
  /**
   * Phase 12 (Requirement 48): menyimpan Jira Task project yang sudah diperiksa (key huruf besar, judul dipangkas),
   * atau membuangnya bila null. Key tidak valid atau nilai yang sama tidak mengubah state.
   */
  setProjectJiraTask: (projectId: string, task: ProjectJiraTask | null) => void;
  /**
   * Menyiapkan link bagikan berkode `<link SC>#QAV<kode>.<PN>`. Kode dibuat sekali lalu dipakai ulang; hash
   * berbumbu dan info Pembuat ditulis ke properti `qav.share`, key Test Set dan Test ke `qav.meta`. `displayName`
   * (opsional) adalah nama Pembuat; bila undefined dan project belum punya kode, nama diambil dari BRIAM, dan bila
   * tidak tersedia dipakai PN. Project tertaut dan Draft ditolak tanpa jaringan. Tidak pernah melempar.
   */
  prepareShareLink: (projectId: string, session: Session, displayName?: string | null) => Promise<ShareOutcome>;
  /** "Buat kode baru": kode lama langsung tidak berlaku untuk import berikutnya; collaborator yang sudah bergabung tidak terpengaruh. */
  rotateShareLink: (projectId: string, session: Session, displayName?: string | null) => Promise<ShareOutcome>;
  // Phase 11 Part 2 task 21.1 (Requirement 13): daftar collaborator dan pengubah SC Page.
  /**
   * Menyimpan cache collaborator di project (`Project.collaborators`, `scLastEditor`, `scOtherEdits`). Menyimpan hanya
   * bila isinya berubah. `extra`: undefined = tidak diubah, null = dibuang.
   */
  setProjectCollaborators: (
    projectId: string,
    list: ProjectCollaborator[],
    at: string,
    extra?: CollaboratorCacheExtra,
  ) => void;
  /**
   * Mencatat user sendiri sebagai collaborator di halaman SC project (dipanggil setelah import berhasil). `displayName`
   * (opsional) adalah nama user; bila undefined nama diambil dari BRIAM, dan bila tidak tersedia dipakai PN. Tidak pernah
   * melempar dan tidak menggagalkan import.
   */
  registerSelfCollaborator: (
    projectId: string,
    session: Session,
    displayName?: string | null,
    asCreator?: boolean,
  ) => Promise<RecordSelfOutcome>;
  /**
   * Menyegarkan cache collaborator satu project dari halaman SC (satu pembacaan, tanpa polling penuh), untuk Detail
   * project milik Pembuat. Satu pembacaan sekaligus per project. Tidak pernah melempar.
   */
  refreshCollaborators: (projectId: string, session: Session) => Promise<CollabRefreshOutcome>;
  // Phase 11 Part 4 task 36.2 (Requirement 27): SQA Generate dari link SC_Page.
  /**
   * Membuat Epic, Test Set, dan Test Jira dari halaman SC, menulis Jira macro ke halaman, lalu key ke `qav.meta`
   * (lihat services/sqaGenerate.ts). Tidak membuat project dan tidak mengubah state. Satu proses sekaligus: panggilan
   * saat proses berjalan menghasilkan reason 'busy' tanpa request. Tidak pernah melempar.
   */
  generateSqaFromScPage: (input: SqaGenerateInput, session: Session) => Promise<SqaGenerateResult>;
  // Phase 12 task 40.1 (Requirement 31, 32): Versi_Lokal Preview SC Page.
  /**
   * ScDocument Versi_Lokal dari data lokal (lihat localScDocumentOf). Hanya membaca state. `sessionPn` adalah
   * session.personalNumber pemanggil, dipakai bila project belum punya run tersimpan. null bila project tidak ada
   * atau tanpa test case.
   */
  localScDocument: (projectId: string, sessionPn?: string | null) => ScDocument | null;
  // Phase 12 task 41.5 (Requirement 33.3, 33.10, 33.11): Versi_Confluence Preview SC Page.
  /**
   * Membaca SC_Page project (`scPage.pageId`, host dan PAT dari `scPage.pageUrl`) lalu membangun ScDocument
   * Versi_Confluence (lihat loadScPagePreviewOf). Hanya membaca; tidak menyimpan apa pun. Tanpa PAT tidak ada request.
   * Pemanggil wajib memanggil `fetcher.cleanup()` saat Layar_Preview ditutup. Tidak pernah melempar.
   */
  loadScPagePreview: (projectId: string, session: Session) => Promise<ScPagePreviewOutcome>;
  // Phase 12 task 44.9 (Requirement 38): Export PDF Mode_Project.
  /**
   * PDF SC Page project ke Cache_Export (lihat exportFromProject di services/scPdfExport.ts). ScDocument dari
   * localScDocument (PN cadangan `session.personalNumber`), deps ScExportDeps dengan expoPdfPort, label PDF dari i18n
   * (scPdfLabelsOf). Sesi dari pemanggil, dipakai deps publikasi (makePublishDeps) untuk percobaan PDF Confluence
   * dengan `project.scPage` (task 45.1). Hanya membaca state; tidak menyimpan apa pun. Project tidak ada atau tanpa test case menjadi
   * `scx.error.noProject`. Pemanggil membersihkan Cache_Export (clearExportCache). Tidak pernah melempar.
   */
  exportScPdfFromProject: (
    projectId: string,
    session: Session,
    onStep: (s: ExportStep) => void,
  ) => Promise<ExportOutcome>;
  // Phase 12 task 46.1 (Requirement 37): Export PDF Mode_Link.
  /**
   * PDF SC Page dari link halaman SC ke Cache_Export (lihat exportFromLink di services/scPdfExport.ts). Deps
   * ScExportDeps sama dengan exportScPdfFromProject; sesi dari pemanggil untuk deps publikasi (makePublishDeps).
   * Link sudah divalidasi pemanggil. Hanya membaca; tidak menyimpan apa pun. PAT kosong atau ditolak menjadi
   * `scx.error.pat`, galat baca `scx.error.read`, halaman tanpa TC `scx.error.notSc`. Pemanggil membersihkan
   * Cache_Export (clearExportCache). Tidak pernah melempar.
   */
  exportScPdfFromLink: (
    url: string,
    session: Session,
    onStep: (s: ExportStep) => void,
  ) => Promise<ExportOutcome>;
};

/** Kunci galat export bila project tidak ada atau tanpa test case (i18n/locales/scExport.ts). */
export const SCX_ERROR_NO_PROJECT = 'scx.error.noProject';

/** Label PDF_Lokal (ScPdfLabels) dari kunci i18n `scx.pdf.*`. Murni; `t` dari useI18n. */
export function scPdfLabelsOf(t: (key: string) => string): ScPdfLabels {
  return {
    product: t('scx.pdf.product'),
    status: t('scx.pdf.status'),
    tester: t('scx.pdf.tester'),
    exportedAt: t('scx.pdf.exportedAt'),
    summary: t('scx.pdf.summary'),
    pass: t('scx.pdf.pass'),
    fail: t('scx.pdf.fail'),
    blocked: t('scx.pdf.blocked'),
    notYet: t('scx.pdf.notYet'),
    total: t('scx.pdf.total'),
    no: t('scx.pdf.no'),
    functionName: t('scx.pdf.functionName'),
    scenario: t('scx.pdf.scenario'),
    testData: t('scx.pdf.testData'),
    steps: t('scx.pdf.steps'),
    expectedResult: t('scx.pdf.expectedResult'),
    result: t('scx.pdf.result'),
    screenCapture: t('scx.pdf.screenCapture'),
    imageFailed: t('scx.pdf.imageFailed'),
  };
}

/**
 * Inti exportScPdfFromProject: doc null (project tidak ada atau tanpa TC) menjadi `scx.error.noProject` tanpa
 * memanggil service; selain itu exportFromProject dengan Mode_Project (`linkUrl: null`) dan `scPage` project
 * (percobaan PDF Confluence; tanpa scPage menjadi PDF_Lokal `no_sc_page`). Galat tak terduga menjadi
 * `scx.error.build`. Tidak pernah melempar.
 */
export async function exportScPdfFromProjectOf(
  doc: ScDocument | null,
  deps: ScExportDeps,
  onStep: (s: ExportStep) => void,
  scPage?: Project['scPage'],
): Promise<ExportOutcome> {
  if (doc === null) return { ok: false, messageKey: SCX_ERROR_NO_PROJECT, retryable: false };
  try {
    // Task 45.1: project.scPage diteruskan untuk percobaan PDF Confluence; tanpa scPage menjadi no_sc_page.
    return await exportFromProject(
      scPage ? { doc, scPage: { pageId: scPage.pageId, pageUrl: scPage.pageUrl }, linkUrl: null } : { doc, linkUrl: null },
      deps,
      onStep,
    );
  } catch {
    return { ok: false, messageKey: SCX_ERROR_BUILD, retryable: true };
  }
}

/** Nama produk dari PRODUCT_APPS; id produk bila tidak ada di katalog; null bila id kosong. */
function productNameOf(productId: string): string | null {
  return PRODUCT_APPS.find((p) => p.id === productId)?.name ?? (productId || null);
}

export type ScPagePreviewFailReason = 'pat' | 'notSc' | 'read';

/**
 * Hasil loadScPagePreview. `message` adalah kunci i18n: `scp.noPat.body` (PAT belum tersimpan, tanpa request),
 * `scp.error.pat` (PAT ditolak), `scp.error.notSc`, atau `scp.error.read`.
 */
export type ScPagePreviewOutcome =
  | { ok: true; doc: ScDocument; fetcher: ConfluenceAttachmentFetcher }
  | { ok: false; reason: ScPagePreviewFailReason; message: string };

export type ScPagePreviewDeps = {
  publish: PublishDeps;
  /** Pengunduh lampiran untuk halaman yang terbaca. `auth` hanya diteruskan di memori. */
  makeFetcher: (a: { base: string; pageId: string; auth: ConfluenceAuth }) => ConfluenceAttachmentFetcher;
  now: Date;
};

/**
 * Inti loadScPagePreview (Requirement 33.3, 33.10, 33.11). readScPageWithEvidence dengan pageId project dan link
 * `scPage.pageUrl` (host dan autentikasi saja), lalu scDocumentFromPage dengan judul halaman tanpa "SC - " (cadangan
 * judul project), nama produk dan status project, dan PN null (tidak tercatat di halaman). Galat: PAT belum ada atau
 * ditolak menjadi `pat`; halaman tanpa TC menjadi `notSc`; project tanpa SC_Page dan galat baca lain menjadi `read`.
 * Tidak mengubah project. Tidak pernah melempar.
 */
export async function loadScPagePreviewOf(
  project: Project | undefined,
  deps: ScPagePreviewDeps,
): Promise<ScPagePreviewOutcome> {
  const fail = (reason: ScPagePreviewFailReason, message = `scp.error.${reason}`): ScPagePreviewOutcome => ({
    ok: false,
    reason,
    message,
  });
  try {
    const scPage = project?.scPage;
    const pageId = (scPage?.pageId ?? '').trim();
    if (!project || !scPage || pageId === '') return fail('read');
    const res = await readScPageWithEvidence({ link: scPage.pageUrl, pageId }, deps.publish);
    if (!res.ok) {
      if (res.reason === 'pat') {
        return fail('pat', res.message === PUBLISH_MESSAGES.patMissing ? 'scp.noPat.body' : 'scp.error.pat');
      }
      return fail('read');
    }
    if (res.tcs.length === 0) return fail('notSc');
    const doc = scDocumentFromPage(res.tcs, res.evidence, {
      title: scTitleFromPageTitle(res.title) || project.title,
      productName: productNameOf(project.productId),
      status: project.status,
      testerPn: null,
      exportedAt: deps.now.toISOString(),
    });
    return { ok: true, doc, fetcher: deps.makeFetcher({ base: res.base, pageId: res.pageId, auth: res.auth }) };
  } catch {
    return fail('read');
  }
}

/** Fetcher tanpa folder cache (pageId bukan angka atau cacheDirectory tidak ada): setiap gambar gagal dimuat. */
const NO_CACHE_FETCHER: ConfluenceAttachmentFetcher = {
  fetch: async () => ({ ok: false, kind: 'network' }),
  cleanup: async () => undefined,
};

/** Fetcher produksi Versi_Confluence: unduh ke Cache_Preview `cache/sc-preview/<pageId>/`, hapus hanya di dalam cache. */
function previewFetcherOf(a: { base: string; pageId: string; auth: ConfluenceAuth }): ConfluenceAttachmentFetcher {
  const dir = scPreviewDir(a.pageId);
  if (dir === null) return NO_CACHE_FETCHER;
  return createConfluenceAttachmentFetcher({
    base: a.base,
    pageId: a.pageId,
    auth: a.auth,
    allowedHostSuffixes: CONFLUENCE_ALLOWED_HOST_SUFFIXES,
    dir,
    port: expoCacheDownloadPort,
    removeDir: removeInCache,
  });
}

/**
 * Selector murni Versi_Lokal: test case project (scenarioTestCasesForProject), hasil tersimpan (savedResultsOf),
 * dan run pratinjau di memori (previewRunFor), seperti Detail Project. PN tester dari run tersimpan terbaru project,
 * dengan cadangan `sessionPn` (session.personalNumber); kosong menjadi null. Nama produk dari PRODUCT_APPS (id produk
 * bila tidak ada di katalog). null bila project tidak ada atau tanpa test case. Tidak mengubah state.
 */
export function localScDocumentOf(
  state: AppState,
  projectId: string,
  sessionPn: string | null | undefined,
  now: Date,
): ScDocument | null {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return null;
  const testCases = scenarioTestCasesForProject(state, projectId);
  if (testCases.length === 0) return null;

  let latest: ProjectRun | undefined;
  for (const run of state.projectRuns) if (run.projectId === projectId) latest = run;
  const runPn = (latest?.testerPersonalNumber ?? '').trim();
  const tester: RunTester = {
    personalNumber: runPn !== '' ? runPn : (sessionPn ?? '').trim(),
    displayName: runPn !== '' ? latest?.testerDisplayName ?? null : null,
  };
  const run = previewRunFor(project, testCases, savedResultsOf(state, projectId), tester, now);
  const testerPn = run.testerPersonalNumber.trim();
  const productName = productNameOf(project.productId);

  return scDocumentFromProject({
    project,
    testCases,
    run,
    productName,
    testerPn: testerPn !== '' ? testerPn : null,
    deviceLabels: DEVICE_LABELS,
    now,
  });
}

export type SendTcArgs = {
  projectId: string;
  results: RunTestCaseResult[];
  folderUrl: string;
  testCaseNos: number[];
  /**
   * false bila aksi ini sudah dicatat sebagai Update status (hasil disimpan dalam klik yang sama),
   * supaya satu klik tidak menghasilkan dua entri (Requirement 29.4). Default true.
   */
  logActivity?: boolean;
};

/** Dependensi publikasi dari store. Sesi dari pemanggil; kredensial dibaca dari penyimpanan aman. */
export function makePublishDeps(session: Session, save: PublishDeps['save']): PublishDeps {
  return {
    client: confluenceClient,
    allowedHostSuffixes: CONFLUENCE_ALLOWED_HOST_SUFFIXES,
    deviceLabels: DEVICE_LABELS,
    session: { tokenId: session.tokenId },
    loadToken: () => confluenceCredentials.load(session.personalNumber),
    onPatRejected: () => confluenceCredentials.markExpired(session.personalNumber),
    fileExists: evidenceExists,
    fileSize: evidenceFileSize,
    uploadRetries: 2,
    save,
    now: () => new Date(),
  };
}

export const PUBLISH_BUSY_MESSAGE = 'Sedang mengirim ke Confluence';
export const PUBLISH_RUN_NOT_FOUND_MESSAGE = 'Hasil testing tidak ditemukan';

const LOADING_RESULT = { ok: false, errors: { form: 'Data masih dimuat' } } as const;

/**
 * Mencatat interaksi user pada project (lastActivityAt) di state yang akan disimpan. Hanya dipanggil dari aksi yang
 * dimulai user; pembacaan berkala dan sinkronisasi latar tidak memakainya, supaya tidak menulis storage terus.
 */
function touched(next: AppState, projectId: string): AppState {
  return touchProject(next, projectId, new Date());
}

const EMPTY_STATE: AppState = {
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

const StoreContext = createContext<StoreContextValue | null>(null);

// Fetch global untuk klien Jira. Dibungkus agar sesuai dengan tipe JiraFetchFn (sama seperti komponen Jira).
const globalJiraFetch: JiraFetchFn = (url, init) => fetch(url, init);

type Props = {
  children?: React.ReactNode;
  /** Storage handle; defaults to AsyncStorage. Tests pass an in-memory fake. */
  storage?: StorageLike;
  /** Menghapus satu file evidence; default evidenceStorage.remove. Tests pass a fake. */
  removeEvidence?: (uri: string) => Promise<void>;
};

export function StoreProvider({
  children,
  storage = AsyncStorage,
  removeEvidence = defaultEvidenceStorage.remove,
}: Props) {
  const [state, setState] = useState<AppState>(EMPTY_STATE);
  const [loading, setLoading] = useState(true);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Phase 12 task 44.9: label PDF_Lokal mengikuti bahasa aktif saat export dimulai (StoreProvider di dalam I18nProvider).
  const { t } = useI18n();
  const tRef = useRef(t);
  tRef.current = t;

  const stateRef = useRef<AppState>(EMPTY_STATE);
  const loadingRef = useRef(true);
  const mountedRef = useRef(true);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const counterRef = useRef(0);
  const publishingRef = useRef<Set<string>>(new Set());
  const approvingRef = useRef<Set<string>>(new Set());
  const syncingJiraRef = useRef<Set<string>>(new Set());
  const syncingSharedRef = useRef<Map<string, Promise<SyncOutcome>>>(new Map());
  const refreshingCollabRef = useRef<Map<string, Promise<CollabRefreshOutcome>>>(new Map());
  const sharingRef = useRef<Set<string>>(new Set());
  const sqaGeneratingRef = useRef(false);
  const storageRef = useRef<StorageLike>(storage);
  storageRef.current = storage;
  const removeEvidenceRef = useRef(removeEvidence);
  removeEvidenceRef.current = removeEvidence;

  /** Saves `next` after earlier saves. Resolves true when the save succeeded, false when it failed. */
  const persist = useCallback((next: AppState): Promise<boolean> => {
    const target = storageRef.current;
    const saved = saveChainRef.current
      .then(() => saveState(target, next))
      .then(
        () => {
          if (mountedRef.current) setSaveError(null);
          return true;
        },
        () => {
          if (mountedRef.current) setSaveError(SAVE_ERROR_MESSAGE);
          return false;
        },
      );
    saveChainRef.current = saved.then(() => undefined);
    return saved;
  }, []);

  // Load once on mount. Seed copies saved by an earlier install are removed here,
  // and the result is saved only when something was removed (Req 19.5, 19.7).
  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    loadState(storageRef.current)
      .then(({ state: loaded }) => {
        if (cancelled) return;
        const cleaned = removeSeedRecords(loaded);
        stateRef.current = cleaned;
        setState(cleaned);
        if (cleaned !== loaded) void persist(cleaned);
      })
      .catch(() => {
        // loadState does not normally throw; keep the empty state if it does.
      })
      .finally(() => {
        if (cancelled) return;
        loadingRef.current = false;
        setLoading(false);
      });
    return () => {
      cancelled = true;
      mountedRef.current = false;
    };
  }, [persist]);

  /**
   * Applies `next` to memory and persists it. Resolves true when the save succeeded.
   * An unchanged state has nothing to save and resolves true.
   */
  const commit = useCallback(
    (next: AppState): Promise<boolean> => {
      if (next === stateRef.current) return Promise.resolve(true);
      stateRef.current = next;
      setState(next);
      return persist(next);
    },
    [persist],
  );

  const dispatch = useCallback(
    (reduce: (s: AppState) => AppState) => {
      // Changes before the load finishes would be overwritten by the loaded state.
      if (loadingRef.current) return;
      commit(reduce(stateRef.current));
    },
    [commit],
  );

  const takeSeed = useCallback((): IdSeed => ({ counter: counterRef.current, now: Date.now() }), []);

  const setActiveProduct = useCallback(
    (productId: string | null) => dispatch((s) => setActiveProductMutation(s, productId)),
    [dispatch],
  );

  const setSprintRange = useCallback(
    (productId: string, start: string, end: string) =>
      dispatch((s) => setSprintRangeMutation(s, productId, start, end)),
    [dispatch],
  );

  const clearSprintRange = useCallback(
    (productId: string) => dispatch((s) => clearSprintRangeMutation(s, productId)),
    [dispatch],
  );

  const saveDefectGroup = useCallback(
    (group: DefectGroup) => dispatch((s) => saveDefectGroupMutation(s, group, new Date().toISOString())),
    [dispatch],
  );
  const deleteDefectGroup = useCallback(
    (groupId: string): boolean => {
      if (loadingRef.current) return false;
      const next = deleteDefectGroupMutation(stateRef.current, groupId);
      if (next === stateRef.current) return false;
      commit(next);
      return true;
    },
    [commit],
  );
  const markDefectCreated = useCallback(
    (groupId: string, defectId: string, jiraKey: string) =>
      dispatch((s) => markDefectCreatedMutation(s, groupId, defectId, jiraKey, new Date().toISOString())),
    [dispatch],
  );
  const markDefectAttachment = useCallback(
    (groupId: string, defectId: string, ok: boolean, note?: string) =>
      dispatch((s) => markDefectAttachmentMutation(s, groupId, defectId, ok, note, new Date().toISOString())),
    [dispatch],
  );
  const applyJiraStatusesToGroups = useCallback(
    (issues: readonly IssueRow[]) => dispatch((s) => applyJiraStatusesToGroupsMutation(s, issues)),
    [dispatch],
  );
  const removeDefectByKey = useCallback(
    (jiraKey: string) => dispatch((s) => removeDefectByKeyMutation(s, jiraKey)),
    [dispatch],
  );
  const recordDefectActivity = useCallback(
    (type: DefectActivityType, description: string) => {
      if (loadingRef.current) return;
      const productId = stateRef.current.activeProductId;
      if (productId === null) return;
      counterRef.current += 1; // one Activity id
      commit(recordDefectActivityMutation(stateRef.current, productId, type, description, new Date(), takeSeed()));
    },
    [commit, takeSeed],
  );
  const createTestCase = useCallback(
    (productId: string, input: TestCaseInput): Validated<TestCase> => {
      if (loadingRef.current) return { ok: false, errors: { form: 'Data masih dimuat' } };
      const out = createTestCaseMutation(stateRef.current, productId, input, new Date(), takeSeed());
      if (out.result.ok) {
        counterRef.current += 2; // one Test_Case id + one Activity id
        commit(out.state);
      }
      return out.result;
    },
    [commit, takeSeed],
  );

  const recordEvidence = useCallback(
    (testCaseId: string, input: EvidenceInput): Validated<Evidence> => {
      if (loadingRef.current) return { ok: false, errors: { form: 'Data masih dimuat' } };
      const out = recordEvidenceMutation(stateRef.current, testCaseId, input, new Date(), takeSeed());
      if (out.result.ok) {
        counterRef.current += 2; // one Evidence id + one Activity id
        commit(out.state);
      }
      return out.result;
    },
    [commit, takeSeed],
  );

  const archive = useCallback(
    (activityId: string) => dispatch((s) => archiveActivity(s, activityId)),
    [dispatch],
  );

  const restore = useCallback(
    (activityId: string) => dispatch((s) => restoreActivity(s, activityId)),
    [dispatch],
  );

  /** Menambah satu entri Recent History lalu menyimpan state; satu commit untuk perubahan dan catatannya. */
  const commitWithActivity = useCallback(
    (next: AppState, project: Pick<Project, 'productId' | 'title'>, action: ProjectAction) => {
      counterRef.current += 1; // one Activity id
      commit(recordProjectActivity(next, project, action, new Date(), takeSeed()));
    },
    [commit, takeSeed],
  );

  const createProject = useCallback(
    (input: ProjectInput, action: ProjectAction = 'create'): Validated<Project> => {
      if (loadingRef.current) return LOADING_RESULT;
      const out = createProjectCommand(stateRef.current, input, new Date(), takeSeed());
      if (out.result.ok) {
        counterRef.current += 1; // one Project id
        commitWithActivity(out.state, out.result.value, action);
      }
      return out.result;
    },
    [commitWithActivity, takeSeed],
  );

  const approveProject = useCallback(
    (projectId: string): Validated<Project> => {
      if (loadingRef.current) return LOADING_RESULT;
      const ready = validateReadyForApproval(stateRef.current, projectId);
      if (!ready.ok) return { ok: false, errors: { form: ready.message } };
      const out = setProjectStatus(stateRef.current, projectId, 'Approved');
      if (out.result.ok) commitWithActivity(touched(out.state, projectId), out.result.value, 'approve');
      return out.result;
    },
    [commitWithActivity],
  );

  const addScenarioTestCase = useCallback(
    (projectId: string, input: ScenarioTestCaseInput): Validated<ScenarioTestCase> => {
      if (loadingRef.current) return LOADING_RESULT;
      const out = addScenarioTestCaseCommand(stateRef.current, projectId, input, takeSeed());
      if (out.result.ok) {
        counterRef.current += 1; // one test case id
        commit(touched(out.state, projectId));
      }
      return out.result;
    },
    [commit, takeSeed],
  );

  const updateScenarioTestCase = useCallback(
    (testCaseId: string, input: ScenarioTestCaseInput): Validated<ScenarioTestCase> => {
      if (loadingRef.current) return LOADING_RESULT;
      const out = updateScenarioTestCaseCommand(stateRef.current, testCaseId, input);
      if (out.result.ok) commit(touched(out.state, out.result.value.projectId));
      return out.result;
    },
    [commit],
  );

  const deleteScenarioTestCase = useCallback(
    (testCaseId: string): Validated<null> => {
      if (loadingRef.current) return LOADING_RESULT;
      // Project pemilik TC dibaca sebelum TC dihapus, karena hasil perintah tidak membawanya.
      const owner = stateRef.current.scenarioTestCases.find((t) => t.id === testCaseId)?.projectId;
      const out = deleteScenarioTestCaseCommand(stateRef.current, testCaseId);
      if (out.result.ok) commit(owner === undefined ? out.state : touched(out.state, owner));
      return out.result;
    },
    [commit],
  );

  const deleteScenarioProject = useCallback(
    (projectId: string): Validated<{ evidenceUris: string[] }> => {
      if (loadingRef.current) return LOADING_RESULT;
      const project = stateRef.current.projects.find((p) => p.id === projectId);
      const out = deleteScenarioProjectCommand(stateRef.current, projectId, expoEvidenceFs.documentDirectory);
      if (!out.result.ok || !project) return out.result;
      const { evidenceUris } = out.result.value;
      // Entri hapus dicatat di state yang sama dengan penghapusan, sehingga tersimpan bersama.
      const next = recordProjectActivity(out.state, project, 'delete', new Date(), takeSeed());
      counterRef.current += 1; // one Activity id
      // Evidence files go only after the new state is saved. A failed save keeps them,
      // so the saved data never points to a missing file. Each removal is fire-and-forget:
      // it cannot throw into the UI and does not block it.
      void saveThenRemoveEvidence(commit, (uri) => removeEvidenceRef.current(uri), next, evidenceUris);
      return out.result;
    },
    [commit, takeSeed],
  );

  const confirmRun = useCallback(
    (
      projectId: string,
      results: RunTestCaseResult[],
      finishedAt: Date,
      tester: RunTester,
      folderUrl: string,
    ): Validated<ProjectRun> => {
      if (loadingRef.current) return LOADING_RESULT;
      const out = confirmProjectRun(
        stateRef.current,
        projectId,
        results,
        finishedAt,
        new Date(),
        tester,
        folderUrl,
        takeSeed(),
      );
      if (out.result.ok) {
        counterRef.current += 2; // one run id + one Activity id
        commit(touched(out.state, projectId));
      }
      return out.result;
    },
    [commit, takeSeed],
  );

  const saveRunDraft = useCallback(
    (projectId: string, results: RunTestCaseResult[]) => {
      // Draft disimpan setiap status atau evidence berubah. Tidak ada id baru yang dibuat di sini.
      if (loadingRef.current) return;
      commit(touched(saveProjectDraft(stateRef.current, projectId, results), projectId));
    },
    [commit],
  );

  const markProjectCompleted = useCallback(
    (projectId: string, tester: RunTester): Validated<Project> => {
      if (loadingRef.current) return LOADING_RESULT;
      const out = markProjectCompletedCommand(stateRef.current, projectId, tester, new Date(), takeSeed());
      if (out.result.ok) {
        counterRef.current += 1; // one ProjectRun id, when a run is created (Activity id is added below)
        commitWithActivity(touched(out.state, projectId), out.result.value, 'complete');
      }
      return out.result;
    },
    [commitWithActivity, takeSeed],
  );

  // Mengganti nama project Draft. Hanya commit: tidak ada Activity baru, status tidak berubah.
  const renameProject = useCallback(
    (projectId: string, title: string): Validated<Project> => {
      if (loadingRef.current) return LOADING_RESULT;
      const out = renameProjectCommand(stateRef.current, projectId, title);
      if (out.result.ok) commit(touched(out.state, projectId));
      return out.result;
    },
    [commit],
  );

  // Phase 13 Draft Redesign (Requirement 90): nama dan info project Draft dalam satu commit, tanpa Activity baru.
  const updateDraftInfo = useCallback(
    (projectId: string, input: DraftInfoInput): Validated<Project> => {
      if (loadingRef.current) return LOADING_RESULT;
      const out = updateDraftInfoCommand(stateRef.current, projectId, input);
      if (out.result.ok && out.state !== stateRef.current) commit(touched(out.state, projectId));
      return out.result;
    },
    [commit],
  );

  // User membuka project (editor, run, review, atau detail). Satu commit kecil; di bawah ambang waktu tidak menyimpan.
  const openProject = useCallback(
    (projectId: string) => dispatch((s) => touchProject(s, projectId, new Date())),
    [dispatch],
  );

  const createProjectFromImport = useCallback(
    (
      input: ImportProjectInput,
      drafts: ImportedCaseDraft[],
      action: ProjectAction = 'create',
    ): Validated<{ projectId: string; imported: number }> => {
      if (loadingRef.current) return LOADING_RESULT;
      const out = createImportedProject(stateRef.current, input, drafts, takeSeed());
      if (out.result.ok) {
        counterRef.current += 1 + drafts.length; // one Project id + one id per test case
        const { projectId } = out.result.value;
        const project = out.state.projects.find((p) => p.id === projectId);
        if (project) commitWithActivity(out.state, project, action);
        else commit(out.state);
      }
      return out.result;
    },
    [commit, commitWithActivity, takeSeed],
  );

  const createProjectFromSharedPage = useCallback(
    (input: SharedProjectInput): SharedImportResult => {
      if (loadingRef.current) return { ok: false, reason: 'loading', message: LOADING_RESULT.errors.form };
      const out = createProjectFromSharedPageCommand(stateRef.current, input, new Date(), takeSeed());
      if (out.result.ok && !out.result.existing) {
        counterRef.current += 2 + input.tcs.length; // one Project id + one id per test case + one Activity id
        commit(out.state);
      }
      return out.result;
    },
    [commit, takeSeed],
  );

  /**
   * Runs one Confluence publish for a run. The in-flight guard keeps a double tap
   * from starting a second publish (and a second page). The session comes from the
   * caller; the BRIAM session is never read from storage here.
   */
  const runPublish = useCallback(
    async (
      runId: string,
      session: Session,
      orchestrator: typeof publishRunOrchestrator,
    ): Promise<PublishOutcome> => {
      const run = stateRef.current.projectRuns.find((r) => r.id === runId);
      if (!run) {
        return { confluence: { status: 'not_sent' }, message: PUBLISH_RUN_NOT_FOUND_MESSAGE };
      }
      if (publishingRef.current.has(runId)) {
        return { confluence: run.confluence, message: PUBLISH_BUSY_MESSAGE };
      }
      const project = stateRef.current.projects.find((p) => p.id === run.projectId);
      const testCases = stateRef.current.scenarioTestCases.filter((t) => t.projectId === run.projectId);
      const store = (c: PublishOutcome['confluence']) => commit(setRunConfluence(stateRef.current, runId, c));
      const deps = makePublishDeps(session, store);
      publishingRef.current.add(runId);
      try {
        const outcome = await orchestrator(
          {
            run,
            testCases,
            projectTitle: project?.title ?? '',
            folderUrl: project?.confluenceFolderUrl ?? null,
            scPage: project?.scPage ?? null,
            jiraTestKeys: project?.jiraTestKeys,
            // PN run tersimpan lebih dulu agar nama publish dan retry konsisten; run tanpa PN memakai PN sesi.
            testerPn: run.testerPersonalNumber || session.personalNumber,
            existingFilenames: existingNamesOf(
              project,
              run.results,
              run.testerPersonalNumber || session.personalNumber,
            ),
          },
          deps,
        );
        store(outcome.confluence);
        return outcome;
      } finally {
        publishingRef.current.delete(runId);
      }
    },
    [commit],
  );

  /**
   * Langkah Jira sebelum halaman SC dibuat (Phase 9 task 123.1, Requirement 93.6 sampai 93.8).
   * Tidak melempar dan tidak menghentikan pembuatan SC Page. Key disimpan begitu tiap langkah berhasil,
   * sehingga tekan ulang hanya mencoba TC yang belum punya key.
   */
  const syncJiraTests = useCallback(
    async (projectId: string, personalNumber: string): Promise<JiraSyncOutcome> => {
      const project = stateRef.current.projects.find((p) => p.id === projectId);
      if (!project) return { status: 'failed', message: SCENARIO_MESSAGES.projectNotFound };
      const client = createJiraClient(() => jiraCredentials.load(personalNumber), globalJiraFetch);
      try {
        // Tiap commit membaca stateRef.current yang sudah diperbarui commit sebelumnya (commit mengisi ref
        // secara sinkron), sehingga key Test Set dan key Test tidak saling menimpa.
        return await syncJiraTestsForProject(
          { project, testCases: scenarioTestCasesForProject(stateRef.current, projectId), now: new Date() },
          client,
          {
            onTestSetCreated: (key) => {
              void commit(setProjectJiraTestSet(stateRef.current, projectId, key));
            },
            onTestSetLinked: () => {
              void commit(setProjectJiraTestSetLinked(stateRef.current, projectId));
            },
            onTestCreated: (tcId, key) => {
              void commit(setProjectJiraTestKey(stateRef.current, projectId, tcId, key));
            },
          },
        );
      } catch {
        // Jalur Jira tidak boleh menggagalkan pembuatan SC Page (Requirement 93.8).
        return { status: 'failed', message: JIRA_SYNC_UNEXPECTED_MESSAGE };
      }
    },
    [commit],
  );

  /**
   * Requirement 100: setelah sinkronisasi Jira, tulis macro Test ke SC Page yang sudah ada. Membaca
   * stateRef.current setelah commit key terakhir. Tidak pernah melempar dan tidak mengubah hasil Jira;
   * kegagalan hanya menjadi scPageWarning. Penanda jiraScPagePatched diset bila semua TC punya key
   * dan halaman berhasil diperiksa atau diperbarui.
   */
  const patchScPageAfterSync = useCallback(
    async (projectId: string, session: Session): Promise<{ scPageUpdated?: boolean; scPageWarning?: string }> => {
      try {
        const project = stateRef.current.projects.find((p) => p.id === projectId);
        const pageId = project?.scPage?.pageId;
        if (!project || !pageId) return {};
        const testCases = scenarioTestCasesForProject(stateRef.current, projectId);
        const keys = project.jiraTestKeys ?? {};
        if (!testCases.some((tc) => (keys[tc.id] ?? '').trim() !== '')) return {};
        const out = await updateScPageJiraMacros(
          {
            folderUrl: project.confluenceFolderUrl,
            pageId,
            testCaseIds: testCases.map((tc) => tc.id),
            jiraTestKeys: keys,
          },
          makePublishDeps(session, () => undefined),
        );
        if (!out.ok) return { scPageWarning: out.message };
        if (out.pageError !== undefined) return { scPageWarning: out.pageError };
        if (testCasesWithoutJiraTest(testCases, keys).length === 0) {
          commit(setProjectJiraScPagePatched(stateRef.current, projectId));
        }
        if (out.missing.length > 0) {
          const list = out.missing.map((n) => `TC${String(n).padStart(2, '0')}`).join(', ');
          return { scPageUpdated: out.changed, scPageWarning: `${list} tidak ditemukan di SC Page` };
        }
        return { scPageUpdated: out.changed };
      } catch {
        return { scPageWarning: PUBLISH_MESSAGES.unexpected };
      }
    },
    [commit],
  );

  /** Sinkronisasi Jira yang sama dengan saat SC Page dibuat, dipakai tombol di Continue testing (Requirement 99.3). */
  const syncJiraTestsForProjectNow = useCallback(
    async (projectId: string, session: Session): Promise<JiraSyncResult> => {
      return runJiraSyncUnlessShared(stateRef.current.projects.find((p) => p.id === projectId), async () => {
        if (syncingJiraRef.current.has(projectId)) {
          return { status: 'failed', message: 'Sinkronisasi Jira sedang berjalan' };
        }
        syncingJiraRef.current.add(projectId);
        try {
          const jira = await syncJiraTests(projectId, session.personalNumber);
          const scPage = await patchScPageAfterSync(projectId, session);
          return { ...jira, ...scPage };
        } finally {
          syncingJiraRef.current.delete(projectId);
        }
      });
    },
    [syncJiraTests, patchScPageAfterSync],
  );

  /**
   * Setuju dan Lanjutkan (Requirement 15, task 32.1). Urutannya: sinkronisasi Test Set dan Test Jira
   * (bila link epic ada), buat halaman SC dengan semua TC NOT RUN (judul dicek di dalamnya), simpan
   * pageId dan url di project, lalu setujui project. Bila halaman tidak dibuat, project tetap Draft.
   * Project tertaut, atau yang halamannya ketemu saat Approve, melewati Jira dan pembuatan halaman
   * (Phase 11 task 6.1, lihat runProjectApproval). Project yang sedang disetujui tidak bisa diproses dua kali.
   */
  const approveProjectWithSc = useCallback(
    async (projectId: string, session: Session, decision?: ApprovalDecision): Promise<ApprovalPageOutcome> => {
      if (approvingRef.current.has(projectId)) {
        return { ok: false, reason: 'busy', message: 'Persetujuan sedang berjalan' };
      }
      approvingRef.current.add(projectId);
      try {
        const publishDeps = makePublishDeps(session, () => undefined);
        return await runProjectApproval(projectId, decision, {
          getState: () => stateRef.current,
          // commit mengisi stateRef.current secara sinkron, sehingga perubahan berurutan saling membangun.
          update: (reduce) => {
            void commit(reduce(stateRef.current));
          },
          publishDeps,
          syncJira: (id) => syncJiraTests(id, session.personalNumber),
          createSc: (input) => createScSkeleton(input, publishDeps),
          approve: approveProject,
        });
      } finally {
        approvingRef.current.delete(projectId);
      }
    },
    [approveProject, commit, syncJiraTests],
  );

  /** Mengirim evidence TC yang dipilih ke halaman SC yang sudah ada. Tidak mengubah state run. */
  const sendTcEvidence = useCallback((args: SendTcArgs, session: Session): Promise<TcSendOutcome> => {
    const project = stateRef.current.projects.find((p) => p.id === args.projectId);
    if (!project) {
      return Promise.resolve({ ok: false, reason: 'config', message: SCENARIO_MESSAGES.projectNotFound });
    }
    // Project tanpa halaman SC (belum disetujui, atau data lama) tidak boleh membuat halaman. Tidak ada panggilan jaringan.
    if (!project.scPage) {
      return Promise.resolve({ ok: false, reason: 'pageMissing', message: PUBLISH_MESSAGES.scPageMissing });
    }
    const sentTestCases = scenarioTestCasesForProject(stateRef.current, args.projectId);
    // Nama berkas evidence terkirim saat pengiriman dimulai: dipakai rencana unggah dan pencatatan, satu sumber nama.
    const existingFilenames = existingNamesOf(project, args.results, session.personalNumber);
    return sendTcEvidenceOrchestrator(
      {
        results: args.results,
        // Evidence yang sudah terkirim tidak diunggah ulang (Requirement 9.3).
        sentEvidenceIds: project.sentEvidenceIds ?? [],
        existingFilenames,
        testCases: sentTestCases,
        projectTitle: project.title,
        folderUrl: args.folderUrl,
        pageId: project.scPage.pageId,
        testCaseNos: args.testCaseNos,
        testerPn: session.personalNumber,
      },
      makePublishDeps(session, () => undefined),
    ).then((out) => {
      // Dicatat setelah pengiriman berhasil. Pengiriman gagal atau section yang hilang tidak mencatat.
      // Entri Recent History hanya ditambah bila ada TC yang terkirim (draft ikut berubah).
      if (!loadingRef.current) {
        const drafted = recordTcSendDraft(
          stateRef.current,
          args.projectId,
          args.results,
          out,
          session.personalNumber,
          existingFilenames,
        );
        if (drafted !== stateRef.current) {
          const stamped = touched(drafted, args.projectId);
          if (args.logActivity === false) commit(stamped);
          else commitWithActivity(stamped, project, 'send');
        }
        // Phase 11: hasil yang benar-benar ditulis ke halaman menjadi Base_Hasil project tertaut.
        const written = writtenResultsOf(args.results, sentTestCases, out);
        if (written.length > 0 && stateRef.current.projects.find((p) => p.id === args.projectId)?.scShared === true) {
          commit(markSentCommand(stateRef.current, args.projectId, written));
        } else if (written.length > 0) {
          // Project non-tertaut tidak punya Base_Hasil: status terkirim terakhir dicatat di sentResults (Requirement 9.2).
          commit(recordSentResultsCommand(stateRef.current, args.projectId, written));
        }
      }
      return out;
    });
  }, [commit, commitWithActivity]);

  const deleteScEvidence = useCallback(
    (
      projectId: string,
      input: { tcId: string; evidenceIds: string[] },
      session: Session,
    ): Promise<DeleteScEvidenceOutcome> => {
      if (loadingRef.current) {
        return Promise.resolve({ ok: false, reason: 'loading', message: EVIDENCE_DELETE_MESSAGES.loading });
      }
      return deleteScEvidenceForProject(projectId, input, session.personalNumber, {
        getState: () => stateRef.current,
        publishDeps: makePublishDeps(session, () => undefined),
        onDeleted: (ids) => dispatch((s) => removeSentEvidenceIds(s, projectId, ids)),
      });
    },
    [dispatch],
  );

  // Phase 11: aksi project bersama. dispatch membaca stateRef.current, mengabaikan panggilan saat data
  // masih dimuat, dan commit satu kali (tanpa simpan bila state tidak berubah).
  const linkProjectToExistingSc = useCallback(
    (projectId: string, input: LinkExistingScInput) =>
      dispatch((s) => linkProjectToExistingScCommand(s, projectId, input)),
    [dispatch],
  );
  const linkExistingScForProject = useCallback(
    (projectId: string, session: Session): Promise<LinkExistingScOutcome> =>
      linkExistingScForProjectCore(projectId, {
        getState: () => stateRef.current,
        link: linkProjectToExistingSc,
        publishDeps: makePublishDeps(session, () => undefined),
      }),
    [linkProjectToExistingSc],
  );
  const applyRemoteResults = useCallback(
    (projectId: string, items: RemoteResultItem[], at: string) =>
      dispatch((s) => applyRemoteResultsCommand(s, projectId, items, at)),
    [dispatch],
  );
  const applyRemoteContent = useCallback(
    (projectId: string, patches: RemoteContentItem[]) =>
      dispatch((s) => applyRemoteContentCommand(s, projectId, patches)),
    [dispatch],
  );
  const resolveSyncConflict = useCallback(
    (projectId: string, tcId: string, choice: ConflictChoice, remoteValue: RunResult | null) =>
      // Pilihan user menyelesaikan konflik: interaksi user, jadi stempel ikut dicatat (berbeda dari pembacaan berkala).
      dispatch((s) => touched(resolveConflictCommand(s, projectId, tcId, choice, remoteValue), projectId)),
    [dispatch],
  );
  const markSentResults = useCallback(
    (projectId: string, items: RemoteResultItem[]) => dispatch((s) => markSentCommand(s, projectId, items)),
    [dispatch],
  );
  const setSyncMarkers = useCallback(
    (projectId: string, markers: SyncMarkersInput) =>
      dispatch((s) => setSyncMarkersCommand(s, projectId, markers)),
    [dispatch],
  );

  // Phase 11 Part 2 task 21.1: cache collaborator. setProjectCollaboratorsCommand mengembalikan state yang sama bila
  // isinya tidak berubah, sehingga commit tidak menyimpan ulang (pembacaan berkala tidak menulis tiap 30 detik).
  const setProjectCollaborators = useCallback(
    (projectId: string, list: ProjectCollaborator[], at: string, extra?: CollaboratorCacheExtra) =>
      dispatch((s) => setProjectCollaboratorsCommand(s, projectId, list, at, extra)),
    [dispatch],
  );

  /** User saat ini untuk pencatatan collaborator; nama diambil dari BRIAM hanya saat dibutuhkan. */
  const collabSelfOf = useCallback(
    (session: Session) => ({
      pn: session.personalNumber,
      resolveName: () => fetchDisplayName(session.tokenId),
    }),
    [],
  );

  const syncSharedProject = useCallback(
    (projectId: string, session: Session): Promise<SyncOutcome> => {
      const running = syncingSharedRef.current.get(projectId);
      if (running) return running;
      const flight = syncSharedProjectCore(projectId, {
        getState: () => stateRef.current,
        publishDeps: makePublishDeps(session, () => undefined),
        applyRemoteResults,
        applyRemoteContent,
        setSyncMarkers,
        setCollaborators: setProjectCollaborators,
        self: collabSelfOf(session),
      }).finally(() => {
        syncingSharedRef.current.delete(projectId);
      });
      syncingSharedRef.current.set(projectId, flight);
      return flight;
    },
    [applyRemoteResults, applyRemoteContent, setSyncMarkers, setProjectCollaborators, collabSelfOf],
  );

  const refreshCollaborators = useCallback(
    (projectId: string, session: Session): Promise<CollabRefreshOutcome> => {
      const running = refreshingCollabRef.current.get(projectId);
      if (running) return running;
      const flight = refreshProjectCollaborators(projectId, {
        getState: () => stateRef.current,
        publishDeps: makePublishDeps(session, () => undefined),
        setCollaborators: setProjectCollaborators,
        self: collabSelfOf(session),
      }).finally(() => {
        refreshingCollabRef.current.delete(projectId);
      });
      refreshingCollabRef.current.set(projectId, flight);
      return flight;
    },
    [setProjectCollaborators, collabSelfOf],
  );

  const registerSelfCollaborator = useCallback(
    async (
      projectId: string,
      session: Session,
      displayName?: string | null,
      asCreator?: boolean,
    ): Promise<RecordSelfOutcome> => {
      let name = typeof displayName === 'string' ? displayName.trim() : '';
      if (displayName === undefined) {
        try {
          name = ((await fetchDisplayName(session.tokenId)) ?? '').trim();
        } catch {
          name = '';
        }
      }
      return recordSelfAsCollaborator(
        projectId,
        { pn: session.personalNumber, name, ...(asCreator === true && { asCreator: true }) },
        {
          getState: () => stateRef.current,
          publishDeps: makePublishDeps(session, () => undefined),
          setCollaborators: setProjectCollaborators,
        },
      );
    },
    [setProjectCollaborators],
  );

  const setProjectShareCode = useCallback(
    (projectId: string, code: string | null) => dispatch((s) => setProjectShareCodeCommand(s, projectId, code)),
    [dispatch],
  );

  const setProjectJiraTask = useCallback(
    (projectId: string, task: ProjectJiraTask | null) => dispatch((s) => setProjectJiraTaskCommand(s, projectId, task)),
    [dispatch],
  );

  // Satu penyiapan link per project sekaligus: tekan ganda tidak membuat dua kode.
  const runShare = useCallback(
    async (
      mode: 'ensure' | 'rotate',
      projectId: string,
      session: Session,
      displayName?: string | null,
    ): Promise<ShareOutcome> => {
      if (loadingRef.current) return { ok: false, reason: 'loading', message: SHARE_MESSAGES.loading };
      if (sharingRef.current.has(projectId)) return { ok: false, reason: 'busy', message: SHARE_MESSAGES.busy };
      sharingRef.current.add(projectId);
      try {
        return await shareProjectLink(mode, projectId, session.personalNumber, displayName, {
          getState: () => stateRef.current,
          setShareCode: setProjectShareCode,
          publishDeps: makePublishDeps(session, () => undefined),
          fetchDisplayName: () => fetchDisplayName(session.tokenId),
          setCollaborators: setProjectCollaborators,
        });
      } finally {
        sharingRef.current.delete(projectId);
      }
    },
    [setProjectShareCode, setProjectCollaborators],
  );
  const prepareShareLink = useCallback(
    (projectId: string, session: Session, displayName?: string | null) =>
      runShare('ensure', projectId, session, displayName),
    [runShare],
  );
  const rotateShareLink = useCallback(
    (projectId: string, session: Session, displayName?: string | null) =>
      runShare('rotate', projectId, session, displayName),
    [runShare],
  );

  // SQA Generate: satu proses sekaligus (ref diset sinkron sebelum await), sehingga ketukan ganda tidak membuat dua Epic.
  const generateSqaFromScPage = useCallback(
    async (input: SqaGenerateInput, session: Session): Promise<SqaGenerateResult> => {
      if (sqaGeneratingRef.current) {
        return {
          ok: false,
          failedStep: 'read',
          reason: 'busy',
          message: SQA_RUN_KEYS.busy,
          keys: { epicKey: null, testSetKey: null, linked: false, testKeys: {} },
          completedSteps: [],
          page: null,
        };
      }
      sqaGeneratingRef.current = true;
      try {
        const loadJiraPat = () => jiraCredentials.load(session.personalNumber);
        return await generateSqaFromScPageCore(input, {
          jira: createJiraClient(loadJiraPat, globalJiraFetch),
          loadJiraPat,
          publishDeps: makePublishDeps(session, () => undefined),
          now: () => new Date(),
        });
      } finally {
        sqaGeneratingRef.current = false;
      }
    },
    [],
  );

  const publishRun = useCallback(
    (runId: string, session: Session) => runPublish(runId, session, publishRunOrchestrator),
    [runPublish],
  );

  const retryPublish = useCallback(
    (runId: string, session: Session) => runPublish(runId, session, retryPublishOrchestrator),
    [runPublish],
  );

  // Phase 12 task 40.1: hanya membaca state terbaru; tidak menyimpan apa pun.
  const localScDocument = useCallback(
    (projectId: string, sessionPn?: string | null): ScDocument | null =>
      localScDocumentOf(stateRef.current, projectId, sessionPn, new Date()),
    [],
  );

  // Phase 12 task 41.5: hanya membaca dari Confluence; save tidak dipanggil.
  const loadScPagePreview = useCallback(
    (projectId: string, session: Session): Promise<ScPagePreviewOutcome> =>
      loadScPagePreviewOf(
        stateRef.current.projects.find((p) => p.id === projectId),
        { publish: makePublishDeps(session, () => undefined), makeFetcher: previewFetcherOf, now: new Date() },
      ),
    [],
  );

  // Phase 12 task 44.9: hanya membaca state; save tidak dipanggil.
  const exportScPdfFromProject = useCallback(
    (projectId: string, session: Session, onStep: (s: ExportStep) => void): Promise<ExportOutcome> => {
      const deps: ScExportDeps = {
        publish: makePublishDeps(session, () => undefined),
        pdf: expoPdfPort,
        attachmentPort: expoCacheDownloadPort,
        labels: scPdfLabelsOf((key) => tRef.current(key)),
        now: () => new Date(),
        tab: 'project',
      };
      const doc = localScDocumentOf(stateRef.current, projectId, session.personalNumber, new Date());
      const scPage = stateRef.current.projects.find((p) => p.id === projectId)?.scPage;
      return exportScPdfFromProjectOf(doc, deps, onStep, scPage);
    },
    [],
  );

  // Phase 12 task 46.1: hanya membaca dari Confluence; save tidak dipanggil.
  const exportScPdfFromLink = useCallback(
    (url: string, session: Session, onStep: (s: ExportStep) => void): Promise<ExportOutcome> => {
      const deps: ScExportDeps = {
        publish: makePublishDeps(session, () => undefined),
        pdf: expoPdfPort,
        attachmentPort: expoCacheDownloadPort,
        labels: scPdfLabelsOf((key) => tRef.current(key)),
        now: () => new Date(),
        tab: 'link',
      };
      return exportFromLink(url, deps, onStep);
    },
    [],
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      state,
      loading,
      saveError,
      dispatch,
      setActiveProduct,
      setSprintRange,
      clearSprintRange,
      saveDefectGroup,
      deleteDefectGroup,
      markDefectCreated,
      markDefectAttachment,
      applyJiraStatusesToGroups,
      removeDefectByKey,
      recordDefectActivity,
      createTestCase,
      recordEvidence,
      archive,
      restore,
      createProject,
      approveProject,
      addScenarioTestCase,
      updateScenarioTestCase,
      deleteScenarioTestCase,
      deleteScenarioProject,
      createProjectFromImport,
      createProjectFromSharedPage,
      confirmRun,
      saveRunDraft,
      markProjectCompleted,
      renameProject,
      updateDraftInfo,
      openProject,
      publishRun,
      retryPublish,
      approveProjectWithSc,
      syncJiraTestsForProjectNow,
      sendTcEvidence,
      deleteScEvidence,
      linkProjectToExistingSc,
      linkExistingScForProject,
      applyRemoteResults,
      applyRemoteContent,
      resolveSyncConflict,
      markSentResults,
      setSyncMarkers,
      syncSharedProject,
      setProjectShareCode,
      setProjectJiraTask,
      prepareShareLink,
      rotateShareLink,
      setProjectCollaborators,
      registerSelfCollaborator,
      refreshCollaborators,
      generateSqaFromScPage,
      localScDocument,
      loadScPagePreview,
      exportScPdfFromProject,
      exportScPdfFromLink,
    }),
    [
      state,
      loading,
      saveError,
      dispatch,
      setActiveProduct,
      setSprintRange,
      clearSprintRange,
      saveDefectGroup,
      deleteDefectGroup,
      markDefectCreated,
      markDefectAttachment,
      applyJiraStatusesToGroups,
      removeDefectByKey,
      recordDefectActivity,
      createTestCase,
      recordEvidence,
      archive,
      restore,
      createProject,
      approveProject,
      addScenarioTestCase,
      updateScenarioTestCase,
      deleteScenarioTestCase,
      deleteScenarioProject,
      createProjectFromImport,
      createProjectFromSharedPage,
      confirmRun,
      saveRunDraft,
      markProjectCompleted,
      renameProject,
      updateDraftInfo,
      openProject,
      publishRun,
      retryPublish,
      approveProjectWithSc,
      syncJiraTestsForProjectNow,
      sendTcEvidence,
      deleteScEvidence,
      linkProjectToExistingSc,
      linkExistingScForProject,
      applyRemoteResults,
      applyRemoteContent,
      resolveSyncConflict,
      markSentResults,
      setSyncMarkers,
      syncSharedProject,
      setProjectShareCode,
      setProjectJiraTask,
      prepareShareLink,
      rotateShareLink,
      setProjectCollaborators,
      registerSelfCollaborator,
      refreshCollaborators,
      generateSqaFromScPage,
      localScDocument,
      loadScPagePreview,
      exportScPdfFromProject,
      exportScPdfFromLink,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

/** Access the store. Must be used inside StoreProvider. */
export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore harus dipakai di dalam StoreProvider');
  return ctx;
}

export default StoreProvider;
