// Tes koneksi Jira memakai PAT (Phase 9, Requirement 21).
// fetchFn disuntikkan agar tes bisa memakai fetch palsu. Fungsi ini tidak pernah melempar
// kesalahan ke pemanggil, dan hasilnya tidak pernah memuat PAT.

export const JIRA_BASE_URL = 'https://jira.bri.co.id';
export const JIRA_MYSELF_URL = `${JIRA_BASE_URL}/rest/api/2/myself`;

export type JiraFailureReason = 'unauthorized' | 'network' | 'unknown';

export type JiraConnectionResult = { ok: true } | { ok: false; reason: JiraFailureReason };

/** Bagian dari Response yang dipakai: hanya status HTTP. */
export type JiraFetchResponse = { status: number };

export type JiraFetchFn = (url: string, init?: RequestInit) => Promise<JiraFetchResponse>;

/**
 * Memanggil GET /rest/api/2/myself dengan `Authorization: Bearer <pat>`.
 * - 200: ok.
 * - 401 dan 403: unauthorized.
 * - fetchFn melempar (jaringan putus, DNS, timeout): network.
 * - status lain: unknown.
 */
export async function testJiraConnection(
  fetchFn: JiraFetchFn,
  pat: string,
): Promise<JiraConnectionResult> {
  let status: number;
  try {
    const response = await fetchFn(JIRA_MYSELF_URL, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${pat}`,
      },
    });
    status = response.status;
  } catch {
    return { ok: false, reason: 'network' };
  }

  if (status === 200) return { ok: true };
  if (status === 401 || status === 403) return { ok: false, reason: 'unauthorized' };
  return { ok: false, reason: 'unknown' };
}
