// src/store/scenarioJira.ts
// Phase 9 task 123.1: pembuatan Test Set dan issue Test Jira saat tombol buat SC Page ditekan.
//
// Dipanggil sebelum halaman SC dibuat (Requirement 93.6). Test Set dibuat sekali per project
// (93.7). TC yang sudah punya key Test dilewati (93.5). Kegagalan Jira tidak menghentikan
// pembuatan SC Page (93.8), jadi hasilnya hanya berupa status, tanpa throw.
// Fungsi di berkas ini tanpa React. Klien Jira masuk sebagai parameter.

import type { JiraClient, JiraTestCaseInput } from '../services/jiraClient';
import type { Project, ScenarioTestCase } from '../types/scenario';

/** Singkatan bulan bahasa Inggris untuk Working Months, urut Jan..Dec. */
export const JIRA_MONTH_ABBR = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

/** Bulan saat pembuatan dalam format `MM-Mon`, contoh `12-Dec` (Requirement 93.2). */
export function workingMonthsLabel(now: Date): string {
  const month = now.getMonth();
  const twoDigit = String(month + 1).padStart(2, '0');
  return `${twoDigit}-${JIRA_MONTH_ABBR[month]}`;
}

/** TC yang belum punya key Test di jiraTestKeys. Urutan TC dipertahankan. */
export function testCasesWithoutJiraTest(
  testCases: readonly ScenarioTestCase[],
  jiraTestKeys: Record<string, string> | undefined,
): ScenarioTestCase[] {
  return testCases.filter((tc) => {
    const key = jiraTestKeys?.[tc.id];
    return typeof key !== 'string' || key.trim() === '';
  });
}

/**
 * Hasil tombol/alur sinkronisasi di store: hasil Jira ditambah hasil pembaruan SC Page (Requirement 100).
 * Gagal memperbarui SC Page tidak mengubah status Jira. scPageUpdated true bila halaman benar-benar ditulis ulang.
 */
export type JiraSyncResult = JiraSyncOutcome & { scPageUpdated?: boolean; scPageWarning?: string };

/** Hook penyimpanan. Dipanggil segera setelah tiap key berhasil dibuat. */
export type JiraSyncHooks = {
  onTestSetCreated: (testSetKey: string) => void;
  /** Dipanggil setelah Test Set berhasil ditautkan ke epic (Requirement 98.4). */
  onTestSetLinked: () => void;
  onTestCreated: (tcId: string, key: string) => void;
};

/**
 * skipped: link epic kosong, jadi tidak ada langkah Jira (tanpa error).
 * done: semua Test sudah punya key dan Test Set tersimpan.
 * failed: Jira gagal. Key yang sudah berhasil tetap tersimpan lewat hooks.
 */
export type JiraSyncOutcome =
  | { status: 'skipped' }
  | { status: 'done' }
  | { status: 'failed'; message: string };

export type JiraSyncInput = {
  project: Pick<Project, 'jiraEpicKey' | 'jiraTestSetKey' | 'jiraTestKeys' | 'jiraTestSetLinked'>;
  testCases: readonly ScenarioTestCase[];
  now: Date;
};

/** Pesan umum bila langkah Jira melempar galat tak terduga. Tidak memuat isi galat agar PAT tidak bocor. */
export const JIRA_SYNC_UNEXPECTED_MESSAGE = 'Sinkronisasi Jira gagal karena galat tak terduga';

/**
 * Membersihkan pesan Jira sebelum tampil: token Bearer dan nilai `token=`/`pat=` disamarkan, spasi dirapikan.
 * Pesan dari klien Jira tidak memuat PAT. Ini lapisan tambahan bila pesan berasal dari tempat lain.
 */
export function sanitizeJiraMessage(message: string): string {
  return message
    .replace(/Bearer\s+\S+/gi, 'Bearer ***')
    .replace(/\b(token|pat)\s*[=:]\s*\S+/gi, '$1=***')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Pesan gagal dengan nama langkah di depannya, contoh `Membuat Test Set: Jira menolak field: summary`. */
function stepFailure(step: string, message: string): JiraSyncOutcome {
  const clean = sanitizeJiraMessage(message);
  return { status: 'failed', message: clean === '' ? step : `${step}: ${clean}` };
}

/**
 * Membuat Test Set bila belum ada, lalu issue Test untuk TC yang belum punya key.
 * Tidak menulis apa pun bila semua langkah sudah tersimpan. Tidak pernah throw.
 * Pesan gagal memuat nama langkah dan pesan dari Jira (mis. nama field yang ditolak).
 */
export async function syncJiraTestsForProject(
  input: JiraSyncInput,
  client: JiraClient,
  hooks: JiraSyncHooks,
): Promise<JiraSyncOutcome> {
  try {
    return await runJiraSync(input, client, hooks);
  } catch {
    return { status: 'failed', message: JIRA_SYNC_UNEXPECTED_MESSAGE };
  }
}

async function runJiraSync(
  input: JiraSyncInput,
  client: JiraClient,
  hooks: JiraSyncHooks,
): Promise<JiraSyncOutcome> {
  const epicKey = input.project.jiraEpicKey?.trim() ?? '';
  if (epicKey === '') return { status: 'skipped' };

  let testSetKey = input.project.jiraTestSetKey?.trim() ?? '';
  // Test Set hanya dibuat bila belum tersimpan (93.7). Epic dibaca dulu untuk judul dan tipe.
  if (testSetKey === '') {
    const epic = await client.getIssue(epicKey);
    if (!epic.ok) return stepFailure(`Membaca epic ${epicKey}`, epic.message);
    if (epic.value.issueTypeName !== 'Epic') {
      return { status: 'failed', message: 'Jira Xray Epic bukan issue bertipe Epic' };
    }

    const created = await client.createTestSet({
      epicKey,
      epicSummary: epic.value.summary,
      existingTestSetKey: null,
    });
    if (!created.ok) return stepFailure('Membuat Test Set', created.message);
    testSetKey = created.value;
    // Key disimpan lebih dulu agar gagal menaut tidak membuat Test Set ganda saat dicoba ulang.
    hooks.onTestSetCreated(testSetKey);
  }

  // Tautkan ke epic bila belum (juga data lama tanpa penanda). Agile API idempotent.
  if (input.project.jiraTestSetLinked !== true) {
    const linked = await client.linkIssueToEpic({ epicKey, issueKey: testSetKey });
    if (!linked.ok) return stepFailure('Menautkan Test Set ke epic', linked.message);
    hooks.onTestSetLinked();
  }

  const pending = testCasesWithoutJiraTest(input.testCases, input.project.jiraTestKeys);
  if (pending.length === 0) return { status: 'done' };

  const testCases: JiraTestCaseInput[] = pending.map((tc) => ({
    id: tc.id,
    name: tc.name,
    expectedResult: tc.expectedResult,
    steps: tc.steps,
  }));
  const result = await client.createTestIssue({
    testSetKey,
    workingMonths: workingMonthsLabel(input.now),
    testCases,
    onCreated: hooks.onTestCreated,
  });
  if (!result.ok) return stepFailure('Membuat Test', result.message);
  return { status: 'done' };
}

/**
 * Phase 11: "Continue testing" tidak boleh membuat Test Set atau Test untuk project tertaut (scShared), karena
 * Test milik pembuat halaman sudah ada di halaman. Project tertaut menghasilkan { status: 'skipped' } tanpa
 * memanggil `run` (tidak ada tulis Jira atau halaman). Project lain menjalankan `run` apa adanya.
 */
export async function runJiraSyncUnlessShared(
  project: Pick<Project, 'scShared'> | null | undefined,
  run: () => Promise<JiraSyncResult>,
): Promise<JiraSyncResult> {
  if (project?.scShared === true) return { status: 'skipped' };
  return run();
}

/** Isi baris "Jira Test Set" di layar Continue testing (Requirement 99.2, 99.3, 99.6). */
export type JiraTestSetRowState = {
  /** link: key Test Set ada. notCreated: epic ada, key belum ada. noEpic: link epic belum diisi. */
  kind: 'link' | 'notCreated' | 'noEpic';
  /** Tautan Test Set. Hanya terisi bila kind link. */
  url: string | null;
  /** Tombol "Buat Test Set dan Test" tampil bila epic ada dan Test Set atau Test belum lengkap. */
  showCreateButton: boolean;
};

export function jiraTestSetRowState(
  project:
    | Pick<Project, 'jiraEpicKey' | 'jiraTestSetKey' | 'jiraTestKeys' | 'jiraTestSetLinked'>
    | (Pick<Project, 'jiraEpicKey' | 'jiraTestSetKey' | 'jiraTestKeys' | 'jiraTestSetLinked'> &
        Partial<Pick<Project, 'scPage' | 'jiraScPagePatched' | 'scShared'>>)
    | null
    | undefined,
  testCases: readonly ScenarioTestCase[],
): JiraTestSetRowState {
  const hasEpic = (project?.jiraEpicKey?.trim() ?? '') !== '';
  const url = testSetLinkFor(project);
  const missingTests = testCasesWithoutJiraTest(testCases, project?.jiraTestKeys).length > 0;
  const incomplete = url === null || project?.jiraTestSetLinked !== true || missingTests;
  // Requirement 100: semua TC punya key, SC Page ada tetapi belum ditandai ter-update.
  const extra = project as Partial<Pick<Project, 'scPage' | 'jiraScPagePatched' | 'scShared'>> | null | undefined;
  // Phase 11: project tertaut tidak membuat Test Set dan Test (memakai milik pembuat halaman).
  const shared = extra?.scShared === true;
  const scPage = extra?.scPage;
  const patched = extra?.jiraScPagePatched === true;
  const needsScPagePatch = !incomplete && testCases.length > 0 && !!scPage && !patched;
  return {
    kind: url !== null ? 'link' : hasEpic ? 'notCreated' : 'noEpic',
    url,
    showCreateButton: !shared && hasEpic && (incomplete || needsScPagePatch),
  };
}

/**
 * Phase 11 (Requirement 11): baris "Jira Test Set" di halaman testing (label, field, teks status, tombol
 * buka dan buat) tidak dirender untuk project tertaut (scShared, termasuk hasil import dari link), karena
 * Test Set dan Test sudah dibuat oleh pembuat halaman. Project lain tetap menampilkannya.
 */
export function showJiraTestSetRow(project: Pick<Project, 'scShared'> | null | undefined): boolean {
  return project?.scShared !== true;
}

/**
 * Key issue Test Jira untuk satu TC, untuk ditampilkan di Detail project (Requirement 96.1).
 * Mengembalikan null bila project belum punya key untuk TC itu (Requirement 96.2).
 */
export function jiraTestLabel(
  project: Pick<Project, 'jiraTestKeys'> | null | undefined,
  tcId: string,
): string | null {
  const key = project?.jiraTestKeys?.[tcId];
  if (typeof key !== 'string') return null;
  const trimmed = key.trim();
  return trimmed === '' ? null : trimmed;
}

/** Awalan tautan issue Jira BRI. Key Test Set ditempel di belakangnya. */
const JIRA_BROWSE_URL = 'https://jira.bri.co.id/browse/';

/**
 * Tautan Test Set Jira untuk project (Requirement 97.2), contoh
 * https://jira.bri.co.id/browse/SQABRIMO26-9001. Mengembalikan null bila project null atau
 * jiraTestSetKey kosong atau hanya spasi.
 */
export function testSetLinkFor(project: Pick<Project, 'jiraTestSetKey'> | null | undefined): string | null {
  const key = project?.jiraTestSetKey?.trim() ?? '';
  if (key === '') return null;
  return `${JIRA_BROWSE_URL}${encodeURIComponent(key)}`;
}

/**
 * Ikon salin hanya tampil bila field berisi link http(s) yang valid. Teks status ("Belum dibuat",
 * "Link epic belum diisi") dan nilai kosong tidak memunculkan ikon.
 */
export function canShowCopyIcon(value: string | null | undefined): boolean {
  const v = value?.trim() ?? '';
  if (v === '' || /\s/.test(v)) return false;
  return /^https?:\/\/\S+$/i.test(v);
}

/** Tombol "Done" di header run hanya untuk project Approved. Project Completed tidak menampilkannya. */
export function canShowRunDoneButton(status: Project['status'] | null | undefined): boolean {
  return status === 'Approved';
}
