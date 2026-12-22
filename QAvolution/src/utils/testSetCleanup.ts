// Phase 11 Requirement 14.2 sampai 14.5 (Doc Trasher): perencanaan dan penjalan penghapusan Test
// massal dalam Test Set. Tanpa React dan tanpa jaringan sendiri: klien Jira disuntikkan.
// Aturan:
// - Test dibaca per Test Set dengan paging, lalu dihapus dengan konkurensi kecil (maks. 3).
// - 404 saat menghapus berarti sudah tidak ada (notFound), jadi mengulang proses aman.
// - 401/403 menghentikan seluruh proses (PAT atau izin bermasalah). Item yang sedang berjalan selesai.
// - Pembatalan menghentikan pengambilan item baru. Item yang sedang berjalan selesai.
// - Test Set hanya dihapus bila mode 'testsAndSet', semua Test-nya deleted/notFound, dan tidak dibatalkan.
// - Tidak pernah melempar. Pesan galat berasal dari klien Jira dan tidak memuat PAT.
import type { ClientResult, ConfluenceError } from '../services/confluence';

export type CleanupMode = 'testsOnly' | 'testsAndSet';
export type TestDeleteOutcome = 'deleted' | 'notFound' | 'failed';
export type CleanupStopReason = 'cancelled' | 'auth' | 'error';

/** Konkurensi maksimum penghapusan. */
export const CLEANUP_MAX_CONCURRENCY = 3;
/** Ukuran halaman saat membaca Test dalam Test Set. */
export const CLEANUP_PAGE_SIZE = 100;
/** Pengaman jumlah halaman per Test Set agar paging tidak berputar tanpa akhir. */
const MAX_LIST_PAGES = 500;

export type CleanupTestSetInput = { key: string; testKeys: string[] };
export type CleanupPlanSet = { key: string; testKeys: string[]; deleteSet: boolean };
export type CleanupPlan = {
  mode: CleanupMode;
  sets: CleanupPlanSet[];
  totalTests: number;
  totalSets: number;
  /** Jumlah operasi hapus yang direncanakan: semua Test ditambah Test Set bila mode 'testsAndSet'. */
  totalOperations: number;
};

/** Menyusun rencana. Key Test dalam satu Test Set dibuat unik. Test Set dihapus hanya pada 'testsAndSet'. */
export function planCleanup(testSets: CleanupTestSetInput[], mode: CleanupMode): CleanupPlan {
  const sets: CleanupPlanSet[] = [];
  const seenSets = new Set<string>();
  let totalTests = 0;
  for (const set of testSets) {
    if (typeof set?.key !== 'string' || set.key === '' || seenSets.has(set.key)) continue;
    seenSets.add(set.key);
    const testKeys = [...new Set((Array.isArray(set.testKeys) ? set.testKeys : []).filter((k) => typeof k === 'string' && k !== ''))];
    totalTests += testKeys.length;
    sets.push({ key: set.key, testKeys, deleteSet: mode === 'testsAndSet' });
  }
  const totalSets = mode === 'testsAndSet' ? sets.length : 0;
  return { mode, sets, totalTests, totalSets, totalOperations: totalTests + totalSets };
}

/** Bagian klien Jira yang dipakai (JiraClient memenuhinya). */
export type CleanupClient = {
  listTestsInTestSet(
    testSetKey: string,
    startAt: number,
    maxResults: number,
  ): Promise<ClientResult<{ total: number; keys: string[]; startAt: number }>>;
  deleteIssue(key: string): Promise<ClientResult<null>>;
};

/** Token pembatalan. Kompatibel dengan AbortSignal (`aborted`) dan dengan createCancelToken (`cancelled`). */
export type CleanupCancel = { readonly cancelled?: boolean; readonly aborted?: boolean };

export function createCancelToken(): { cancelled: boolean; cancel: () => void } {
  const token = {
    cancelled: false,
    cancel: () => {
      token.cancelled = true;
    },
  };
  return token;
}

export type CleanupProgress = { done: number; total: number; current: string | null };

export type CleanupFailure = { key: string; message: string };

export type CleanupSetResult = {
  key: string;
  /** Jumlah Test yang terbaca di Test Set. */
  total: number;
  deleted: number;
  notFound: number;
  failed: number;
  /** true: Test Set terhapus (atau sudah tidak ada). false: penghapusan dicoba dan gagal. 'skipped': tidak dicoba. */
  setDeleted: boolean | 'skipped';
  /** Alasan Test Set dilewati atau gagal dihapus, atau alasan pembacaan Test gagal. */
  reason?: string;
  /** Diisi bila proses untuk Test Set ini tidak selesai penuh. */
  stopped?: CleanupStopReason;
  /** Test yang gagal dihapus, untuk diulang. */
  failures: CleanupFailure[];
};

export type CleanupSummary = {
  mode: CleanupMode;
  sets: CleanupSetResult[];
  total: number;
  deleted: number;
  notFound: number;
  failed: number;
  setsDeleted: number;
  /** Alasan seluruh proses berhenti: dibatalkan atau galat PAT/izin. */
  stopped?: 'cancelled' | 'auth';
  message?: string;
  startedAt: number;
  finishedAt: number;
};

export type RunCleanupInput = {
  client: CleanupClient;
  testSetKeys: string[];
  mode: CleanupMode;
  /** Default 3, dibatasi 1 sampai 3. */
  concurrency?: number;
  onProgress?: (progress: CleanupProgress) => void;
  /** Token pembatalan (createCancelToken atau AbortSignal). */
  signal?: CleanupCancel;
  now?: () => number;
};

function isAuthError(error: ConfluenceError): boolean {
  return (error.kind === 'http' && (error.status === 401 || error.status === 403)) || error.kind === 'sso_rejected';
}

function isNotFound(error: ConfluenceError): boolean {
  return error.kind === 'http' && error.status === 404;
}

function clampConcurrency(value: number | undefined): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : CLEANUP_MAX_CONCURRENCY;
  return Math.min(CLEANUP_MAX_CONCURRENCY, Math.max(1, n));
}

type Stop = { reason: 'cancelled' | 'auth'; message?: string };

type ListedSet = {
  key: string;
  testKeys: string[];
  /** Pembacaan gagal atau tidak lengkap: Test Set tidak diproses. */
  listError?: { reason: CleanupStopReason; message: string };
};

/**
 * Menjalankan pembersihan. Urutan: baca semua Test per Test Set, hapus Test per Test Set dengan pool
 * kecil, lalu hapus Test Set (bila mode dan hasil mengizinkan). Test Set diproses satu per satu.
 */
export async function runCleanup(input: RunCleanupInput): Promise<CleanupSummary> {
  const now = input.now ?? Date.now;
  const startedAt = safeNow(now);
  const mode = input.mode;
  const concurrency = clampConcurrency(input.concurrency);
  const results: CleanupSetResult[] = [];
  // Disimpan di objek dan dibaca lewat getStop agar TypeScript tidak mempersempit tipe di closure.
  const state: { stop: Stop | null } = { stop: null };
  const getStop = (): Stop | null => state.stop;

  const isCancelled = (): boolean => input.signal?.cancelled === true || input.signal?.aborted === true;
  const checkStop = (): boolean => {
    if (state.stop === null && isCancelled()) state.stop = { reason: 'cancelled' };
    return state.stop !== null;
  };

  let done = 0;
  let total = 0;
  const report = (current: string | null): void => {
    try {
      input.onProgress?.({ done, total, current });
    } catch {
      // Kegagalan callback tampilan tidak boleh menghentikan penghapusan.
    }
  };

  try {
    // Fase 1: baca semua Test per Test Set.
    const setKeys = [...new Set((Array.isArray(input.testSetKeys) ? input.testSetKeys : []).filter((k) => typeof k === 'string' && k !== ''))];
    const listed: ListedSet[] = [];
    for (const key of setKeys) {
      if (checkStop()) {
        listed.push({ key, testKeys: [], listError: { reason: getStop()?.reason ?? 'cancelled', message: '' } });
        continue;
      }
      const r = await listAllTests(input.client, key);
      if (r.ok) {
        listed.push({ key, testKeys: r.keys });
        continue;
      }
      if (r.auth) state.stop = { reason: 'auth', message: r.message };
      listed.push({ key, testKeys: [], listError: { reason: r.auth ? 'auth' : 'error', message: r.message } });
    }

    const plan = planCleanup(
      listed.filter((s) => s.listError === undefined).map((s) => ({ key: s.key, testKeys: s.testKeys })),
      mode,
    );
    total = plan.totalOperations;
    const planByKey = new Map(plan.sets.map((s) => [s.key, s]));
    report(null);

    // Fase 2: hapus per Test Set, sesuai urutan masukan.
    for (const item of listed) {
      const result: CleanupSetResult = {
        key: item.key,
        total: item.testKeys.length,
        deleted: 0,
        notFound: 0,
        failed: 0,
        setDeleted: 'skipped',
        failures: [],
      };
      results.push(result);

      if (item.listError !== undefined) {
        result.stopped = item.listError.reason;
        if (item.listError.message !== '') result.reason = item.listError.message;
        continue;
      }
      const set = planByKey.get(item.key);
      if (set === undefined) continue;

      let attempted = 0;
      let next = 0;
      const worker = async (): Promise<void> => {
        for (;;) {
          if (checkStop()) return;
          const index = next;
          next += 1;
          if (index >= set.testKeys.length) return;
          const testKey = set.testKeys[index];
          attempted += 1;
          const outcome = await deleteOne(input.client, testKey);
          if (outcome.kind === 'deleted') result.deleted += 1;
          else if (outcome.kind === 'notFound') result.notFound += 1;
          else {
            result.failed += 1;
            result.failures.push({ key: testKey, message: outcome.message });
            if (outcome.auth && state.stop === null) state.stop = { reason: 'auth', message: outcome.message };
          }
          done += 1;
          report(testKey);
        }
      };
      const workers = Math.min(concurrency, set.testKeys.length);
      await Promise.all(Array.from({ length: workers }, () => worker()));

      let stoppedHere = attempted < set.testKeys.length;
      if (set.deleteSet) {
        if (result.failed > 0) {
          result.reason = `${result.failed} Test gagal dihapus, Test Set dilewati`;
        } else if (checkStop() || attempted < set.testKeys.length) {
          result.reason = getStop()?.reason === 'auth' ? 'Proses dihentikan karena PAT atau izin' : 'Proses dibatalkan, Test Set dilewati';
          stoppedHere = true;
        } else {
          const r = await safeDelete(input.client, item.key);
          done += 1;
          if (r.ok || isNotFound(r.error)) {
            result.setDeleted = true;
          } else {
            result.setDeleted = false;
            result.reason = r.message;
            if (isAuthError(r.error)) {
              if (state.stop === null) state.stop = { reason: 'auth', message: r.message };
              stoppedHere = true;
            }
          }
          report(item.key);
        }
      }
      const stopNow = getStop();
      if (stoppedHere && stopNow !== null) result.stopped = stopNow.reason;
    }
  } catch {
    // Pengaman terakhir: fungsi ini tidak boleh melempar. Hasil sebagian tetap dikembalikan.
  }

  const sum = (pick: (s: CleanupSetResult) => number): number => results.reduce((n, s) => n + pick(s), 0);
  const finalStop = getStop();
  return {
    mode,
    sets: results,
    total: sum((s) => s.total),
    deleted: sum((s) => s.deleted),
    notFound: sum((s) => s.notFound),
    failed: sum((s) => s.failed),
    setsDeleted: results.filter((s) => s.setDeleted === true).length,
    ...(finalStop !== null ? { stopped: finalStop.reason } : {}),
    ...(finalStop?.message ? { message: finalStop.message } : {}),
    startedAt,
    finishedAt: safeNow(now),
  };
}

function safeNow(now: () => number): number {
  try {
    const v = now();
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

type ListOutcome =
  | { ok: true; keys: string[] }
  | { ok: false; auth: boolean; message: string };

/** Membaca semua key Test dengan paging. Tidak lengkap (kurang dari total) dianggap galat. */
async function listAllTests(client: CleanupClient, testSetKey: string): Promise<ListOutcome> {
  const keys: string[] = [];
  const seen = new Set<string>();
  let startAt = 0;
  let total = 0;
  try {
    for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
      const r = await client.listTestsInTestSet(testSetKey, startAt, CLEANUP_PAGE_SIZE);
      if (!r.ok) return { ok: false, auth: isAuthError(r.error), message: r.message };
      total = r.value.total;
      for (const k of r.value.keys) {
        if (!seen.has(k)) {
          seen.add(k);
          keys.push(k);
        }
      }
      startAt += r.value.keys.length;
      if (r.value.keys.length === 0 || startAt >= total) break;
    }
  } catch {
    return { ok: false, auth: false, message: 'Gagal membaca daftar Test' };
  }
  if (keys.length < total) {
    return { ok: false, auth: false, message: 'Daftar Test tidak lengkap, Test Set dilewati' };
  }
  return { ok: true, keys };
}

type DeleteOutcome =
  | { kind: 'deleted' }
  | { kind: 'notFound' }
  | { kind: 'failed'; message: string; auth: boolean };

async function safeDelete(client: CleanupClient, key: string): Promise<ClientResult<null>> {
  try {
    return await client.deleteIssue(key);
  } catch {
    return { ok: false, error: { kind: 'network' }, message: 'Gagal menghubungi Jira' };
  }
}

async function deleteOne(client: CleanupClient, key: string): Promise<DeleteOutcome> {
  const r = await safeDelete(client, key);
  if (r.ok) return { kind: 'deleted' };
  if (isNotFound(r.error)) return { kind: 'notFound' };
  return { kind: 'failed', message: r.message, auth: isAuthError(r.error) };
}
