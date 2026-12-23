// Phase 11 task 11.1 (Requirement 8.5, 8.6, 8.8): membuat project dari halaman SC yang dibagikan.
// Murni: hanya transformasi state, tanpa side effect dan tanpa mengubah masukan.

import { PRODUCT_APPS } from '../constants/config';
import type { Project, RunTestCaseResult, ScenarioTestCase } from '../types/scenario';
import type { AppState } from '../types/workspace';
import { parseConfluenceFolderUrl } from '../utils/confluenceFolderUrl';
import type { ParsedScTc } from '../utils/confluenceTcParse';
import type { IdSeed } from '../utils/ids';
import { allIds, freshIds, recordProjectActivity } from './scenario';

export const SHARED_IMPORT_MESSAGES = {
  loading: 'Data masih dimuat',
  notSc: 'Halaman ini bukan halaman SC QAvolution',
  incomplete: 'Isi TC di halaman tidak lengkap, minta pembuat project memeriksa halaman',
  productUnknown: 'Produk wajib dipilih',
  titleBlank: 'Judul project wajib diisi',
} as const;

/** Alasan penolakan. Layar memetakannya ke teks i18n; `message` adalah teks sumber berbahasa Indonesia. */
export type SharedImportFailReason = 'loading' | 'notSc' | 'incomplete' | 'product' | 'title';

export type SharedPageRef = {
  pageId: string;
  pageUrl: string;
  /** Id halaman induk; bila ada, folder project = halaman induk. */
  parentId?: string | null;
  /** Base URL Confluence dari link, untuk menyusun link halaman induk. */
  baseUrl: string;
};

export type SharedProjectInput = {
  productId: string;
  /** Judul project, tanpa awalan "SC - ". */
  title: string;
  page: SharedPageRef;
  tcs: ParsedScTc[];
  /** Opsional. Link folder yang dipaksakan pemanggil; kosong berarti disusun dari `page`. */
  folderUrl?: string;
  /**
   * true bila user pembuat halaman (Phase 11 Part 3, Requirement 19): project dibuat sebagai milik pembuat, tanpa
   * `scShared` dan tanpa `scSync`. Tidak membuat SC Page atau Test Jira dan tidak menulis ke Jira.
   */
  asCreator?: boolean;
  /** Key Test Set Jira dari `qav.meta` halaman; hanya dipakai bila `asCreator`. Kosong bila tidak ada. */
  jiraTestSetKey?: string | null;
  /**
   * Phase 11 Part 4 (Requirement 28.2, SQA Generate). Key Epic Jira yang baru dibuat; hanya dipakai bila `asCreator`.
   * Kosong bila tidak ada. Key Test per TC tetap dari `tcs[i].jiraKey` (menjadi `jiraTestKeys`).
   */
  jiraEpicKey?: string | null;
  /** true bila Test Set sudah ditautkan ke Epic. Hanya dipakai bila `asCreator` dan key Test Set terisi. */
  jiraTestSetLinked?: boolean;
  /** true bila SC_Page sudah memuat macro Test per TC. Hanya dipakai bila `asCreator`. */
  jiraScPagePatched?: boolean;
};

export type SharedImportResult =
  | { ok: true; projectId: string; existing: boolean }
  | { ok: false; reason: SharedImportFailReason; message: string };

export type SharedImportOut = { state: AppState; result: SharedImportResult };

function fail(state: AppState, reason: SharedImportFailReason): SharedImportOut {
  return { state, result: { ok: false, reason, message: failMessage(reason) } };
}

function failMessage(reason: SharedImportFailReason): string {
  switch (reason) {
    case 'loading':
      return SHARED_IMPORT_MESSAGES.loading;
    case 'notSc':
      return SHARED_IMPORT_MESSAGES.notSc;
    case 'incomplete':
      return SHARED_IMPORT_MESSAGES.incomplete;
    case 'product':
      return SHARED_IMPORT_MESSAGES.productUnknown;
    case 'title':
      return SHARED_IMPORT_MESSAGES.titleBlank;
  }
}

function isBlank(value: unknown): boolean {
  return typeof value !== 'string' || value.trim() === '';
}

/** TC halaman yang boleh diimpor: terbaca lengkap dan semua isian wajib terisi. */
function isUsable(tc: ParsedScTc): boolean {
  return (
    tc.complete === true &&
    !isBlank(tc.functionName) &&
    !isBlank(tc.name) &&
    !isBlank(tc.expectedResult) &&
    Array.isArray(tc.steps) &&
    tc.steps.some((s) => !isBlank(s))
  );
}

/**
 * Link folder project dari halaman: halaman induk (`<baseUrl>/pages/viewpage.action?pageId=<parentId>`) bila
 * induknya terbaca dan link-nya lolos parser folder, selain itu link halaman itu sendiri.
 */
export function folderUrlForSharedPage(page: SharedPageRef): string {
  const parent = typeof page.parentId === 'string' ? page.parentId.trim() : '';
  if (parent !== '') {
    const root = page.baseUrl.trim().replace(/\/+$/, '');
    const candidate = `${root}/pages/viewpage.action?pageId=${encodeURIComponent(parent)}`;
    if (parseConfluenceFolderUrl(candidate).ok) return candidate;
  }
  return page.pageUrl;
}

/**
 * Membuat project Approved dari halaman SC bersama, dalam satu perubahan state (Requirement 8.5).
 *
 * - Project dengan `scPage.pageId` yang sama sudah ada: hasil `existing`, state tidak berubah (8.6).
 * - Tanpa TC: ditolak `notSc`. Ada TC tidak lengkap: seluruh impor ditolak `incomplete`. Produk tidak dikenal
 *   atau judul kosong ditolak. Setiap penolakan mengembalikan state yang sama dengan masukan.
 * - Mode manual, status Approved, createdAt = now. `source` tidak ditulis. Tanpa Test Set Jira.
 * - TC berurutan order 1..N sesuai `tcs`. jiraTestKeys dari key Jira tiap TC. draftResults dari hasil non-null,
 *   tanpa evidence. scSync.baseResults kosong: sinkronisasi pertama memperlakukan hasil lokal sebagai base.
 * - Satu entri Recent History "Create scenario" (8.8). Id memakai freshIds dan seed.
 * - Mode pembuat (`asCreator`, Restore dan SQA Generate): tanpa `scShared`/`scSync`; `jiraEpicKey`, `jiraTestSetKey`,
 *   `jiraTestSetLinked`, dan `jiraScPagePatched` ditulis bila diberikan. Tanpa key Jira, project sama seperti sebelumnya.
 */
export function createProjectFromSharedPage(
  state: AppState,
  input: SharedProjectInput,
  now: Date,
  seed: IdSeed,
): SharedImportOut {
  const pageId = typeof input?.page?.pageId === 'string' ? input.page.pageId.trim() : '';
  if (pageId === '' || typeof input.page.pageUrl !== 'string' || typeof input.page.baseUrl !== 'string') {
    return fail(state, 'notSc');
  }
  const existing = state.projects.find((p) => p.scPage?.pageId === pageId);
  if (existing) return { state, result: { ok: true, projectId: existing.id, existing: true } };

  const tcs = Array.isArray(input.tcs) ? input.tcs : [];
  if (tcs.length === 0) return fail(state, 'notSc');
  if (!tcs.every(isUsable)) return fail(state, 'incomplete');
  if (!PRODUCT_APPS.some((p) => p.id === input.productId)) return fail(state, 'product');
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (title === '') return fail(state, 'title');

  const ids = freshIds(['PRJ', ...tcs.map(() => 'STC')], seed, allIds(state));
  const projectId = ids[0];

  const testCases: ScenarioTestCase[] = tcs.map((tc, i) => ({
    id: ids[i + 1],
    projectId,
    order: i + 1,
    functionName: tc.functionName.trim(),
    name: tc.name.trim(),
    testData: tc.testData,
    steps: tc.steps.map((s) => s.trim()).filter((s) => s !== ''),
    expectedResult: tc.expectedResult.trim(),
  }));

  const jiraTestKeys: Record<string, string> = {};
  const draftResults: RunTestCaseResult[] = [];
  tcs.forEach((tc, i) => {
    const key = typeof tc.jiraKey === 'string' ? tc.jiraKey.trim() : '';
    if (key !== '') jiraTestKeys[testCases[i].id] = key;
    if (tc.result !== null && tc.result !== undefined) {
      draftResults.push({ scenarioTestCaseId: testCases[i].id, result: tc.result, evidence: [] });
    }
  });

  const asCreator = input.asCreator === true;
  const setKey = typeof input.jiraTestSetKey === 'string' ? input.jiraTestSetKey.trim() : '';
  const epicKey = typeof input.jiraEpicKey === 'string' ? input.jiraEpicKey.trim() : '';
  const forced = typeof input.folderUrl === 'string' ? input.folderUrl.trim() : '';
  const project: Project = {
    id: projectId,
    title,
    productId: input.productId,
    mode: 'manual',
    frdText: null,
    trdText: null,
    confluenceFolderUrl: forced !== '' ? forced : folderUrlForSharedPage(input.page),
    status: 'Approved',
    createdAt: now.toISOString(),
    lastActivityAt: now.toISOString(),
    scPage: { pageId, pageUrl: input.page.pageUrl },
    ...(!asCreator && {
      scShared: true,
      scSync: { baseResults: {}, lastSyncedAt: now.toISOString() },
    }),
    ...(asCreator && epicKey !== '' && { jiraEpicKey: epicKey }),
    ...(asCreator && setKey !== '' && { jiraTestSetKey: setKey }),
    ...(asCreator && setKey !== '' && input.jiraTestSetLinked === true && { jiraTestSetLinked: true }),
    ...(asCreator && input.jiraScPagePatched === true && { jiraScPagePatched: true }),
    ...(draftResults.length > 0 && { draftResults }),
    ...(Object.keys(jiraTestKeys).length > 0 && { jiraTestKeys }),
  };

  const next: AppState = {
    ...state,
    projects: [...state.projects, project],
    scenarioTestCases: [...state.scenarioTestCases, ...testCases],
  };
  return {
    state: recordProjectActivity(next, project, 'create', now, seed),
    result: { ok: true, projectId, existing: false },
  };
}
