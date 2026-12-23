// Phase 11 Part 4 task 36.3 (Requirement 27.1, 27.5, 27.6, 28.1, 28.2): logika murni layar SQA Generate.
// Status langkah dari callback onStep dan hasil orkestrator, pemetaan alasan gagal ke kunci pesan, saran
// Project_Key_SQA versus key yang sudah diedit user, kunci tampilan form, dan masukan "Buat project di Workspace".
// Tanpa React dan tanpa request. Kunci pesan ada di i18n/locales/sqa.ts.
import { PUBLISH_MESSAGES } from '../services/confluencePublish';
import { SQA_STEPS } from '../services/sqaGenerate';
import type { SqaFailReason, SqaGenerateFail, SqaGenerateOk, SqaGenerateResult, SqaKeys, SqaStep } from '../services/sqaGenerate';
import type { SharedImportFailReason, SharedProjectInput } from '../store/scenarioSharedImport';
import type { ParsedScTc } from './confluenceTcParse';
import { sqaTestCaseId, suggestProjectKey } from './sqaGenerate';

// ---------- Progres per langkah ----------

export type SqaStepStatus = 'pending' | 'running' | 'done' | 'failed';
export type SqaStepStatuses = Record<SqaStep, SqaStepStatus>;

/** Kunci i18n nama langkah, urut SQA_STEPS. */
export const SQA_STEP_LABEL_KEYS: Readonly<Record<SqaStep, string>> = {
  read: 'sqa.step.read',
  epic: 'sqa.step.epic',
  testSet: 'sqa.step.testSet',
  link: 'sqa.step.link',
  tests: 'sqa.step.tests',
  page: 'sqa.step.page',
  meta: 'sqa.step.meta',
};

/** Kunci i18n status langkah (label aksesibilitas dan teks kecil di samping nama langkah). */
export const SQA_STEP_STATUS_KEYS: Readonly<Record<SqaStepStatus, string>> = {
  pending: 'sqa.status.pending',
  running: 'sqa.status.running',
  done: 'sqa.status.done',
  failed: 'sqa.status.failed',
};

/** Semua langkah menunggu. */
export function initialStepStatuses(): SqaStepStatuses {
  const out = {} as SqaStepStatuses;
  for (const s of SQA_STEPS) out[s] = 'pending';
  return out;
}

/** Menerapkan satu kejadian onStep. Masukan tidak diubah; langkah tak dikenal diabaikan. */
export function applyStepEvent(prev: SqaStepStatuses, step: SqaStep, status: 'running' | 'done'): SqaStepStatuses {
  if (!SQA_STEPS.includes(step)) return prev;
  return { ...prev, [step]: status };
}

/** Alasan gagal sebelum langkah pertama berjalan: tidak ada langkah yang ditandai gagal. */
const PRE_RUN_REASONS: readonly SqaFailReason[] = ['invalidKey', 'invalidLink', 'jiraPatMissing', 'busy'];

export function isPreRunFailure(reason: SqaFailReason): boolean {
  return PRE_RUN_REASONS.includes(reason);
}

/**
 * Status akhir dari hasil orkestrator: langkah di completedSteps selesai, langkah gagal ditandai gagal (kecuali
 * kegagalan sebelum berjalan), sisanya menunggu.
 */
export function stepStatusesOf(result: SqaGenerateResult): SqaStepStatuses {
  const out = initialStepStatuses();
  for (const s of result.completedSteps) if (SQA_STEPS.includes(s)) out[s] = 'done';
  if (!result.ok && !isPreRunFailure(result.reason) && out[result.failedStep] !== 'done') out[result.failedStep] = 'failed';
  return out;
}

// ---------- Pesan galat ----------

export type SqaFailureView = {
  /** Kolom yang salah (pesan di bawah kolom), atau null bila pesan tampil sebagai Notice. */
  field: 'link' | 'key' | null;
  /** Kunci judul Notice, atau null (pesan kolom atau busy). */
  titleKey: string | null;
  /** Kunci `sqa.*` atau pesan klien. Lihat `messageIsKey`. */
  message: string;
  /** true: terjemahkan dengan t(message); false: pesan klien, terjemahkan dengan tm(message). */
  messageIsKey: boolean;
  /** Tombol "Coba lagi" (resumeOf) tampil. */
  canRetry: boolean;
  /** PAT yang perlu disimpan di Profile, atau null. */
  toProfile: 'jira' | 'confluence' | null;
};

const CONFLUENCE_PAT_MESSAGES: readonly string[] = [PUBLISH_MESSAGES.patMissing, PUBLISH_MESSAGES.patRejected];

/** Pemetaan hasil gagal ke tampilan pesan per kasus (Requirement 27.2, 27.5, 27.6). */
export function failureView(fail: Pick<SqaGenerateFail, 'reason' | 'message'>): SqaFailureView {
  const message = typeof fail.message === 'string' ? fail.message : '';
  const messageIsKey = message.startsWith('sqa.');
  const confluencePat = CONFLUENCE_PAT_MESSAGES.includes(message);
  const base = { message, messageIsKey, toProfile: confluencePat ? ('confluence' as const) : null };
  switch (fail.reason) {
    case 'invalidKey':
      return { ...base, field: 'key', titleKey: null, canRetry: false };
    case 'invalidLink':
      return { ...base, field: 'link', titleKey: null, canRetry: false };
    case 'jiraPatMissing':
      return { ...base, field: null, titleKey: 'sqa.fail.jiraPat.title', canRetry: false, toProfile: 'jira' };
    case 'busy':
      return { ...base, field: null, titleKey: null, canRetry: false };
    case 'noTestCases':
      return { ...base, field: null, titleKey: 'sqa.fail.noTestCases.title', canRetry: false };
    case 'alreadySqa':
      return { ...base, field: null, titleKey: 'sqa.fail.alreadySqa.title', canRetry: false };
    case 'readFailed':
      return confluencePat
        ? { ...base, field: null, titleKey: 'sqa.fail.confluencePat.title', canRetry: false }
        : { ...base, field: null, titleKey: 'sqa.fail.read.title', canRetry: true };
    case 'jiraFailed':
    case 'confluenceFailed':
    case 'unexpected':
    default:
      return { ...base, field: null, titleKey: 'sqa.fail.step.title', canRetry: true };
  }
}

/** Ringkasan key yang sudah dibuat. */
export function createdKeysView(keys: SqaKeys): { epicKey: string | null; testSetKey: string | null; testCount: number } {
  return {
    epicKey: keys.epicKey,
    testSetKey: keys.testSetKey,
    testCount: Object.values(keys.testKeys).filter((k) => typeof k === 'string' && k.trim() !== '').length,
  };
}

/** true bila sudah ada Epic, Test Set, atau Test yang dibuat. */
export function hasCreatedKeys(keys: SqaKeys): boolean {
  const v = createdKeysView(keys);
  return v.epicKey !== null || v.testSetKey !== null || v.testCount > 0;
}

// ---------- Kolom Project_Key_SQA ----------

/** Isi kolom key dan apakah user sudah mengeditnya. */
export type SqaKeyField = { value: string; edited: boolean };

/** Kolom key awal: saran dari produk (kosong bila tanpa produk atau produk tanpa kode). */
export function initialKeyField(productId: string | null, now: Date): SqaKeyField {
  return { value: productId === null ? '' : suggestProjectKey(productId, now), edited: false };
}

/** Ganti produk: saran ikut berubah selama key belum diedit; key yang sudah diedit tidak ditimpa. */
export function keyFieldAfterProduct(field: SqaKeyField, productId: string | null, now: Date): SqaKeyField {
  return field.edited ? field : initialKeyField(productId, now);
}

/**
 * User mengetik di kolom key. Mengosongkan kolom mengembalikan mode saran (ganti produk mengisi lagi);
 * teks lain menandai key sudah diedit.
 */
export function keyFieldAfterEdit(text: string): SqaKeyField {
  const value = typeof text === 'string' ? text : '';
  return { value, edited: value.trim() !== '' };
}

// ---------- Kunci form ----------

export type SqaPhase = 'form' | 'running' | 'failed' | 'done';

export type SqaFormState = {
  /** Link, key, dan tombol Tempel dikunci. */
  inputsLocked: boolean;
  /** Chip produk dikunci (hanya saat berjalan: produk tetap dapat dipilih untuk "Buat project"). */
  productLocked: boolean;
  /** Tombol Generate tampil. */
  showGenerate: boolean;
  /** Tombol "Coba lagi" tampil. */
  showRetry: boolean;
};

/**
 * Tampilan form per fase. Saat gagal dan sudah ada key yang dibuat, link dan key dikunci agar "Coba lagi" tetap
 * melanjutkan halaman dan project yang sama (tanpa Epic, Test Set, atau Test ganda).
 */
export function formState(phase: SqaPhase, fail: SqaGenerateFail | null): SqaFormState {
  switch (phase) {
    case 'running':
      return { inputsLocked: true, productLocked: true, showGenerate: true, showRetry: false };
    case 'done':
      return { inputsLocked: true, productLocked: false, showGenerate: false, showRetry: false };
    case 'failed': {
      const canRetry = fail !== null && failureView(fail).canRetry;
      const keep = canRetry && fail !== null && hasCreatedKeys(fail.keys);
      return { inputsLocked: keep, productLocked: false, showGenerate: !canRetry, showRetry: canRetry };
    }
    case 'form':
    default:
      return { inputsLocked: false, productLocked: false, showGenerate: true, showRetry: false };
  }
}

/** Generate dapat ditekan: link dan key terisi dan tidak sedang berjalan. */
export function canGenerate(input: { link: string; key: string; running: boolean }): boolean {
  return !input.running && input.link.trim() !== '' && input.key.trim() !== '';
}

// ---------- Hasil ----------

const JIRA_BROWSE_URL = 'https://jira.bri.co.id/browse/';

/** Tautan Jira sebuah key, contoh https://jira.bri.co.id/browse/SQABRIMO26-1. */
export function sqaBrowseUrl(key: string): string {
  return `${JIRA_BROWSE_URL}${encodeURIComponent(key.trim())}`;
}

/** TC halaman dengan `jiraKey` diisi dari key Test hasil Generate (`tc-<position>`); key lama dipertahankan bila tidak ada. */
export function tcsWithSqaKeys(tcs: readonly ParsedScTc[], testKeys: Readonly<Record<string, string>>): ParsedScTc[] {
  return tcs.map((tc) => {
    const key = testKeys[sqaTestCaseId(tc.position)];
    return typeof key === 'string' && key.trim() !== '' ? { ...tc, jiraKey: key.trim() } : { ...tc };
  });
}

/**
 * Masukan createProjectFromSharedPage untuk "Buat project di Workspace" (Requirement 28.2): project milik pembuat
 * (asCreator, status Approved, tanpa scShared) dengan key Epic, Test Set, dan Test, Test Set tertaut, dan SC_Page
 * sudah memuat macro. Tidak membuat SC_Page atau Test baru.
 */
export function sqaProjectInput(result: SqaGenerateOk, productId: string): SharedProjectInput {
  const { page, keys } = result;
  return {
    productId,
    title: page.epicTitle,
    page: { pageId: page.pageId, pageUrl: page.pageUrl, parentId: page.parentId, baseUrl: page.baseUrl },
    tcs: tcsWithSqaKeys(page.tcs, keys.testKeys),
    asCreator: true,
    jiraEpicKey: keys.epicKey,
    jiraTestSetKey: keys.testSetKey,
    jiraTestSetLinked: keys.linked,
    jiraScPagePatched: true,
  };
}

/** Alasan penolakan pembuatan project ke kunci pesan layar. */
export function projectFailKey(reason: SharedImportFailReason): string {
  switch (reason) {
    case 'notSc':
      return 'sqa.project.notSc';
    case 'incomplete':
      return 'sqa.project.incomplete';
    case 'product':
      return 'sqa.project.product';
    default:
      return 'sqa.project.failed';
  }
}
