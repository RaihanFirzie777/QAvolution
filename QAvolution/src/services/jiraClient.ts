// Phase 9 Requirement 92.3, 93, 97.1, dan 98.1: klien REST Jira.
// Fungsi baca (getMyself, getIssue, listFields, listIssueTypes) hanya memakai GET.
// Fungsi tulis adalah createTestSet dan createTestIssue (POST /rest/api/2/issue) dan linkIssueToEpic
// (POST /rest/agile/1.0/epic/{epicKey}/issue). Semuanya hanya dipanggil dari alur SC Page, bukan dari
// layar tes koneksi.
// Test Set dibuat tanpa field Epic Link (Jira menolak customfield_10100 karena tidak ada di screen).
// Penautan ke epic dilakukan terpisah lewat linkIssueToEpic (Requirement 98.1, 98.4). Bila POST agile
// gagal 401/403/404, dicoba PUT /rest/api/2/issue/{key} dengan customfield_10100 (Requirement 98.6).
// Working Months dan Test Type adalah cascading select, dikirim sebagai { value } (Requirement 98.5).
// Pesan gagal jalur tulis diawali `HTTP <status>:`; nama langkah ditambahkan store/scenarioJira.ts (98.7).
// PAT diambil lewat loadPat (penyimpanan jiraCredentials), lalu dikirim sebagai
// `Authorization: Bearer`. PAT tidak pernah masuk ke body, pesan, hasil, atau log.
// Tanpa throw: kegagalan dikembalikan sebagai ClientResult. Host tetap JIRA_BASE_URL (jira.bri.co.id).
import type { ClientResult, ConfluenceError } from './confluence';
import { toGherkin } from '../utils/gherkin';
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
  httpStatus: (status: number) => `Jira mengembalikan HTTP ${status}`,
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

export type JiraIssueSummary = { key: string; summary: string; issueTypeName: string };
export type JiraNamedItem = { id: string; name: string };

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

/**
 * Hasil createTestIssue. `created` selalu berisi key yang sudah berhasil dibuat, termasuk saat gagal
 * di tengah jalan. TC setelah kegagalan tidak dicoba.
 */
export type JiraCreateTestIssueResult =
  | { ok: true; created: JiraCreatedTestIssue[] }
  | { ok: false; created: JiraCreatedTestIssue[]; error: ConfluenceError; message: string };

export interface JiraReadClient {
  getMyself(): Promise<ClientResult<{ displayName: string | null }>>;
  getIssue(key: string): Promise<ClientResult<JiraIssueSummary>>;
  listFields(): Promise<ClientResult<JiraNamedItem[]>>;
  listIssueTypes(): Promise<ClientResult<JiraNamedItem[]>>;
}

export interface JiraClient extends JiraReadClient {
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

/**
 * Klien Jira. loadPat dan fetchFn disuntikkan agar tes bisa memakai fetch palsu
 * dan PAT palsu. Pemanggil produksi memberi loadPat = () => jiraCredentials.load(personalNumber).
 */
export function createJiraClient(loadPat: JiraLoadPat, fetchFn: JiraFetchFn): JiraClient {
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
      const items = parseNamedList(r.value);
      return items === null ? badResponse() : { ok: true, value: items };
    },

    async listIssueTypes() {
      const r = await getJson(loadPat, fetchFn, '/rest/api/2/issuetype');
      if (!r.ok) return r;
      const items = parseNamedList(r.value);
      return items === null ? badResponse() : { ok: true, value: items };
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
  };
}
