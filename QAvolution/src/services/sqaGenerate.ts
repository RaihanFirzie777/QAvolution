// Phase 11 Part 4 task 36.2 (Requirement 27.2 sampai 27.7): orkestrator SQA Generate.
// Urutan: validasi masukan dan PAT Jira, baca SC_Page dan `qav.meta`, createEpic, createTestSet, linkIssueToEpic,
// createTestIssue per TC, tulis Jira macro per TC ke SC_Page, lalu tulis key ke `qav.meta`.
// Semua dependensi disuntikkan (klien Jira, PublishDeps Confluence, now). Tanpa React. Tidak pernah throw.
// Penolakan sebelum langkah tulis (masukan tidak valid, PAT Jira kosong, halaman tidak terbaca, tanpa TC,
// Halaman_Ber_SQA) tidak menulis apa pun ke Jira atau Confluence.
// Pesan galat berupa kunci `sqa.*` (i18n/locales/sqa.ts) atau pesan klien Jira/Confluence yang sudah diterjemahkan
// lewat i18n/messages.ts. PAT tidak pernah masuk ke pesan atau hasil.
import type { ParsedScTc } from '../utils/confluenceTcParse';
import { patchJiraMacrosInScBody } from '../utils/scPageJiraPatch';
import {
  buildSqaTestInputs,
  checkSqaPage,
  epicTitleFromPageTitle,
  SQA_ERROR_KEYS,
  sqaTestCaseId,
  validateProjectKey,
  validateScPageLink,
} from '../utils/sqaGenerate';
import type { JiraClient } from './jiraClient';
import { MAX_PAGE_WRITE_ATTEMPTS, prepareFolderLink } from './confluencePublish';
import type { PublishDeps } from './confluencePublish';
import { readScPageByLink } from './confluenceSync';
import { readScMeta, writeMeta } from './scCollab';
import type { ScMeta } from './scCollab';

/** Langkah SQA Generate, berurutan (Requirement 27.4). */
export type SqaStep = 'read' | 'epic' | 'testSet' | 'link' | 'tests' | 'page' | 'meta';
export const SQA_STEPS: readonly SqaStep[] = ['read', 'epic', 'testSet', 'link', 'tests', 'page', 'meta'];

/** Kunci i18n tambahan untuk orkestrator (i18n/locales/sqa.ts). */
export const SQA_RUN_KEYS = {
  jiraPatMissing: 'sqa.jira.patMissing',
  noTitle: 'sqa.page.noTitle',
  pageConflict: 'sqa.page.conflict',
  busy: 'sqa.busy',
  unexpected: 'sqa.unexpected',
} as const;

/** Key yang sudah dibuat. `linked` true bila Test Set sudah ditautkan ke Epic. testKeys: tcId (`tc-<posisi>`) -> key. */
export type SqaKeys = {
  epicKey: string | null;
  testSetKey: string | null;
  linked: boolean;
  testKeys: Record<string, string>;
};

/** Masukan "Coba lagi": key dari hasil gagal sebelumnya (lihat resumeOf). */
export type SqaResume = {
  /** Halaman yang dibaca pada percobaan sebelumnya. Bila berbeda dengan halaman yang dibaca sekarang, resume diabaikan. */
  pageId?: string | null;
  epicKey?: string | null;
  testSetKey?: string | null;
  linked?: boolean;
  testKeys?: Record<string, string>;
};

export type SqaGenerateInput = {
  link: string;
  projectKey: string;
  resume?: SqaResume | null;
  /** Progres per langkah, untuk layar. Galat di callback diabaikan. */
  onStep?: (step: SqaStep, status: 'running' | 'done') => void;
  /** Dipanggil tiap kali satu Test berhasil dibuat (Requirement 27.5). */
  onTestCreated?: (tcId: string, key: string) => void;
};

export type SqaGenerateDeps = {
  jira: Pick<JiraClient, 'createEpic' | 'createTestSet' | 'linkIssueToEpic' | 'createTestIssue'>;
  /** Loader PAT Jira yang sama dengan klien (jiraCredentials.load). PAT kosong ditolak tanpa request. */
  loadJiraPat: () => Promise<string | null>;
  publishDeps: PublishDeps;
  now: () => Date;
};

export type SqaPageInfo = {
  pageId: string;
  pageUrl: string;
  baseUrl: string;
  /** Id halaman induk bila terbaca (folder project saat "Buat project di Workspace"), selain itu null. */
  parentId: string | null;
  /** Judul halaman apa adanya (mis. "SC - Transfer"). */
  title: string;
  /** Judul Epic: judul halaman tanpa awalan "SC - ". */
  epicTitle: string;
  /** TC halaman seperti dibaca sebelum macro ditulis. */
  tcs: ParsedScTc[];
};

export type SqaFailReason =
  | 'invalidKey'
  | 'invalidLink'
  | 'jiraPatMissing'
  | 'readFailed'
  | 'noTestCases'
  | 'alreadySqa'
  | 'jiraFailed'
  | 'confluenceFailed'
  | 'busy'
  | 'unexpected';

export type SqaGenerateOk = {
  ok: true;
  keys: SqaKeys;
  page: SqaPageInfo;
  completedSteps: SqaStep[];
  /** Nomor TC yang punya key tetapi selnya tidak ditemukan saat menulis macro (biasanya kosong). */
  missingMacros: number[];
};
export type SqaGenerateFail = {
  ok: false;
  failedStep: SqaStep;
  reason: SqaFailReason;
  /** Kunci `sqa.*` atau pesan klien (terjemahkan dengan translateMessage). Tanpa PAT. */
  message: string;
  /** Key yang sudah dibuat sebelum kegagalan. */
  keys: SqaKeys;
  completedSteps: SqaStep[];
  /** Halaman yang sudah terbaca, atau null bila gagal sebelum atau saat membaca. */
  page: SqaPageInfo | null;
};
export type SqaGenerateResult = SqaGenerateOk | SqaGenerateFail;

const EMPTY_KEYS: SqaKeys = { epicKey: null, testSetKey: null, linked: false, testKeys: {} };

function filled(v: unknown): v is string {
  return typeof v === 'string' && v.trim() !== '';
}

function cleanKeys(record: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof record !== 'object' || record === null || Array.isArray(record)) return out;
  for (const [k, v] of Object.entries(record as Record<string, unknown>)) {
    if (filled(v)) out[k] = v.trim();
  }
  return out;
}

function keysOfResume(resume: SqaResume): SqaKeys {
  const epicKey = filled(resume.epicKey) ? resume.epicKey.trim() : null;
  const testSetKey = filled(resume.testSetKey) ? resume.testSetKey.trim() : null;
  return {
    epicKey,
    testSetKey,
    // Penautan hanya berarti bila Epic dan Test Set sudah ada.
    linked: resume.linked === true && epicKey !== null && testSetKey !== null,
    testKeys: testSetKey !== null ? cleanKeys(resume.testKeys) : {},
  };
}

/** Masukan resume dari hasil gagal: key yang sudah dibuat dan halaman yang terbaca. */
export function resumeOf(result: SqaGenerateFail): SqaResume {
  return {
    pageId: result.page?.pageId ?? null,
    epicKey: result.keys.epicKey,
    testSetKey: result.keys.testSetKey,
    linked: result.keys.linked,
    testKeys: { ...result.keys.testKeys },
  };
}

/**
 * Saat resume: key Jira di halaman dan `qav.meta` harus berasal dari percobaan sebelumnya. Key lain (dari alur
 * Approve, orang lain, atau Generate yang lain) berarti Halaman_Ber_SQA.
 */
function pageMatchesResume(tcs: readonly ParsedScTc[], meta: ScMeta, keys: SqaKeys): boolean {
  for (const tc of tcs) {
    if (!filled(tc.jiraKey)) continue;
    if (keys.testKeys[sqaTestCaseId(tc.position)] !== tc.jiraKey.trim()) return false;
  }
  if (filled(meta.testSetKey) && meta.testSetKey.trim() !== keys.testSetKey) return false;
  if (filled(meta.epicKey) && meta.epicKey.trim() !== keys.epicKey) return false;
  for (const [id, key] of Object.entries(cleanKeys(meta.testKeys))) {
    if (keys.testKeys[id] !== key) return false;
  }
  return true;
}

/**
 * Urutan id per nomor TC untuk patchJiraMacrosInScBody (indeks 0 = TC01). Nomor dari sel "TCxx", cadangan posisi
 * tabel. Nomor yang kosong atau ganda dibiarkan '' (dilewati patch).
 */
function testCaseIdsByNumber(tcs: readonly ParsedScTc[]): string[] {
  const ids: string[] = [];
  for (const tc of tcs) {
    const no = tc.testCaseNo !== null && tc.testCaseNo >= 1 ? tc.testCaseNo : tc.position;
    while (ids.length < no) ids.push('');
    if (ids[no - 1] === '') ids[no - 1] = sqaTestCaseId(tc.position);
  }
  return ids;
}

type PageWrite = { ok: true; missing: number[] } | { ok: false; message: string };

/**
 * Menulis macro Jira per TC ke SC_Page. Hanya sel No. Test Case yang disentuh (patchJiraMacrosInScBody).
 * Versi halaman dinaikkan oleh klien (updatePageBody). Bentrok versi (HTTP 409) membaca ulang body terbaru dan
 * menerapkan ulang patch, sampai MAX_PAGE_WRITE_ATTEMPTS. Body yang sudah memuat macro yang sama tidak ditulis.
 */
async function writeMacros(page: SqaPageInfo, testKeys: Record<string, string>, deps: PublishDeps): Promise<PageWrite> {
  const prep = await prepareFolderLink(page.pageUrl, deps);
  if (!prep.ok) return { ok: false, message: prep.message };
  const ids = testCaseIdsByNumber(page.tcs);
  let body = await deps.client.getPageBody(prep.base, prep.auth, page.pageId);
  for (let attempt = 1; ; attempt++) {
    if (!body.ok) return { ok: false, message: body.message };
    const patched = patchJiraMacrosInScBody(body.value, testKeys, ids);
    if (!patched.changed) return { ok: true, missing: patched.missing };
    const written = await deps.client.updatePageBody(prep.base, prep.auth, page.pageId, patched.body);
    if (written.ok) return { ok: true, missing: patched.missing };
    const conflict = written.error.kind === 'http' && written.error.status === 409;
    if (!conflict) return { ok: false, message: written.message };
    if (attempt >= MAX_PAGE_WRITE_ATTEMPTS) return { ok: false, message: SQA_RUN_KEYS.pageConflict };
    body = await deps.client.getPageBody(prep.base, prep.auth, page.pageId);
  }
}

async function hasJiraPat(load: () => Promise<string | null>): Promise<boolean> {
  try {
    const pat = await load();
    return typeof pat === 'string' && pat.trim() !== '';
  } catch {
    return false;
  }
}

/**
 * SQA Generate untuk satu SC_Page. Hasil berstruktur: langkah selesai, key yang sudah dibuat, dan (bila gagal)
 * langkah yang gagal dan pesannya. `resume` (dari resumeOf) melanjutkan tanpa menggandakan Epic, Test Set, atau
 * Test: Epic dilewati bila key ada, Test Set dikembalikan tanpa request (existingTestSetKey), penautan dilewati bila
 * sudah ditandai, dan hanya TC tanpa key yang dibuat Test-nya. Tulis halaman dan `qav.meta` idempoten.
 */
export async function generateSqaFromScPage(
  input: SqaGenerateInput,
  deps: SqaGenerateDeps,
): Promise<SqaGenerateResult> {
  const completed: SqaStep[] = [];
  let keys: SqaKeys = { ...EMPTY_KEYS, testKeys: {} };
  let page: SqaPageInfo | null = null;
  let step: SqaStep = 'read';

  const notify = (s: SqaStep, status: 'running' | 'done') => {
    try {
      input.onStep?.(s, status);
    } catch {
      // Callback layar tidak boleh menggagalkan alur.
    }
  };
  const begin = (s: SqaStep) => {
    step = s;
    notify(s, 'running');
  };
  const finish = (s: SqaStep) => {
    completed.push(s);
    notify(s, 'done');
  };
  const failWith = (reason: SqaFailReason, message: string): SqaGenerateFail => ({
    ok: false,
    failedStep: step,
    reason,
    message,
    keys: { ...keys, testKeys: { ...keys.testKeys } },
    completedSteps: [...completed],
    page,
  });

  try {
    // 1. Validasi masukan dan PAT Jira, tanpa request.
    const key = validateProjectKey(input.projectKey);
    if (!key.ok) return failWith('invalidKey', key.errorKey);
    const link = validateScPageLink(input.link, deps.publishDeps.allowedHostSuffixes);
    if (!link.ok) return failWith('invalidLink', link.errorKey);
    if (!(await hasJiraPat(deps.loadJiraPat))) return failWith('jiraPatMissing', SQA_RUN_KEYS.jiraPatMissing);

    // 2. Baca halaman dan qav.meta. Penolakan di sini tidak menulis apa pun.
    begin('read');
    const read = await readScPageByLink(link.url, deps.publishDeps);
    if (!read.ok) return failWith('readFailed', read.message);
    const metaRead = await readScMeta({ pageId: read.pageId, folderUrl: read.pageUrl }, deps.publishDeps);
    if (!metaRead.ok) return failWith('readFailed', metaRead.message);
    const title = read.title ?? '';
    page = {
      pageId: read.pageId,
      pageUrl: read.pageUrl,
      baseUrl: read.baseUrl,
      parentId: read.parentId ?? null,
      title,
      epicTitle: epicTitleFromPageTitle(title),
      tcs: read.tcs,
    };
    if (read.tcs.length === 0) return failWith('noTestCases', SQA_ERROR_KEYS.noTestCases);

    const resume = input.resume ?? null;
    const resumeApplies = resume !== null && (!filled(resume.pageId) || resume.pageId.trim() === read.pageId);
    if (resumeApplies) {
      keys = keysOfResume(resume);
      if (!pageMatchesResume(read.tcs, metaRead.meta, keys)) {
        return failWith('alreadySqa', SQA_ERROR_KEYS.alreadySqa);
      }
    } else {
      const check = checkSqaPage({ tcs: read.tcs, meta: metaRead.meta });
      if (!check.ok) return failWith(check.reason, check.errorKey);
    }
    if (page.epicTitle === '') return failWith('readFailed', SQA_RUN_KEYS.noTitle);
    const inputs = buildSqaTestInputs(read.tcs, deps.now());
    finish('read');

    // 3. Epic.
    begin('epic');
    if (keys.epicKey === null) {
      const epic = await deps.jira.createEpic({
        projectKey: key.key,
        summary: page.epicTitle,
        workingMonths: inputs.workingMonths,
      });
      if (!epic.ok) return failWith('jiraFailed', epic.message);
      keys = { ...keys, epicKey: epic.value };
    }
    finish('epic');
    const epicKey = keys.epicKey as string;

    // 4. Test Set `TS - <judul>`. Idempoten lewat existingTestSetKey.
    begin('testSet');
    const testSet = await deps.jira.createTestSet({
      epicKey,
      epicSummary: page.epicTitle,
      existingTestSetKey: keys.testSetKey,
    });
    if (!testSet.ok) return failWith('jiraFailed', testSet.message);
    keys = { ...keys, testSetKey: testSet.value };
    finish('testSet');
    const testSetKey = testSet.value;

    // 5. Tautkan Test Set ke Epic.
    begin('link');
    if (!keys.linked) {
      const linked = await deps.jira.linkIssueToEpic({ epicKey, issueKey: testSetKey });
      if (!linked.ok) return failWith('jiraFailed', linked.message);
      keys = { ...keys, linked: true };
    }
    finish('link');

    // 6. Satu Test per TC yang belum punya key. Key dicatat begitu tiap Test dibuat.
    begin('tests');
    const pending = inputs.testCases.filter((tc) => !filled(keys.testKeys[tc.id]));
    if (pending.length > 0) {
      const created = await deps.jira.createTestIssue({
        testSetKey,
        workingMonths: inputs.workingMonths,
        testCases: pending,
        onCreated: (tcId, testKey) => {
          keys.testKeys[tcId] = testKey;
          try {
            input.onTestCreated?.(tcId, testKey);
          } catch {
            // Callback layar tidak boleh menggagalkan alur.
          }
        },
      });
      for (const c of created.created) keys.testKeys[c.tcId] = c.key;
      if (!created.ok) return failWith('jiraFailed', created.message);
    }
    finish('tests');

    // 7. Jira macro per TC ke SC_Page.
    begin('page');
    const written = await writeMacros(page, keys.testKeys, deps.publishDeps);
    if (!written.ok) return failWith('confluenceFailed', written.message);
    finish('page');

    // 8. Key Epic, Test Set, dan Test ke qav.meta (digabung dengan yang ada).
    begin('meta');
    const meta = await writeMeta(
      {
        pageId: page.pageId,
        folderUrl: page.pageUrl,
        epicKey,
        testSetKey,
        testKeys: { ...keys.testKeys },
      },
      deps.publishDeps,
    );
    if (!meta.ok) return failWith('confluenceFailed', meta.message);
    finish('meta');

    return {
      ok: true,
      keys: { ...keys, testKeys: { ...keys.testKeys } },
      page,
      completedSteps: [...completed],
      missingMacros: written.missing,
    };
  } catch {
    return failWith('unexpected', SQA_RUN_KEYS.unexpected);
  }
}
