// Tes koneksi Jira memakai PAT (Phase 9, Requirement 21).
// fetchFn disuntikkan agar tes bisa memakai fetch palsu. Fungsi ini tidak pernah melempar
// kesalahan ke pemanggil, dan hasilnya tidak pernah memuat PAT.

export const JIRA_BASE_URL = 'https://jira.bri.co.id';
export const JIRA_MYSELF_URL = `${JIRA_BASE_URL}/rest/api/2/myself`;

export type JiraFailureReason = 'unauthorized' | 'network' | 'unknown';

/**
 * `displayName` bersifat opsional. Diisi saat respons 200 memuat nama tampilan (atau login
 * akun bila displayName kosong), agar UI bisa menampilkan "Connected as <nama>".
 */
export type JiraConnectionResult =
  | { ok: true; displayName?: string }
  | { ok: false; reason: JiraFailureReason };

/** Bagian dari Response yang dipakai: status HTTP dan, bila ada, body JSON. */
export type JiraFetchResponse = { status: number; json?: () => Promise<unknown> };

export type JiraFetchFn = (url: string, init?: RequestInit) => Promise<JiraFetchResponse>;

/**
 * Mengambil displayName, atau name (login) bila displayName kosong. Mengembalikan null bila
 * body tidak bisa dibaca. Fungsi ini tidak pernah melempar.
 */
async function readAccountName(response: JiraFetchResponse): Promise<string | null> {
  if (typeof response.json !== 'function') return null;
  try {
    const body: unknown = await response.json();
    if (typeof body !== 'object' || body === null) return null;
    const { displayName, name } = body as { displayName?: unknown; name?: unknown };
    for (const candidate of [displayName, name]) {
      if (typeof candidate === 'string' && candidate.trim() !== '') return candidate.trim();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Memanggil GET /rest/api/2/myself dengan `Authorization: Bearer <pat>`.
 * - 200: ok, dengan displayName bila tersedia.
 * - 401 dan 403: unauthorized.
 * - fetchFn melempar (jaringan putus, DNS, timeout): network.
 * - status lain: unknown.
 */
export async function testJiraConnection(
  fetchFn: JiraFetchFn,
  pat: string,
): Promise<JiraConnectionResult> {
  let response: JiraFetchResponse;
  try {
    response = await fetchFn(JIRA_MYSELF_URL, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${pat}`,
      },
    });
  } catch {
    return { ok: false, reason: 'network' };
  }

  if (response.status === 200) {
    const displayName = await readAccountName(response);
    return displayName === null ? { ok: true } : { ok: true, displayName };
  }
  if (response.status === 401 || response.status === 403) {
    return { ok: false, reason: 'unauthorized' };
  }
  return { ok: false, reason: 'unknown' };
}
