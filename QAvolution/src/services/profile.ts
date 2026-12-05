import { BRIAM_BASE_URL } from '../constants/config';

/**
 * Profile_Service: mengambil nama tampilan (Display_Name) pengguna dari BRIAM
 * (ForgeRock OpenAM) dengan token sesi.
 *
 * Alur:
 *  1. POST {base}/json/realms/root/users?_action=idFromSession -> user id
 *  2. GET  {base}/json/realms/root/users/{id}                  -> user record
 *  3. extractDisplayName(record)
 *
 * Kedua request memakai satu AbortController dengan total batas waktu 10 detik.
 * tokenId tidak pernah di-log, disimpan, atau dimasukkan ke pesan error.
 * Semua kegagalan menghasilkan null.
 */

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** Nama header cookie sesi BRIAM (dikonfirmasi via /json/serverinfo/*). */
const SESSION_HEADER = 'iPlanetDirectoryPro';

/** Versi API konservatif, sama dengan konvensi briam.ts. */
const ACCEPT_API_VERSION = 'resource=2.0, protocol=1.0';

const DEFAULT_TIMEOUT_MS = 10_000;

/** Ambil string dari nilai atribut (string atau array; elemen pertama dipakai), dipangkas. */
function attrValue(value: unknown): string {
  const v = Array.isArray(value) ? value[0] : value;
  return typeof v === 'string' ? v.trim() : '';
}

/**
 * Pure. Mengembalikan nilai pertama yang tidak kosong dari `cn`, `displayName`,
 * atau `givenName` + `sn` (digabung dengan spasi). Null bila semuanya kosong/tidak ada.
 */
export function extractDisplayName(record: unknown): string | null {
  if (record === null || typeof record !== 'object' || Array.isArray(record)) return null;
  const r = record as Record<string, unknown>;

  const cn = attrValue(r.cn);
  if (cn) return cn;

  const displayName = attrValue(r.displayName);
  if (displayName) return displayName;

  const fullName = [attrValue(r.givenName), attrValue(r.sn)].filter((s) => s !== '').join(' ');
  return fullName !== '' ? fullName : null;
}

/** Baca body JSON; null bila status non-2xx atau body bukan JSON. */
async function readJson(res: Response): Promise<unknown> {
  if (!res || !res.ok) return null;
  try {
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Mengambil Display_Name pengguna dari BRIAM. Mengembalikan null pada status non-2xx,
 * error jaringan, field yang hilang, nama kosong, atau melewati batas waktu total.
 */
export async function fetchDisplayName(
  tokenId: string,
  opts?: { fetchImpl?: FetchLike; baseUrl?: string; timeoutMs?: number },
): Promise<string | null> {
  if (typeof tokenId !== 'string' || tokenId === '') return null;

  const fetchImpl: FetchLike = opts?.fetchImpl ?? ((url, init) => fetch(url, init));
  const baseUrl = opts?.baseUrl ?? BRIAM_BASE_URL;
  const timeoutMs = opts?.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Menolak saat batas waktu habis, juga bila fetchImpl mengabaikan signal.
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error('timeout'));
    }, timeoutMs);
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept-API-Version': ACCEPT_API_VERSION,
    [SESSION_HEADER]: tokenId,
  };
  const usersUrl = `${baseUrl}/json/realms/root/users`;

  const run = async (): Promise<string | null> => {
    const idJson = await readJson(
      await fetchImpl(`${usersUrl}?_action=idFromSession`, {
        method: 'POST',
        headers,
        body: '{}',
        signal: controller.signal,
      }),
    );
    if (idJson === null || typeof idJson !== 'object') return null;
    const body = idJson as Record<string, unknown>;
    const rawId = typeof body.id === 'string' && body.id !== '' ? body.id : body._id;
    if (typeof rawId !== 'string' || rawId === '') return null;

    const record = await readJson(
      await fetchImpl(`${usersUrl}/${encodeURIComponent(rawId)}`, {
        method: 'GET',
        headers,
        signal: controller.signal,
      }),
    );
    return extractDisplayName(record);
  };

  try {
    return await Promise.race([run(), timeout]);
  } catch {
    // Jangan sertakan detail error (bisa memuat header/tokenId); cukup null.
    return null;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    timeout.catch(() => undefined);
  }
}
