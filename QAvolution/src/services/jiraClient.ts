// Phase 9 Requirement 92.3, 93, 97.1, dan 98.1: klien REST Jira.
// Fungsi baca (getMyself, getIssue, listFields, listIssueTypes) hanya memakai GET.
// Fungsi tulis adalah createTestSet dan createTestIssue (POST /rest/api/2/issue) dan linkIssueToEpic
// (POST /rest/agile/1.0/epic/{epicKey}/issue). Semuanya hanya dipanggil dari alur SC Page, bukan dari
// layar tes koneksi.
// Test Set dibuat tanpa field Epic Link (Jira menolak customfield_10100 karena tidak ada di screen).
// Penautan ke epic dilakukan terpisah lewat linkIssueToEpic (Requirement 98.1, 98.4). Bila POST agile
// gagal 401/403/404, dicoba PUT /rest/api/2/issue/{key} dengan customfield_10100 (Requirement 98.6).
// Working Months dan Test Type adalah cascading select, dikirim sebagai { value } (Requirement 98.5).
// Phase 11 Requirement 14.2 sampai 14.5: searchTestSetsByEpic, listTestsInTestSet, countTestsInTestSet
// (GET search dengan JQL ter-encode; key divalidasi ISSUE_KEY_PATTERN dan di-quote sebelum masuk JQL).
// Phase 11 Requirement 26: createEpic membaca field wajib Epic dari createmeta (endpoint 8.4+, cadangan
// createmeta lama) sebelum POST /rest/api/2/issue. Field wajib yang tidak bisa diisi: gagal tanpa tulis.
// Pesan gagal jalur tulis diawali `HTTP <status>:`; nama langkah ditambahkan store/scenarioJira.ts (98.7).
// Phase 12 Requirement 67.4 sampai 67.10: pickIssues memakai issue picker Jira
// (GET /rest/api/2/issue/picker, currentJQL bawaan `issuetype = Task`) lewat getJson. Query kosong: []
// tanpa request. Key divalidasi ISSUE_KEY_PATTERN, key ganda dibuang, dan tag HTML judul dibuang.
// PAT diambil lewat loadPat (penyimpanan jiraCredentials), lalu dikirim sebagai
// `Authorization: Bearer`. PAT tidak pernah masuk ke body, pesan, hasil, atau log.
// Tanpa throw: kegagalan dikembalikan sebagai ClientResult. Host tetap JIRA_BASE_URL (jira.bri.co.id).
import type { ClientResult, ConfluenceError } from './confluence';
import { toGherkin } from '../utils/gherkin';
import { toIssueRow, type IssueRow } from '../utils/defectIssueRow';
import { jiraProjectCode, parseJiraIssueKey } from '../utils/jiraIssueLink';
import { JIRA_BASE_URL, type JiraFetchFn, type JiraFetchResponse } from './jira';

/** Mengembalikan PAT Jira tersimpan, atau null bila belum ada. */
export type JiraLoadPat = () => Promise<string | null>;

export const JIRA_CLIENT_MESSAGES = {
  patMissing: 'PAT Jira belum tersimpan',
  unauthorized: 'PAT Jira tidak valid atau kedaluwarsa',
  forbidden: 'PAT Jira tidak memiliki akses ke data ini',
  notFound: 'Data Jira tidak ditemukan',
  network: 'Tidak dapat terhubung ke Jira. Periksa koneksi/VPN',
  badResponse: 'Respons Jira tidak dikenali',
  invalidKey: 'Kunci issue Jira tidak valid',
  epicSummaryMissing: 'Judul epic kosong',
  workingMonthsMissing: 'Bulan pembuatan (Working Months) kosong',
  badRequest: 'Jira menolak data yang dikirim',
  badRequestFields: (fields: string[]) => `Jira menolak field: ${fields.join(', ')}`,
  jqlMissing: 'JQL pencarian kosong',
  summaryMissing: 'Judul tiket kosong',
  defectConfigMissing: 'Priority atau tipe issue defect belum diisi di constants/defectJira.ts',
  assigneeNotFound: 'Assignee (PN) tidak ditemukan di Jira',
  parentNotSubTask: 'Jira Task tidak valid atau tipe issue defect bukan sub-task',
  priorityInvalid: 'Priority tidak valid di Jira',
  requiredFieldMissing: 'Field wajib belum diisi. Isi extraFields di constants/defectJira.ts',
  httpStatus: (status: number) => `Jira mengembalikan HTTP ${status}`,
  forbiddenUpdate: 'Anda tidak punya izin mengubah tiket ini',
  forbiddenDelete: 'Anda tidak punya izin menghapus tiket ini',
  issueNotFound: 'Tiket tidak ditemukan',
  attachNetwork: 'Gagal melampirkan: tidak dapat terhubung ke Jira. Periksa koneksi/VPN',
  projectKeyInvalid: 'Project key Jira tidak valid, contoh SQABRIMO26',
  projectNotFound: (projectKey: string) => `Project Jira ${projectKey} tidak ditemukan`,
  epicTypeMissing: (projectKey: string) => `Tipe issue Epic tidak tersedia di project ${projectKey}`,
  epicRequiredFields: (fields: string[]) => `Field wajib Epic tidak bisa diisi aplikasi: ${fields.join(', ')}`,
} as const;

/** Format kunci issue Jira: PROJEK-ANGKA (Requirement 92.1). */
const ISSUE_KEY_PATTERN = /^[A-Z][A-Z0-9_]*-\d+$/;

/** Nama field yang boleh tampil di pesan 400. Mencegah isi respons Jira yang tidak dikenal ikut tampil. */
const FIELD_NAME_PATTERN = /^[A-Za-z0-9_]+$/;

/** Nama tipe issue Test Set di Jira. */
export const JIRA_TEST_SET_ISSUE_TYPE = 'Test Set';
/** Nama tipe issue Test di Jira (Requirement 93.2). */
export const JIRA_TEST_ISSUE_TYPE = 'Test';
/** Field ID dari hasil tes koneksi (Requirement 98.2, 98.3). */
export const JIRA_EXPECTED_RESULT_FIELD = 'customfield_16834';
/** Working Months: cascading select, dikirim `{ value: "12-Dec" }` (Requirement 98.5). */
export const JIRA_WORKING_MONTHS_FIELD = 'customfield_11904';
/** Test Type: cascading select, dikirim `{ value: "Cucumber" }` (Requirement 98.5). */
export const JIRA_TEST_TYPE_FIELD = 'customfield_11400';
/** Epic Link: dipakai hanya pada fallback PUT edit issue (Requirement 98.6). */
export const JIRA_EPIC_LINK_FIELD = 'customfield_10100';
export const JIRA_TEST_TYPE_CUCUMBER = 'Cucumber';
export const JIRA_CUCUMBER_SCENARIO_FIELD = 'customfield_11402';
export const JIRA_TEST_SETS_FIELD = 'customfield_11407';
/** Project key Jira (Phase 11 Requirement 26.4, asumsi A21). Keberadaan project dicek lewat createmeta. */
export const JIRA_PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9_]{1,29}$/;
/** Nama tipe issue Epic di Jira (Requirement 26.1). */
export const JIRA_EPIC_ISSUE_TYPE = 'Epic';
/** Nama field Epic Name. Id field dibaca dari createmeta, cadangan listFields (Requirement 26.2). */
export const JIRA_EPIC_NAME_FIELD_NAME = 'Epic Name';

export type JiraIssueSummary = { key: string; summary: string; issueTypeName: string };
export type JiraNamedItem = { id: string; name: string };
/** Field Jira: item bernama plus clauseNames (nama alternatif JQL) bila ada. */
export type JiraFieldItem = JiraNamedItem & { clauseNames?: string[] };

export type JiraCreateTestSetInput = {
  /** Kunci epic, contoh SQABRIMO26-8976. Project Test Set diambil dari bagian sebelum '-'. */
  epicKey: string;
  /** Judul epic dari getIssue. Dipakai di summary `TS - <judul>`. */
  epicSummary: string;
  /** Key Test Set yang sudah tersimpan. Bila terisi, fungsi ini tidak menulis apa pun. */
  existingTestSetKey?: string | null;
};

/** TC yang akan dibuat sebagai issue Test. Hanya TC yang belum punya key yang dikirim pemanggil. */
export type JiraTestCaseInput = {
  /** ID TC di penyimpanan lokal. Dikembalikan lewat onCreated agar pemanggil bisa menyimpan key. */
  id: string;
  /** Deskripsi scenario, dipakai sebagai Summary. */
  name: string;
  expectedResult: string;
  steps: string[];
};

export type JiraLinkIssueToEpicInput = {
  /** Key epic, contoh SQABRIMO26-9377. */
  epicKey: string;
  /** Key issue yang ditautkan (Test Set). */
  issueKey: string;
};

export type JiraCreateTestIssueInput = {
  /** Key Test Set induk, contoh SQABRIMO26-9001. Project issue Test diambil dari bagian sebelum '-'. */
  testSetKey: string;
  /** Bulan pembuatan dalam format dari pemanggil, contoh "Desember 2026". */
  workingMonths: string;
  testCases: JiraTestCaseInput[];
  /** Dipanggil setelah tiap issue Test berhasil dibuat, sebelum TC berikutnya diproses. */
  onCreated: (tcId: string, key: string) => void;
};

export type JiraCreatedTestIssue = { tcId: string; key: string };

export type JiraCreateEpicInput = {
  /** Project_Key_SQA, contoh SQABRIMO26. Harus cocok JIRA_PROJECT_KEY_PATTERN. */
  projectKey: string;
  /** Judul Epic. Dipakai juga sebagai Epic Name. */
  summary: string;
  /** Bulan pembuatan, contoh "12-Dec". Hanya dikirim bila Working Months wajib di createmeta. */
  workingMonths: string;
};

/**
 * Hasil createTestIssue. `created` selalu berisi key yang sudah berhasil dibuat, termasuk saat gagal
 * di tengah jalan. TC setelah kegagalan tidak dicoba.
 */
export type JiraCreateTestIssueResult =
  | { ok: true; created: JiraCreatedTestIssue[] }
  | { ok: false; created: JiraCreatedTestIssue[]; error: ConfluenceError; message: string };

export type JiraSearchInput = { jql: string; startAt: number; maxResults: number };
export type JiraSearchResult = { total: number; issues: IssueRow[] };
export type JiraCreateDefectInput = {
  /** Key SIT_Task induk. Project Jira diambil dari bagian sebelum '-'. */
  parentKey: string;
  issueTypeName: string;
  summary: string;
  description: string;
  /** PN, dipakai sebagai nama pengguna Jira. Kosong atau tidak diisi: field assignee tidak dikirim. */
  assigneePn?: string;
  priorityName: string;
  extraFields?: Record<string, unknown>;
};
/** Test Set di bawah epic (Phase 11 Requirement 14.2). */
export type JiraTestSetItem = { key: string; summary: string };
/** Satu halaman Test dalam Test Set. `startAt` adalah offset halaman yang diminta. */
export type JiraTestPage = { total: number; keys: string[]; startAt: number };
export type JiraSearchUsersInput = { query: string };
/** Hasil pencarian pengguna: name adalah nama pengguna Jira (PN). */
export type JiraUserHit = { name: string; displayName: string };
/** Input issue picker. currentJql kosong atau tidak diisi: JIRA_PICKER_TASK_JQL. */
export type JiraPickInput = { query: string; currentJql?: string };
/** Hasil issue picker: key cocok ISSUE_KEY_PATTERN, title tanpa tag HTML. */
export type JiraPickedIssue = { key: string; title: string };
/** currentJQL bawaan issue picker: hanya Task. */
export const JIRA_PICKER_TASK_JQL = 'issuetype = Task';
export type JiraAddAttachmentInput = { issueKey: string; fileUri: string; fileName: string; mimeType: string };
/** Pengunggah berkas multipart yang disuntikkan (mis. expo-file-system uploadAsync). */
export type AttachmentUploader = (req: {
  url: string;
  fileUri: string;
  fileName: string;
  mimeType: string;
  headers: Record<string, string>;
}) => Promise<{ status: number; body?: string }>;
export type JiraClientOptions = { uploader?: AttachmentUploader };
export type JiraGetIssueDetailInput = { key: string; extraFieldIds?: string[] };
/** Lampiran tiket. content/thumbnail hanya berisi URL di JIRA_BASE_URL, selain itu null. */
export type JiraAttachment = {
  id: string;
  filename: string;
  mimeType: string | null;
  /** URL unduhan (butuh header Authorization). */
  content: string | null;
  size: number | null;
  thumbnail: string | null;
};
export type JiraIssueDetail = {
  key: string;
  summary: string;
  description: string;
  status: string;
  priority: string;
  assignee: { name: string; displayName: string } | null;
  /** displayName pelapor. */
  reporter: string;
  created: string;
  updated: string;
  attachments: JiraAttachment[];
  parentKey: string | null;
  /** Nilai teks field tambahan (select/cascading: value induk). null bila kosong. */
  customFields: Record<string, string | null>;
};
export type JiraUpdateIssueInput = { key: string; fields: Record<string, unknown> };
export type JiraDefectBatchItem = JiraCreateDefectInput & {
  /** ID lokal (defectId). Dikembalikan lewat onCreated. */
  id: string;
  /** Bila terisi, baris sudah punya tiket dan tidak dikirim ulang. */
  existingKey?: string | null;
  /** Lampiran opsional. Kegagalan lampiran tidak membatalkan tiket. */
  attachment?: { fileUri: string; fileName: string; mimeType: string } | null;
};
export type JiraCreateDefectIssuesInput = {
  items: JiraDefectBatchItem[];
  /** Dipanggil tepat setelah tiket dibuat, sebelum lampiran dan baris berikutnya. */
  onCreated: (id: string, key: string) => void;
  /** Dipanggil setelah lampiran sukses, agar pemanggil mengosongkan screenshotUri. */
  onAttached?: (id: string, key: string) => void;
};
export type JiraCreatedDefect = { id: string; key: string; attachmentFailed: boolean };
export type JiraCreateDefectIssuesResult =
  | { ok: true; created: JiraCreatedDefect[]; skipped: string[] }
  | {
      ok: false;
      created: JiraCreatedDefect[];
      skipped: string[];
      error: ConfluenceError;
      message: string;
    };
export interface JiraReadClient {
  getMyself(): Promise<ClientResult<{ displayName: string | null }>>;
  getIssue(key: string): Promise<ClientResult<JiraIssueSummary>>;
  listFields(): Promise<ClientResult<JiraFieldItem[]>>;
  listIssueTypes(): Promise<ClientResult<JiraNamedItem[]>>;
  /** Daftar Priority Jira (GET /rest/api/2/priority). */
  listPriorities(): Promise<ClientResult<JiraNamedItem[]>>;
  /** Daftar Status Jira (GET /rest/api/2/status), nama unik. */
  listStatuses(): Promise<ClientResult<JiraNamedItem[]>>;
}

export interface JiraClient extends JiraReadClient {
  /**
   * Membuat Epic (write, Phase 11 Requirement 26). Membaca field wajib dari createmeta lebih dulu.
   * Project key tidak valid, summary kosong, atau field wajib yang tidak bisa diisi: gagal tanpa
   * request tulis. Mengembalikan key Epic.
   */
  createEpic(input: JiraCreateEpicInput): Promise<ClientResult<string>>;
  /** Membuat Test Set (write). Mengembalikan key Test Set. Idempotent bila existingTestSetKey terisi. */
  createTestSet(input: JiraCreateTestSetInput): Promise<ClientResult<string>>;
  /**
   * Menautkan issue ke epic lewat Agile API (Requirement 98.1, 98.4). Idempotent di sisi Jira.
   * Sukses 204 tanpa body.
   */
  linkIssueToEpic(input: JiraLinkIssueToEpicInput): Promise<ClientResult<null>>;
  /**
   * Membuat satu issue Test per TC secara berurutan (Requirement 93.2 sampai 93.5). Berhenti di
   * kegagalan pertama dan mengembalikan key yang sudah berhasil. Pemanggil yang menyaring TC
   * yang sudah punya key.
   */
  createTestIssue(input: JiraCreateTestIssueInput): Promise<JiraCreateTestIssueResult>;
  /** Mencari issue (GET /rest/api/2/search). `ORDER BY created DESC` ditambahkan bila JQL belum punya. */
  searchIssues(input: JiraSearchInput): Promise<ClientResult<JiraSearchResult>>;
  /**
   * Test Set di bawah epic (JQL `"Epic Link" = KEY AND issuetype = "Test Set"`), paging sampai habis
   * dengan batas JIRA_MAX_TEST_SETS. Key tidak valid ditolak tanpa request.
   */
  searchTestSetsByEpic(epicKey: string): Promise<ClientResult<JiraTestSetItem[]>>;
  /**
   * Satu halaman key Test dalam Test Set (JQL `issue in testSetTests("KEY")`). Hormati startAt dan
   * maxResults (1 sampai JIRA_MAX_PAGE_SIZE). Key tidak valid ditolak tanpa request.
   */
  listTestsInTestSet(testSetKey: string, startAt: number, maxResults: number): Promise<ClientResult<JiraTestPage>>;
  /** Jumlah Test dalam Test Set (maxResults=0, membaca total). */
  countTestsInTestSet(testSetKey: string): Promise<ClientResult<number>>;
  /** Mencari pengguna Jira (GET /rest/api/2/user/search). Query kosong: hasil [] tanpa request. */
  searchUsers(input: JiraSearchUsersInput): Promise<ClientResult<JiraUserHit[]>>;
  /**
   * Issue picker Jira (GET /rest/api/2/issue/picker, currentJQL bawaan JIRA_PICKER_TASK_JQL).
   * Query kosong setelah trim: [] tanpa request. Body bukan objek dengan larik sections: badResponse.
   */
  pickIssues(input: JiraPickInput): Promise<ClientResult<JiraPickedIssue[]>>;
  /** Membuat satu tiket defect sebagai sub-task di bawah SIT_Task. Mengembalikan key. */
  createDefectIssue(input: JiraCreateDefectInput): Promise<ClientResult<string>>;
  /** Mengunggah lampiran (multipart, X-Atlassian-Token: no-check). Gagal: pesan memuat `HTTP <status>`. */
  addAttachment(input: JiraAddAttachmentInput): Promise<ClientResult<null>>;
  /** Detail tiket (GET /rest/api/2/issue/{key}) dengan field tambahan opsional. */
  getIssueDetail(input: JiraGetIssueDetailInput): Promise<ClientResult<JiraIssueDetail>>;
  /** Mengubah tiket (PUT /rest/api/2/issue/{key}). fields kosong: ok tanpa request. */
  updateIssue(input: JiraUpdateIssueInput): Promise<ClientResult<null>>;
  /** Menghapus tiket (DELETE /rest/api/2/issue/{key}), sukses 204. */
  deleteIssue(key: string): Promise<ClientResult<null>>;
  /**
   * Membuat tiket defect berurutan. Berhenti di kegagalan pertama. Baris ber-key dilewati.
   * Lampiran gagal tidak membatalkan tiket (attachmentFailed).
   */
  createDefectIssues(input: JiraCreateDefectIssuesInput): Promise<JiraCreateDefectIssuesResult>;
}
function fail<T>(error: ConfluenceError, message: string): ClientResult<T> {
  return { ok: false, error, message };
}

function httpFailure<T>(status: number): ClientResult<T> {
  const error: ConfluenceError = { kind: 'http', status, duplicateTitle: false };
  if (status === 401) return fail(error, JIRA_CLIENT_MESSAGES.unauthorized);
  if (status === 403) return fail(error, JIRA_CLIENT_MESSAGES.forbidden);
  if (status === 404) return fail(error, JIRA_CLIENT_MESSAGES.notFound);
  return fail(error, JIRA_CLIENT_MESSAGES.httpStatus(status));
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function nonEmptyString(v: unknown): string | null {
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
}

function parseFieldList(v: unknown): JiraFieldItem[] | null {
  const base = parseNamedList(v);
  if (base === null || !Array.isArray(v)) return base;
  const items: JiraFieldItem[] = [];
  for (const entry of v) {
    if (!isRecord(entry)) continue;
    const id = nonEmptyString(entry.id);
    const name = nonEmptyString(entry.name);
    if (id === null || name === null) continue;
    const clauseNames = Array.isArray(entry.clauseNames)
      ? entry.clauseNames.filter((c): c is string => typeof c === 'string')
      : [];
    items.push(clauseNames.length > 0 ? { id, name, clauseNames } : { id, name });
  }
  return items;
}

function parseNamedList(v: unknown): JiraNamedItem[] | null {
  if (!Array.isArray(v)) return null;
  const items: JiraNamedItem[] = [];
  for (const entry of v) {
    if (!isRecord(entry)) continue;
    const id = nonEmptyString(entry.id);
    const name = nonEmptyString(entry.name);
    if (id !== null && name !== null) items.push({ id, name });
  }
  return items;
}

/** Membuang tag HTML (<...>), merapikan spasi, dan trim. Bukan string: ''. */
export function stripHtmlTags(text: string): string {
  if (typeof text !== 'string') return '';
  return text.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * sections[].issues[] menjadi { key, title }. Key harus cocok ISSUE_KEY_PATTERN, ganda dibuang (kemunculan
 * pertama dipertahankan). title dari summaryText bila string, selain itu summary, keduanya tanpa tag HTML;
 * tidak ada keduanya: ''. Body bukan objek dengan larik sections: null.
 */
export function parsePickerIssues(body: unknown): JiraPickedIssue[] | null {
  if (!isRecord(body) || !Array.isArray(body.sections)) return null;
  const picked: JiraPickedIssue[] = [];
  const seen = new Set<string>();
  for (const section of body.sections) {
    if (!isRecord(section) || !Array.isArray(section.issues)) continue;
    for (const issue of section.issues) {
      if (!isRecord(issue)) continue;
      const key = nonEmptyString(issue.key);
      if (key === null || !ISSUE_KEY_PATTERN.test(key) || seen.has(key)) continue;
      seen.add(key);
      const raw =
        typeof issue.summaryText === 'string'
          ? issue.summaryText
          : typeof issue.summary === 'string'
            ? issue.summary
            : '';
      picked.push({ key, title: stripHtmlTags(raw) });
    }
  }
  return picked;
}

/**
 * Mengambil PAT untuk header Authorization. Mengembalikan null bila PAT kosong atau belum
 * tersimpan, atau bila loadPat melempar. Pemanggil berhenti sebelum fetch dipanggil.
 */
async function loadUsablePat(loadPat: JiraLoadPat): Promise<string | null> {
  let pat: string | null;
  try {
    pat = await loadPat();
  } catch {
    pat = null;
  }
  return pat === null || pat.trim() === '' ? null : pat;
}

/**
 * Satu-satunya jalur request baca. Hanya GET, tanpa body. PAT kosong atau belum tersimpan berhenti
 * sebelum fetch dipanggil.
 */
async function getJson(
  loadPat: JiraLoadPat,
  fetchFn: JiraFetchFn,
  path: string,
): Promise<ClientResult<unknown>> {
  const pat = await loadUsablePat(loadPat);
  if (pat === null) {
    return fail({ kind: 'http', status: 401, duplicateTitle: false }, JIRA_CLIENT_MESSAGES.patMissing);
  }

  let response: JiraFetchResponse;
  try {
    response = await fetchFn(JIRA_BASE_URL + path, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${pat}`,
      },
    });
  } catch {
    return fail({ kind: 'network' }, JIRA_CLIENT_MESSAGES.network);
  }

  if (response.status !== 200) return httpFailure(response.status);
  if (typeof response.json !== 'function') {
    return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.badResponse);
  }
  try {
    return { ok: true, value: await response.json() };
  } catch {
    return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.badResponse);
  }
}

/** Membaca body JSON galat tanpa melempar. Mengembalikan null bila tidak ada atau tidak bisa dibaca. */
async function readErrorBody(response: JiraFetchResponse): Promise<unknown> {
  if (typeof response.json !== 'function') return null;
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/** Nama field dari body 400 Jira: `{ "errors": { "<field>": "<pesan>" } }`. */
function rejectedFieldNames(body: unknown): string[] {
  if (!isRecord(body) || !isRecord(body.errors)) return [];
  return Object.keys(body.errors).filter((name) => FIELD_NAME_PATTERN.test(name));
}

/**
 * Jalur tulis: POST JSON dengan PAT. Respons sukses Jira untuk pembuatan issue adalah 201.
 * Body hanya berisi data issue. PAT tidak pernah ikut di body.
 */
async function postJson(
  loadPat: JiraLoadPat,
  fetchFn: JiraFetchFn,
  path: string,
  body: unknown,
  translate400?: (errorBody: unknown) => string | null,
): Promise<ClientResult<unknown>> {
  const pat = await loadUsablePat(loadPat);
  if (pat === null) {
    return fail({ kind: 'http', status: 401, duplicateTitle: false }, JIRA_CLIENT_MESSAGES.patMissing);
  }

  let response: JiraFetchResponse;
  try {
    response = await fetchFn(JIRA_BASE_URL + path, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${pat}`,
      },
      body: JSON.stringify(body),
    });
  } catch {
    return fail({ kind: 'network' }, JIRA_CLIENT_MESSAGES.network);
  }

  if (response.status === 201) {
    try {
      return { ok: true, value: typeof response.json === 'function' ? await response.json() : null };
    } catch {
      return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.badResponse);
    }
  }

  if (response.status === 400 && translate400) {
    const errorBody = await readErrorBody(response);
    const translated = translate400(errorBody);
    if (translated !== null) {
      return fail({ kind: 'http', status: 400, duplicateTitle: false }, `HTTP 400: ${translated}`);
    }
    return writeFailure({ status: 400, json: async () => errorBody }, pat, false);
  }
  return writeFailure(response, pat, false);
}

/** Merapikan teks dari gateway: spasi, token Bearer, PAT, dan panjang dibatasi agar aman tampil. */
function safeGatewayText(value: string, pat: string): string {
  let text = value.replace(/\s+/g, ' ').trim().replace(/Bearer\s+\S+/gi, 'Bearer ***');
  if (pat !== '') text = text.split(pat).join('***');
  return text.length > 80 ? `${text.slice(0, 80)}...` : text;
}

/**
 * Respons 401 gateway (bukan error Jira standar) berbentuk `{ code, reason, message }`.
 * Mengembalikan "<reason> - <message>" yang sudah dirapikan, atau null bila bentuknya lain.
 */
function gatewayDetail(body: unknown, pat: string): string | null {
  if (!isRecord(body) || body.code === undefined) return null;
  if (typeof body.reason !== 'string' || typeof body.message !== 'string') return null;
  const reason = safeGatewayText(body.reason, pat);
  const message = safeGatewayText(body.message, pat);
  if (reason === '' || message === '') return null;
  return `${reason} - ${message}`;
}

/**
 * Kegagalan jalur tulis dengan status HTTP di depan pesan (Requirement 98.7), contoh
 * `HTTP 400: Jira menolak field: customfield_11904`. Nama langkah ditambahkan pemanggil
 * (store/scenarioJira.ts), jadi tidak ada di sini. Pesan tidak memuat PAT.
 * `withDetail`: sertakan errorMessages Jira pada 400 tanpa nama field.
 */
async function writeFailure<T>(
  response: JiraFetchResponse,
  pat: string,
  withDetail: boolean,
): Promise<ClientResult<T>> {
  const status = response.status;
  const error: ConfluenceError = { kind: 'http', status, duplicateTitle: false };
  if (status === 400) {
    const body = await readErrorBody(response);
    const fields = rejectedFieldNames(body);
    const detail = withDetail ? errorMessagesOf(body) : '';
    const message =
      fields.length > 0
        ? JIRA_CLIENT_MESSAGES.badRequestFields(fields)
        : detail !== ''
          ? `${JIRA_CLIENT_MESSAGES.badRequest}: ${detail}`
          : JIRA_CLIENT_MESSAGES.badRequest;
    return fail(error, `HTTP 400: ${message}`);
  }
  if (status === 401) {
    const gateway = gatewayDetail(await readErrorBody(response), pat);
    const message = gateway !== null ? `${gateway} (gateway)` : JIRA_CLIENT_MESSAGES.unauthorized;
    return fail(error, `HTTP 401: ${message}`);
  }
  if (status === 403) return fail(error, `HTTP 403: ${JIRA_CLIENT_MESSAGES.forbidden}`);
  if (status === 404) return fail(error, `HTTP 404: ${JIRA_CLIENT_MESSAGES.notFound}`);
  return fail(error, JIRA_CLIENT_MESSAGES.httpStatus(status));
}

/** Pesan errorMessages dari body 400 Jira, digabung. Kosong bila tidak ada. */
function errorMessagesOf(body: unknown): string {
  if (!isRecord(body) || !Array.isArray(body.errorMessages)) return '';
  return body.errorMessages
    .filter((m): m is string => typeof m === 'string' && m.trim() !== '')
    .map((m) => m.trim())
    .join('; ');
}

/**
 * POST /rest/agile/1.0/epic/{epicKey}/issue. Sukses 204 tanpa body, jadi body tidak dibaca.
 * PAT hanya di header Authorization.
 */
async function postEpicLink(
  pat: string,
  fetchFn: JiraFetchFn,
  epicKey: string,
  issueKey: string,
): Promise<ClientResult<null>> {
  let response: JiraFetchResponse;
  try {
    response = await fetchFn(`${JIRA_BASE_URL}/rest/agile/1.0/epic/${encodeURIComponent(epicKey)}/issue`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${pat}`,
      },
      body: JSON.stringify({ issues: [issueKey] }),
    });
  } catch {
    return fail({ kind: 'network' }, JIRA_CLIENT_MESSAGES.network);
  }
  if (response.status === 204) return { ok: true, value: null };
  return writeFailure(response, pat, true);
}

/**
 * Fallback penautan (Requirement 98.6): PUT /rest/api/2/issue/{issueKey} dengan
 * `{"fields":{"customfield_10100":"<epicKey>"}}`. Sukses 204 tanpa body.
 */
async function putEpicLinkField(
  pat: string,
  fetchFn: JiraFetchFn,
  epicKey: string,
  issueKey: string,
): Promise<ClientResult<null>> {
  let response: JiraFetchResponse;
  try {
    response = await fetchFn(`${JIRA_BASE_URL}/rest/api/2/issue/${encodeURIComponent(issueKey)}`, {
      method: 'PUT',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${pat}`,
      },
      body: JSON.stringify({ fields: { [JIRA_EPIC_LINK_FIELD]: epicKey } }),
    });
  } catch {
    return fail({ kind: 'network' }, JIRA_CLIENT_MESSAGES.network);
  }
  if (response.status === 204 || response.status === 200) return { ok: true, value: null };
  return writeFailure(response, pat, true);
}

/** Status POST agile yang memicu fallback PUT (Requirement 98.6). Status lain, mis. 400, tidak. */
const EPIC_LINK_FALLBACK_STATUSES = [401, 403, 404];

/** Menggabungkan dua kegagalan menjadi satu pesan yang menyebut kedua percobaan dan status masing-masing. */
function bothAttemptsFailed(
  agile: { message: string },
  edit: { error: ConfluenceError; message: string },
): ClientResult<null> {
  return fail(edit.error, `Agile API: ${agile.message}; edit issue: ${edit.message}`);
}

const SEARCH_FIELDS = 'summary,created,updated,assignee,reporter,priority,status,resolutiondate';

/** Batas jumlah Test Set yang dibaca per epic. */
export const JIRA_MAX_TEST_SETS = 200;
/** Ukuran halaman maksimum untuk daftar Test dan Test Set. */
export const JIRA_MAX_PAGE_SIZE = 100;
/** Pengaman jumlah halaman agar paging tidak berputar tanpa akhir. */
const MAX_SEARCH_PAGES = 500;

/** Menjadikan teks literal JQL: escape backslash dan tanda kutip ganda. */
function jqlQuote(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** GET /rest/api/2/search dengan JQL apa adanya (tanpa ORDER BY tambahan) dan field tertentu. */
async function searchRaw(
  loadPat: JiraLoadPat,
  fetchFn: JiraFetchFn,
  jql: string,
  startAt: number,
  maxResults: number,
  fields: string,
): Promise<ClientResult<{ total: number; issues: Record<string, unknown>[] }>> {
  const r = await getJson(
    loadPat,
    fetchFn,
    `/rest/api/2/search?jql=${encodeURIComponent(jql)}&startAt=${startAt}&maxResults=${maxResults}&fields=${fields}`,
  );
  if (!r.ok) return r;
  if (!isRecord(r.value) || !Array.isArray(r.value.issues)) {
    return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.badResponse);
  }
  const issues = r.value.issues.filter(isRecord);
  const total = typeof r.value.total === 'number' && r.value.total >= 0 ? r.value.total : issues.length;
  return { ok: true, value: { total, issues } };
}

async function fetchTestPage(
  loadPat: JiraLoadPat,
  fetchFn: JiraFetchFn,
  testSetKey: string,
  startAt: number,
  maxResults: number,
): Promise<ClientResult<JiraTestPage>> {
  if (typeof testSetKey !== 'string' || !ISSUE_KEY_PATTERN.test(testSetKey)) {
    return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.invalidKey);
  }
  const start = Math.max(0, Math.trunc(startAt) || 0);
  const max = Math.min(JIRA_MAX_PAGE_SIZE, Math.max(0, Math.trunc(maxResults) || 0));
  const jql = `issue in testSetTests(${jqlQuote(testSetKey)}) ORDER BY key ASC`;
  const r = await searchRaw(loadPat, fetchFn, jql, start, max, 'key');
  if (!r.ok) return r;
  const keys: string[] = [];
  for (const issue of r.value.issues) {
    const key = nonEmptyString(issue.key);
    if (key !== null && ISSUE_KEY_PATTERN.test(key)) keys.push(key);
  }
  return { ok: true, value: { total: r.value.total, keys, startAt: start } };
}

/** Menerjemahkan body 400 pembuatan defect ke pesan yang bisa ditindaklanjuti. null bila tak dikenali. */
function translateDefect400(body: unknown): string | null {
  if (!isRecord(body)) return null;
  const errors = isRecord(body.errors) ? body.errors : {};
  const text = `${Object.keys(errors).join(' ')} ${Object.values(errors).join(' ')} ${errorMessagesOf(body)}`.toLowerCase();
  if (text.includes('assignee')) return JIRA_CLIENT_MESSAGES.assigneeNotFound;
  if (text.includes('parent')) return JIRA_CLIENT_MESSAGES.parentNotSubTask;
  if (text.includes('priority')) return JIRA_CLIENT_MESSAGES.priorityInvalid;
  if (text.includes('customfield')) return JIRA_CLIENT_MESSAGES.requiredFieldMissing;
  return null;
}

async function createDefect(
  loadPat: JiraLoadPat,
  fetchFn: JiraFetchFn,
  input: JiraCreateDefectInput,
): Promise<ClientResult<string>> {
  const parent = typeof input.parentKey === 'string' ? parseJiraIssueKey(input.parentKey) : null;
  const project = parent === null ? null : jiraProjectCode(parent);
  if (parent === null || project === null) {
    return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.invalidKey);
  }
  const summary = nonEmptyString(input.summary);
  if (summary === null) return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.summaryMissing);
  const priority = nonEmptyString(input.priorityName);
  const issueType = nonEmptyString(input.issueTypeName);
  if (priority === null || issueType === null) {
    return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.defectConfigMissing);
  }
  const assignee = nonEmptyString(input.assigneePn);
  const body = {
    fields: {
      ...(input.extraFields ?? {}),
      project: { key: project },
      issuetype: { name: issueType },
      parent: { key: parent },
      summary,
      description: input.description,
      ...(assignee !== null ? { assignee: { name: assignee } } : {}),
      priority: { name: priority },
    },
  };
  const r = await postJson(loadPat, fetchFn, '/rest/api/2/issue', body, translateDefect400);
  if (!r.ok) return r;
  const key = isRecord(r.value) ? nonEmptyString(r.value.key) : null;
  if (key === null || !ISSUE_KEY_PATTERN.test(key)) {
    return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.badResponse);
  }
  return { ok: true, value: key };
}

/** Ringkasan galat lampiran per status HTTP. Murni, tanpa data sensitif. */
export function attachmentFailureText(status: number): string {
  if (status === 400) return 'permintaan lampiran ditolak';
  if (status === 401) return 'PAT tidak valid';
  if (status === 403) return 'tidak punya izin melampirkan';
  if (status === 404) return 'tiket tidak ditemukan';
  if (status === 413) return 'berkas terlalu besar';
  if (status >= 500) return 'galat server Jira';
  return 'gagal melampirkan';
}

function attachmentHttpFailure(status: number): ClientResult<null> {
  return fail(
    { kind: 'http', status, duplicateTitle: false },
    `HTTP ${status}: ${attachmentFailureText(status)}`,
  );
}

async function attach(
  loadPat: JiraLoadPat,
  fetchFn: JiraFetchFn,
  { issueKey, fileUri, fileName, mimeType }: JiraAddAttachmentInput,
  uploader?: AttachmentUploader,
): Promise<ClientResult<null>> {
  if (typeof issueKey !== 'string' || !ISSUE_KEY_PATTERN.test(issueKey)) {
    return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.invalidKey);
  }
  const pat = await loadUsablePat(loadPat);
  if (pat === null) {
    return fail({ kind: 'http', status: 401, duplicateTitle: false }, JIRA_CLIENT_MESSAGES.patMissing);
  }
  const url = `${JIRA_BASE_URL}/rest/api/2/issue/${encodeURIComponent(issueKey)}/attachments`;
  if (uploader) {
    try {
      const res = await uploader({
        url,
        fileUri,
        fileName,
        mimeType,
        headers: { Accept: 'application/json', Authorization: `Bearer ${pat}`, 'X-Atlassian-Token': 'no-check' },
      });
      if (res.status === 200) return { ok: true, value: null };
      return attachmentHttpFailure(res.status);
    } catch {
      return fail({ kind: 'network' }, JIRA_CLIENT_MESSAGES.attachNetwork);
    }
  }
  const form = new FormData();
  // React Native menerima objek { uri, name, type } sebagai bagian berkas.
  form.append('file', { uri: fileUri, name: fileName, type: mimeType } as unknown as Blob);
  let response: JiraFetchResponse;
  try {
    response = await fetchFn(url, {
      method: 'POST',
      // Tanpa Content-Type: fetch mengisi boundary multipart sendiri.
      headers: { Accept: 'application/json', Authorization: `Bearer ${pat}`, 'X-Atlassian-Token': 'no-check' },
      body: form,
    });
  } catch {
    return fail({ kind: 'network' }, JIRA_CLIENT_MESSAGES.attachNetwork);
  }
  if (response.status === 200) return { ok: true, value: null };
  return attachmentHttpFailure(response.status);
}

/** Nilai teks field select/cascading ({ value, child }) atau string/angka. null bila kosong. */
function fieldText(v: unknown): string | null {
  if (typeof v === 'string') return nonEmptyString(v);
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (isRecord(v)) return nonEmptyString(v.value) ?? nonEmptyString(v.name);
  if (Array.isArray(v)) {
    const parts = v.map(fieldText).filter((p): p is string => p !== null);
    return parts.length > 0 ? parts.join(', ') : null;
  }
  return null;
}

/** URL hanya diterima bila berada di JIRA_BASE_URL, agar PAT tidak pernah dikirim ke host lain. */
function jiraHostUrl(v: unknown): string | null {
  const url = nonEmptyString(v);
  if (url === null || !url.startsWith(`${JIRA_BASE_URL}/`)) return null;
  return url;
}

function toIssueDetail(value: unknown, key: string, extraIds: string[]): JiraIssueDetail | null {
  if (!isRecord(value) || !isRecord(value.fields)) return null;
  const f = value.fields;
  const nameOf = (v: unknown): string => (isRecord(v) ? (nonEmptyString(v.name) ?? '') : '');
  let assignee: JiraIssueDetail['assignee'] = null;
  if (isRecord(f.assignee)) {
    const name = nonEmptyString(f.assignee.name);
    if (name !== null) assignee = { name, displayName: nonEmptyString(f.assignee.displayName) ?? name };
  }
  const reporter = isRecord(f.reporter)
    ? (nonEmptyString(f.reporter.displayName) ?? nonEmptyString(f.reporter.name) ?? '')
    : '';
  const attachments: JiraIssueDetail['attachments'] = [];
  if (Array.isArray(f.attachment)) {
    for (const a of f.attachment) {
      if (!isRecord(a)) continue;
      const filename = nonEmptyString(a.filename);
      if (filename === null) continue;
      const id = typeof a.id === 'string' || typeof a.id === 'number' ? String(a.id) : '';
      attachments.push({
        id,
        filename,
        mimeType: nonEmptyString(a.mimeType),
        content: jiraHostUrl(a.content),
        size: typeof a.size === 'number' && Number.isFinite(a.size) && a.size >= 0 ? a.size : null,
        thumbnail: jiraHostUrl(a.thumbnail),
      });
    }
  }
  const customFields: Record<string, string | null> = {};
  for (const id of extraIds) customFields[id] = fieldText(f[id]);
  return {
    key: nonEmptyString(value.key) ?? key,
    summary: typeof f.summary === 'string' ? f.summary : '',
    description: typeof f.description === 'string' ? f.description : '',
    status: nameOf(f.status),
    priority: nameOf(f.priority),
    assignee,
    reporter,
    created: typeof f.created === 'string' ? f.created : '',
    updated: typeof f.updated === 'string' ? f.updated : '',
    attachments,
    parentKey: isRecord(f.parent) ? nonEmptyString(f.parent.key) : null,
    customFields,
  };
}

const DETAIL_FIELDS = 'summary,description,status,priority,assignee,reporter,created,updated,attachment,issuetype,parent';

/** Jalur tulis tanpa body respons: PUT atau DELETE dengan PAT. Sukses bila status ada di `okStatuses`. */
async function sendNoContent(
  loadPat: JiraLoadPat,
  fetchFn: JiraFetchFn,
  method: 'PUT' | 'DELETE',
  key: string,
  body: unknown,
  okStatuses: number[],
  forbiddenMessage: string,
): Promise<ClientResult<null>> {
  const pat = await loadUsablePat(loadPat);
  if (pat === null) {
    return fail({ kind: 'http', status: 401, duplicateTitle: false }, JIRA_CLIENT_MESSAGES.patMissing);
  }
  let response: JiraFetchResponse;
  try {
    response = await fetchFn(`${JIRA_BASE_URL}/rest/api/2/issue/${encodeURIComponent(key)}`, {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${pat}`,
        ...(method === 'PUT' ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(method === 'PUT' ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    return fail({ kind: 'network' }, JIRA_CLIENT_MESSAGES.network);
  }
  if (okStatuses.includes(response.status)) return { ok: true, value: null };
  const error: ConfluenceError = { kind: 'http', status: response.status, duplicateTitle: false };
  if (response.status === 403) return fail(error, `HTTP 403: ${forbiddenMessage}`);
  if (response.status === 404) return fail(error, `HTTP 404: ${JIRA_CLIENT_MESSAGES.issueNotFound}`);
  if (response.status === 400) {
    const errorBody = await readErrorBody(response);
    const translated = translateDefect400(errorBody);
    if (translated !== null) return fail(error, `HTTP 400: ${translated}`);
    return writeFailure({ status: 400, json: async () => errorBody }, pat, true);
  }
  return writeFailure(response, pat, false);
}

// ---- createEpic (Phase 11 Requirement 26) ----

/** Field Epic dari createmeta, sudah dinormalkan dari dua bentuk respons. */
type EpicMetaField = {
  id: string;
  name: string | null;
  required: boolean;
  hasDefaultValue: boolean;
  schemaCustom: string | null;
};
type EpicMeta = { issueTypeId: string; fields: EpicMetaField[] };
type EpicFailure = { error: ConfluenceError; message: string };
type EpicMetaAttempt = { kind: 'ok'; meta: EpicMeta } | { kind: 'fallback' } | ({ kind: 'fail' } & EpicFailure);

/** Tipe custom field Epic Name di Jira Software (cadangan bila nama field berbeda). */
const EPIC_NAME_SCHEMA = 'com.pyxis.greenhopper.jira:gh-epic-label';
const CREATEMETA_PAGE_SIZE = 100;
/** Pengaman paging createmeta baru. */
const CREATEMETA_MAX_PAGES = 10;
/** Status endpoint createmeta baru yang memicu cadangan createmeta lama (Jira sebelum 8.4). */
const CREATEMETA_FALLBACK_STATUSES = [404, 405];
/** Field wajib yang diisi aplikasi sendiri atau oleh Jira (reporter = pengguna PAT). */
const EPIC_SELF_FILLED_FIELDS = ['project', 'issuetype', 'summary', 'reporter'];
/** Status yang diberi awalan `HTTP <status>:` pada pesan createEpic, sama dengan writeFailure. */
const EPIC_PREFIXED_STATUSES = [400, 401, 403, 404];

const isEpicTypeName = (name: string | null): boolean =>
  name !== null && name.toLowerCase() === JIRA_EPIC_ISSUE_TYPE.toLowerCase();

const isEpicNameLabel = (name: string | null): boolean =>
  name !== null && name.toLowerCase() === JIRA_EPIC_NAME_FIELD_NAME.toLowerCase();

/** Kegagalan createEpic dengan status HTTP di depan pesan (pola jalur tulis). PAT kosong tetap apa adanya. */
function epicFailure<T>({ error, message }: EpicFailure): ClientResult<T> {
  if (
    error.kind === 'http' &&
    EPIC_PREFIXED_STATUSES.includes(error.status) &&
    message !== JIRA_CLIENT_MESSAGES.patMissing &&
    !message.startsWith('HTTP ')
  ) {
    return fail(error, `HTTP ${error.status}: ${message}`);
  }
  return fail(error, message);
}

function toEpicMetaField(entry: unknown, fallbackId: string | null): EpicMetaField | null {
  if (!isRecord(entry)) return null;
  const id = nonEmptyString(entry.fieldId) ?? nonEmptyString(entry.key) ?? fallbackId;
  if (id === null) return null;
  const schema = isRecord(entry.schema) ? entry.schema : {};
  return {
    id,
    name: nonEmptyString(entry.name),
    required: entry.required === true,
    hasDefaultValue: entry.hasDefaultValue === true,
    schemaCustom: nonEmptyString(schema.custom),
  };
}

/** Nama field yang aman ditampilkan: hanya karakter umum, dibatasi 60, plus id field bila berbeda. */
function epicFieldLabel(field: EpicMetaField): string {
  const name = (field.name ?? '')
    .replace(/[^A-Za-z0-9 _\-/().]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  const id = FIELD_NAME_PATTERN.test(field.id) ? field.id : '';
  if (name !== '' && id !== '' && name !== id) return `${name} (${id})`;
  return name !== '' ? name : id !== '' ? id : '?';
}

/**
 * Createmeta Jira 8.4+: GET /rest/api/2/issue/createmeta/{projectKey}/issuetypes/{issueTypeId}
 * (berhalaman, `values`). 404/405, JSON tak terbaca, atau bentuk lain: minta cadangan.
 */
async function readEpicMetaPaged(
  loadPat: JiraLoadPat,
  fetchFn: JiraFetchFn,
  projectKey: string,
  issueTypeId: string,
): Promise<EpicMetaAttempt> {
  const fields: EpicMetaField[] = [];
  let startAt = 0;
  for (let page = 0; page < CREATEMETA_MAX_PAGES; page += 1) {
    const r = await getJson(
      loadPat,
      fetchFn,
      `/rest/api/2/issue/createmeta/${encodeURIComponent(projectKey)}/issuetypes/${encodeURIComponent(issueTypeId)}` +
        `?startAt=${startAt}&maxResults=${CREATEMETA_PAGE_SIZE}`,
    );
    if (!r.ok) {
      if (r.error.kind === 'bad_response') return { kind: 'fallback' };
      if (r.error.kind === 'http' && CREATEMETA_FALLBACK_STATUSES.includes(r.error.status)) {
        return { kind: 'fallback' };
      }
      return { kind: 'fail', error: r.error, message: r.message };
    }
    if (!isRecord(r.value) || !Array.isArray(r.value.values)) return { kind: 'fallback' };
    const values: unknown[] = r.value.values;
    for (const entry of values) {
      const field = toEpicMetaField(entry, null);
      if (field !== null) fields.push(field);
    }
    startAt += values.length;
    const total = typeof r.value.total === 'number' ? r.value.total : null;
    const isLast = r.value.isLast;
    if (values.length === 0 || isLast === true || (total !== null && startAt >= total)) break;
    if (isLast !== false && total === null) break;
  }
  // Epic tanpa satu field pun tidak masuk akal (summary selalu ada): anggap bentuk tidak dikenali.
  if (fields.length === 0) return { kind: 'fallback' };
  return { kind: 'ok', meta: { issueTypeId, fields } };
}

/**
 * Createmeta lama: GET /rest/api/2/issue/createmeta?projectKeys=..&issuetypeNames=Epic&expand=...
 * Daftar projects kosong atau 404: project tidak ditemukan. Tanpa tipe Epic: pesan tipe tidak tersedia.
 */
async function readEpicMetaLegacy(
  loadPat: JiraLoadPat,
  fetchFn: JiraFetchFn,
  projectKey: string,
): Promise<ClientResult<EpicMeta>> {
  const r = await getJson(
    loadPat,
    fetchFn,
    `/rest/api/2/issue/createmeta?projectKeys=${encodeURIComponent(projectKey)}` +
      `&issuetypeNames=${encodeURIComponent(JIRA_EPIC_ISSUE_TYPE)}&expand=projects.issuetypes.fields`,
  );
  const badResponse = fail<EpicMeta>({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.badResponse);
  if (!r.ok) {
    if (r.error.kind === 'http' && r.error.status === 404) {
      return fail(r.error, `HTTP 404: ${JIRA_CLIENT_MESSAGES.projectNotFound(projectKey)}`);
    }
    return epicFailure(r);
  }
  if (!isRecord(r.value) || !Array.isArray(r.value.projects)) return badResponse;
  const project = r.value.projects.filter(isRecord).find((p) => nonEmptyString(p.key) === projectKey);
  if (project === undefined) {
    return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.projectNotFound(projectKey));
  }
  if (!Array.isArray(project.issuetypes)) return badResponse;
  const epic = project.issuetypes.filter(isRecord).find((t) => isEpicTypeName(nonEmptyString(t.name)));
  if (epic === undefined) {
    return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.epicTypeMissing(projectKey));
  }
  const issueTypeId =
    typeof epic.id === 'number' && Number.isFinite(epic.id) ? String(epic.id) : nonEmptyString(epic.id);
  if (issueTypeId === null || !isRecord(epic.fields)) return badResponse;
  const fields: EpicMetaField[] = [];
  for (const [id, entry] of Object.entries(epic.fields)) {
    const field = toEpicMetaField(entry, id);
    if (field !== null) fields.push(field);
  }
  if (fields.length === 0) return badResponse;
  return { ok: true, value: { issueTypeId, fields } };
}

/** Id Epic Name dari listFields, hanya bila field itu ada di createmeta (ada di screen pembuatan). */
async function epicNameIdFromFieldList(
  loadPat: JiraLoadPat,
  fetchFn: JiraFetchFn,
  meta: EpicMeta,
): Promise<string | null> {
  const r = await getJson(loadPat, fetchFn, '/rest/api/2/field');
  const items = r.ok ? parseFieldList(r.value) : null;
  const id = items?.find((f) => isEpicNameLabel(f.name))?.id ?? null;
  return id !== null && meta.fields.some((f) => f.id === id) ? id : null;
}

async function createEpicIssue(
  loadPat: JiraLoadPat,
  fetchFn: JiraFetchFn,
  input: JiraCreateEpicInput,
): Promise<ClientResult<string>> {
  const projectKey = input.projectKey;
  if (typeof projectKey !== 'string' || !JIRA_PROJECT_KEY_PATTERN.test(projectKey)) {
    return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.projectKeyInvalid);
  }
  const summary = nonEmptyString(input.summary);
  if (summary === null) return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.epicSummaryMissing);
  const months = nonEmptyString(input.workingMonths);

  // 1. Id tipe issue Epic. 404 atau bentuk tak dikenali: id dicari dari createmeta lama.
  const types = await getJson(loadPat, fetchFn, '/rest/api/2/issuetype');
  let epicTypeId: string | null = null;
  if (types.ok) {
    epicTypeId = parseNamedList(types.value)?.find((t) => isEpicTypeName(t.name))?.id ?? null;
  } else if (!(types.error.kind === 'bad_response' || (types.error.kind === 'http' && types.error.status === 404))) {
    return epicFailure(types);
  }

  // 2. Field Epic dari createmeta baru, cadangan createmeta lama.
  let meta: EpicMeta | null = null;
  if (epicTypeId !== null) {
    const attempt = await readEpicMetaPaged(loadPat, fetchFn, projectKey, epicTypeId);
    if (attempt.kind === 'fail') return epicFailure(attempt);
    if (attempt.kind === 'ok') meta = attempt.meta;
  }
  if (meta === null) {
    const legacy = await readEpicMetaLegacy(loadPat, fetchFn, projectKey);
    if (!legacy.ok) return legacy;
    meta = legacy.value;
  }
  const epicMeta = meta;

  // 3. Field yang bisa diisi aplikasi. Field wajib lain: gagal tanpa request tulis.
  let epicNameId =
    epicMeta.fields.find((f) => isEpicNameLabel(f.name) || f.schemaCustom === EPIC_NAME_SCHEMA)?.id ?? null;
  const unfillable = (): EpicMetaField[] =>
    epicMeta.fields.filter(
      (f) =>
        f.required &&
        !f.hasDefaultValue &&
        !EPIC_SELF_FILLED_FIELDS.includes(f.id) &&
        f.id !== epicNameId &&
        f.id !== JIRA_WORKING_MONTHS_FIELD,
    );
  if (epicNameId === null && unfillable().length > 0) {
    epicNameId = await epicNameIdFromFieldList(loadPat, fetchFn, epicMeta);
  }
  const missing = unfillable();
  if (missing.length > 0) {
    return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.epicRequiredFields(missing.map(epicFieldLabel)));
  }
  const workingMonthsRequired = epicMeta.fields.some((f) => f.id === JIRA_WORKING_MONTHS_FIELD && f.required);
  if (workingMonthsRequired && months === null) {
    return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.workingMonthsMissing);
  }

  // 4. POST /rest/api/2/issue.
  const fields: Record<string, unknown> = {
    project: { key: projectKey },
    issuetype: { id: epicMeta.issueTypeId },
    summary,
  };
  if (epicNameId !== null) fields[epicNameId] = summary;
  // Cascading select: objek pilihan tanpa child, sama dengan createTestIssue (Requirement 98.5).
  if (workingMonthsRequired) fields[JIRA_WORKING_MONTHS_FIELD] = { value: months };

  const r = await postJson(loadPat, fetchFn, '/rest/api/2/issue', { fields });
  if (!r.ok) return r;
  const key = isRecord(r.value) ? nonEmptyString(r.value.key) : null;
  if (key === null || !ISSUE_KEY_PATTERN.test(key)) {
    return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.badResponse);
  }
  return { ok: true, value: key };
}

/**
 * Klien Jira. loadPat dan fetchFn disuntikkan agar tes bisa memakai fetch palsu
 * dan PAT palsu. Pemanggil produksi memberi loadPat = () => jiraCredentials.load(personalNumber).
 */
export function createJiraClient(
  loadPat: JiraLoadPat,
  fetchFn: JiraFetchFn,
  options?: JiraClientOptions,
): JiraClient {
  const uploader = options?.uploader;
  const badResponse = <T>(): ClientResult<T> =>
    fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.badResponse);

  return {
    async getMyself() {
      const r = await getJson(loadPat, fetchFn, '/rest/api/2/myself');
      if (!r.ok) return r;
      if (!isRecord(r.value)) return badResponse();
      const displayName = nonEmptyString(r.value.displayName) ?? nonEmptyString(r.value.name);
      return { ok: true, value: { displayName } };
    },

    async getIssue(key) {
      if (typeof key !== 'string' || !ISSUE_KEY_PATTERN.test(key)) {
        return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.invalidKey);
      }
      const r = await getJson(
        loadPat,
        fetchFn,
        `/rest/api/2/issue/${encodeURIComponent(key)}?fields=issuetype,summary`,
      );
      if (!r.ok) return r;
      if (!isRecord(r.value) || !isRecord(r.value.fields)) return badResponse();
      const issueType = r.value.fields.issuetype;
      const issueTypeName = isRecord(issueType) ? nonEmptyString(issueType.name) : null;
      if (issueTypeName === null) return badResponse();
      const summary = nonEmptyString(r.value.fields.summary) ?? '';
      return {
        ok: true,
        value: { key: nonEmptyString(r.value.key) ?? key, summary, issueTypeName },
      };
    },

    async listFields() {
      const r = await getJson(loadPat, fetchFn, '/rest/api/2/field');
      if (!r.ok) return r;
      const items = parseFieldList(r.value);
      return items === null ? badResponse() : { ok: true, value: items };
    },

    async listIssueTypes() {
      const r = await getJson(loadPat, fetchFn, '/rest/api/2/issuetype');
      if (!r.ok) return r;
      const items = parseNamedList(r.value);
      return items === null ? badResponse() : { ok: true, value: items };
    },

    async listPriorities() {
      const r = await getJson(loadPat, fetchFn, '/rest/api/2/priority');
      if (!r.ok) return r;
      const items = parseNamedList(r.value);
      return items === null ? badResponse() : { ok: true, value: items };
    },

    async listStatuses() {
      const r = await getJson(loadPat, fetchFn, '/rest/api/2/status');
      if (!r.ok) return r;
      const items = parseNamedList(r.value);
      if (items === null) return badResponse();
      const seen = new Set<string>();
      const unique = items.filter((item) => {
        if (seen.has(item.name)) return false;
        seen.add(item.name);
        return true;
      });
      return { ok: true, value: unique };
    },

    async createEpic(input) {
      return createEpicIssue(loadPat, fetchFn, input);
    },

    async createTestSet({ epicKey, epicSummary, existingTestSetKey }) {
      // Idempotent (Requirement 93.7): key yang sudah tersimpan dikembalikan tanpa request tulis.
      const existing = nonEmptyString(existingTestSetKey);
      if (existing !== null) return { ok: true, value: existing };

      if (typeof epicKey !== 'string' || !ISSUE_KEY_PATTERN.test(epicKey)) {
        return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.invalidKey);
      }
      const summaryText = nonEmptyString(epicSummary);
      if (summaryText === null) {
        return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.epicSummaryMissing);
      }

      const projectKey = epicKey.slice(0, epicKey.indexOf('-'));
      const body = {
        fields: {
          project: { key: projectKey },
          issuetype: { name: JIRA_TEST_SET_ISSUE_TYPE },
          summary: `TS - ${summaryText}`,
        },
      };

      const r = await postJson(loadPat, fetchFn, '/rest/api/2/issue', body);
      if (!r.ok) return r;
      const createdKey = isRecord(r.value) ? nonEmptyString(r.value.key) : null;
      if (createdKey === null || !ISSUE_KEY_PATTERN.test(createdKey)) return badResponse();
      return { ok: true, value: createdKey };
    },

    async linkIssueToEpic({ epicKey, issueKey }) {
      if (
        typeof epicKey !== 'string' ||
        !ISSUE_KEY_PATTERN.test(epicKey) ||
        typeof issueKey !== 'string' ||
        !ISSUE_KEY_PATTERN.test(issueKey)
      ) {
        return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.invalidKey);
      }
      const pat = await loadUsablePat(loadPat);
      if (pat === null) {
        return fail({ kind: 'http', status: 401, duplicateTitle: false }, JIRA_CLIENT_MESSAGES.patMissing);
      }
      const agile = await postEpicLink(pat, fetchFn, epicKey, issueKey);
      if (agile.ok) return agile;
      if (agile.error.kind !== 'http' || !EPIC_LINK_FALLBACK_STATUSES.includes(agile.error.status)) {
        return agile;
      }
      const edit = await putEpicLinkField(pat, fetchFn, epicKey, issueKey);
      if (edit.ok) return edit;
      return bothAttemptsFailed(agile, edit);
    },

    async createTestIssue({ testSetKey, workingMonths, testCases, onCreated }) {
      const created: JiraCreatedTestIssue[] = [];
      const failWith = (error: ConfluenceError, message: string): JiraCreateTestIssueResult => ({
        ok: false,
        created,
        error,
        message,
      });

      if (typeof testSetKey !== 'string' || !ISSUE_KEY_PATTERN.test(testSetKey)) {
        return failWith({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.invalidKey);
      }
      const months = nonEmptyString(workingMonths);
      if (months === null) {
        return failWith({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.workingMonthsMissing);
      }

      const projectKey = testSetKey.slice(0, testSetKey.indexOf('-'));
      for (const tc of testCases) {
        const body = {
          fields: {
            project: { key: projectKey },
            issuetype: { name: JIRA_TEST_ISSUE_TYPE },
            summary: tc.name,
            [JIRA_EXPECTED_RESULT_FIELD]: tc.expectedResult,
            // Cascading select: Jira meminta objek pilihan, bukan teks (Requirement 98.5). Tanpa child.
            [JIRA_WORKING_MONTHS_FIELD]: { value: months },
            [JIRA_TEST_TYPE_FIELD]: { value: JIRA_TEST_TYPE_CUCUMBER },
            [JIRA_CUCUMBER_SCENARIO_FIELD]: toGherkin({
              steps: tc.steps,
              expectedResult: tc.expectedResult,
              title: tc.name,
            }),
            // TODO: verifikasi di Jira sungguhan. Di sini dikirim sebagai array berisi key Test Set.
            // Bentuk nilai field ini (array string atau bentuk lain) belum diuji terhadap Jira.
            [JIRA_TEST_SETS_FIELD]: [testSetKey],
          },
        };

        const r = await postJson(loadPat, fetchFn, '/rest/api/2/issue', body);
        if (!r.ok) return failWith(r.error, r.message);
        const key = isRecord(r.value) ? nonEmptyString(r.value.key) : null;
        if (key === null || !ISSUE_KEY_PATTERN.test(key)) {
          return failWith({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.badResponse);
        }
        created.push({ tcId: tc.id, key });
        onCreated(tc.id, key);
      }
      return { ok: true, created };
    },
    async searchIssues({ jql, startAt, maxResults }) {
      const base = typeof jql === 'string' ? jql.trim() : '';
      if (base === '') return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.jqlMissing);
      const query = /\border\s+by\b/i.test(base) ? base : `${base} ORDER BY created DESC`;
      const start = Math.max(0, Math.trunc(startAt) || 0);
      const max = Math.max(1, Math.trunc(maxResults) || 1);
      const r = await getJson(
        loadPat,
        fetchFn,
        `/rest/api/2/search?jql=${encodeURIComponent(query)}&startAt=${start}&maxResults=${max}&fields=${SEARCH_FIELDS}`,
      );
      if (!r.ok) return r;
      if (!isRecord(r.value) || !Array.isArray(r.value.issues)) return badResponse();
      const issues = r.value.issues.map(toIssueRow);
      const total = typeof r.value.total === 'number' && r.value.total >= 0 ? r.value.total : issues.length;
      return { ok: true, value: { total, issues } };
    },
    async searchTestSetsByEpic(epicKey) {
      if (typeof epicKey !== 'string' || !ISSUE_KEY_PATTERN.test(epicKey)) {
        return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.invalidKey);
      }
      const jql = `"Epic Link" = ${jqlQuote(epicKey)} AND issuetype = ${jqlQuote(JIRA_TEST_SET_ISSUE_TYPE)} ORDER BY key ASC`;
      const sets: JiraTestSetItem[] = [];
      const seen = new Set<string>();
      let startAt = 0;
      for (let page = 0; page < MAX_SEARCH_PAGES && sets.length < JIRA_MAX_TEST_SETS; page += 1) {
        const size = Math.min(JIRA_MAX_PAGE_SIZE, JIRA_MAX_TEST_SETS - sets.length);
        const r = await searchRaw(loadPat, fetchFn, jql, startAt, size, 'summary');
        if (!r.ok) return r;
        for (const issue of r.value.issues) {
          const key = nonEmptyString(issue.key);
          if (key === null || !ISSUE_KEY_PATTERN.test(key) || seen.has(key)) continue;
          seen.add(key);
          const f = isRecord(issue.fields) ? issue.fields : {};
          sets.push({ key, summary: typeof f.summary === 'string' ? f.summary : '' });
          if (sets.length >= JIRA_MAX_TEST_SETS) break;
        }
        startAt += r.value.issues.length;
        if (r.value.issues.length === 0 || startAt >= r.value.total) break;
      }
      return { ok: true, value: sets };
    },
    async listTestsInTestSet(testSetKey, startAt, maxResults) {
      return fetchTestPage(loadPat, fetchFn, testSetKey, startAt, Math.max(1, Math.trunc(maxResults) || 1));
    },
    async countTestsInTestSet(testSetKey) {
      const r = await fetchTestPage(loadPat, fetchFn, testSetKey, 0, 0);
      return r.ok ? { ok: true, value: r.value.total } : r;
    },
    async searchUsers({ query }) {
      const q = typeof query === 'string' ? query.trim() : '';
      if (q === '') return { ok: true, value: [] };
      const r = await getJson(
        loadPat,
        fetchFn,
        `/rest/api/2/user/search?username=${encodeURIComponent(q)}&maxResults=10`,
      );
      if (!r.ok) return r;
      if (!Array.isArray(r.value)) return badResponse();
      const hits: JiraUserHit[] = [];
      for (const entry of r.value) {
        if (!isRecord(entry)) continue;
        const name = nonEmptyString(entry.name);
        if (name === null) continue;
        hits.push({ name, displayName: nonEmptyString(entry.displayName) ?? name });
      }
      return { ok: true, value: hits };
    },
    async pickIssues({ query, currentJql }) {
      const q = typeof query === 'string' ? query.trim() : '';
      if (q === '') return { ok: true, value: [] };
      const jql =
        typeof currentJql === 'string' && currentJql.trim() !== '' ? currentJql.trim() : JIRA_PICKER_TASK_JQL;
      const r = await getJson(
        loadPat,
        fetchFn,
        `/rest/api/2/issue/picker?query=${encodeURIComponent(q)}&currentJQL=${encodeURIComponent(jql)}` +
          '&showSubTasks=false&showSubTaskParent=false',
      );
      if (!r.ok) return r;
      const issues = parsePickerIssues(r.value);
      return issues === null ? badResponse() : { ok: true, value: issues };
    },
    async createDefectIssue(input) {
      return createDefect(loadPat, fetchFn, input);
    },
    async addAttachment(input) {
      return attach(loadPat, fetchFn, input, uploader);
    },
    async getIssueDetail({ key, extraFieldIds }) {
      if (typeof key !== 'string' || !ISSUE_KEY_PATTERN.test(key)) {
        return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.invalidKey);
      }
      const extra = [...new Set((extraFieldIds ?? []).filter((id) => typeof id === 'string' && id.trim() !== ''))];
      const fields = [DETAIL_FIELDS, ...extra.map((id) => encodeURIComponent(id))].join(',');
      const r = await getJson(loadPat, fetchFn, `/rest/api/2/issue/${encodeURIComponent(key)}?fields=${fields}`);
      if (!r.ok) return r;
      const detail = toIssueDetail(r.value, key, extra);
      return detail === null ? badResponse() : { ok: true, value: detail };
    },
    async updateIssue({ key, fields }) {
      if (typeof key !== 'string' || !ISSUE_KEY_PATTERN.test(key)) {
        return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.invalidKey);
      }
      if (!isRecord(fields) || Object.keys(fields).length === 0) return { ok: true, value: null };
      return sendNoContent(loadPat, fetchFn, 'PUT', key, { fields }, [204, 200], JIRA_CLIENT_MESSAGES.forbiddenUpdate);
    },
    async deleteIssue(key) {
      if (typeof key !== 'string' || !ISSUE_KEY_PATTERN.test(key)) {
        return fail({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.invalidKey);
      }
      return sendNoContent(loadPat, fetchFn, 'DELETE', key, undefined, [204], JIRA_CLIENT_MESSAGES.forbiddenDelete);
    },
    async createDefectIssues({ items, onCreated, onAttached }) {
      const created: JiraCreatedDefect[] = [];
      const skipped: string[] = [];
      for (const item of items) {
        if (nonEmptyString(item.existingKey) !== null) {
          skipped.push(item.id);
          continue;
        }
        const r = await createDefect(loadPat, fetchFn, item);
        if (!r.ok) return { ok: false, created, skipped, error: r.error, message: r.message };
        created.push({ id: item.id, key: r.value, attachmentFailed: false });
        onCreated(item.id, r.value);
        if (item.attachment) {
          const a = await attach(loadPat, fetchFn, { issueKey: r.value, ...item.attachment }, uploader);
          if (a.ok) onAttached?.(item.id, r.value);
          else created[created.length - 1].attachmentFailed = true;
        }
      }
      return { ok: true, created, skipped };
    },
  };
}
