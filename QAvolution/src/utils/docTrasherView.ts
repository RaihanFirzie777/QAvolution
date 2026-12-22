// Phase 11 Part 2 task 22.2 (Requirement 14.1 sampai 14.6): keputusan tampilan murni untuk layar Doc Trasher.
// Tanpa React dan tanpa jaringan sendiri. Teks tampilan disusun layar lewat i18n dari angka di sini.
import type { ConfluenceError } from '../services/confluence';
import { parseJiraEpicLink } from './jiraEpicLink';
import type { CleanupFailure, CleanupMode, CleanupSetResult, CleanupSummary } from './testSetCleanup';

/** Kata yang harus diketik user sebelum penghapusan (Requirement 14.4). */
export const CONFIRM_WORD = 'HAPUS';
/** Konkurensi pembacaan jumlah Test per Test Set. */
export const COUNT_CONCURRENCY = 3;
/** Batas baris galat yang ditampilkan di ringkasan hasil. */
export const RESULT_LIST_LIMIT = 5;

export type TrasherPhase = 'form' | 'running' | 'done';

export type EpicState =
  | { ok: true; key: string; message: null }
  | { ok: false; key: null; /** null bila kolom masih kosong (belum perlu menampilkan galat). */ message: string | null };

/** Validasi link epic seperti form project. Kolom kosong tidak menampilkan galat, tetapi tidak valid. */
export function epicState(link: string): EpicState {
  const r = parseJiraEpicLink(link);
  if (r.ok) return { ok: true, key: r.key, message: null };
  return { ok: false, key: null, message: typeof link === 'string' && link.trim() === '' ? null : r.message };
}

/** Tombol "Cari Test Set" aktif hanya bila PAT ada, link valid, dan layar tidak sibuk. */
export function canSearch(input: { patSaved: boolean | null; epicOk: boolean; busy: boolean }): boolean {
  return input.patSaved === true && input.epicOk && !input.busy;
}

/** Konfirmasi cocok bila teks (dipangkas, tanpa beda huruf besar kecil) sama dengan "HAPUS". */
export function isDeleteConfirmed(text: string): boolean {
  return typeof text === 'string' && text.trim().toUpperCase() === CONFIRM_WORD;
}

/** Baris Test Set. count: angka, undefined = sedang dihitung, null = gagal dibaca. */
export type TestSetRow = { key: string; summary: string; count: number | null | undefined };

export function toggleSelected(selected: readonly string[], key: string): string[] {
  return selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key];
}

export function selectAllKeys(rows: readonly TestSetRow[]): string[] {
  return rows.map((r) => r.key);
}

export function allSelected(rows: readonly TestSetRow[], selected: readonly string[]): boolean {
  return rows.length > 0 && rows.every((r) => selected.includes(r.key));
}

export type PlanTotals = {
  /** Jumlah Test pada Test Set terpilih (hanya yang jumlahnya diketahui). */
  tests: number;
  /** Jumlah Test Set yang akan dihapus: 0 pada 'testsOnly'. */
  testSets: number;
  /** Jumlah Test Set terpilih yang jumlah Test-nya belum diketahui. */
  unknown: number;
  /** Jumlah Test Set terpilih. */
  selected: number;
};

export function planTotals(rows: readonly TestSetRow[], selected: readonly string[], mode: CleanupMode): PlanTotals {
  const chosen = rows.filter((r) => selected.includes(r.key));
  let tests = 0;
  let unknown = 0;
  for (const r of chosen) {
    if (typeof r.count === 'number') tests += r.count;
    else unknown += 1;
  }
  return { tests, testSets: mode === 'testsAndSet' ? chosen.length : 0, unknown, selected: chosen.length };
}

/** Tombol hapus aktif: layar di fase form, minimal satu Test Set terpilih, dan semua jumlah sudah selesai dihitung. */
export function canStartDelete(input: { phase: TrasherPhase; rows: readonly TestSetRow[] | null; selected: readonly string[] }): boolean {
  if (input.phase !== 'form' || input.rows === null) return false;
  const chosen = input.rows.filter((r) => input.selected.includes(r.key));
  return chosen.length > 0 && chosen.every((r) => r.count !== undefined);
}

export function progressPercent(done: number, total: number): number {
  if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((done / total) * 100)));
}

/** 401/403 (atau SSO ditolak) berarti PAT atau izin bermasalah. */
export function isAuthFailure(error: ConfluenceError): boolean {
  return (error.kind === 'http' && (error.status === 401 || error.status === 403)) || error.kind === 'sso_rejected';
}

/** Test Set yang masih punya sisa: Test gagal, proses terhenti, atau Test Set gagal atau belum terhapus pada mode 'testsAndSet'. */
export function remainingSetKeys(summary: CleanupSummary): string[] {
  return summary.sets.filter((s) => setHasRemainder(s, summary.mode)).map((s) => s.key);
}

function setHasRemainder(s: CleanupSetResult, mode: CleanupMode): boolean {
  if (s.failed > 0 || s.stopped !== undefined || s.setDeleted === false) return true;
  return mode === 'testsAndSet' && s.setDeleted !== true;
}

export type ResultView = {
  deleted: number;
  notFound: number;
  failed: number;
  setsDeleted: number;
  /** Test Set yang tidak terhapus pada mode 'testsAndSet'; 0 pada 'testsOnly'. */
  setsSkipped: number;
  stopped: 'cancelled' | 'auth' | null;
  remaining: string[];
  canRetry: boolean;
  /** Tidak ada sisa dan tidak berhenti di tengah jalan. */
  allDone: boolean;
  failures: Array<CleanupFailure & { setKey: string }>;
  setReasons: Array<{ key: string; reason: string }>;
};

export function resultView(summary: CleanupSummary): ResultView {
  const remaining = remainingSetKeys(summary);
  const failures: ResultView['failures'] = [];
  const setReasons: ResultView['setReasons'] = [];
  for (const s of summary.sets) {
    for (const f of s.failures) failures.push({ ...f, setKey: s.key });
    if (s.reason) setReasons.push({ key: s.key, reason: s.reason });
  }
  return {
    deleted: summary.deleted,
    notFound: summary.notFound,
    failed: summary.failed,
    setsDeleted: summary.setsDeleted,
    setsSkipped: summary.mode === 'testsAndSet' ? summary.sets.filter((s) => s.setDeleted !== true).length : 0,
    stopped: summary.stopped ?? null,
    remaining,
    canRetry: remaining.length > 0,
    allDone: remaining.length === 0 && summary.stopped === undefined,
    failures,
    setReasons,
  };
}

/**
 * Menggabungkan hasil pengulangan ke hasil sebelumnya. Test Set yang diulang: angka berhasil dan sudah
 * tidak ada dijumlahkan, sisa gagal dan status Test Set diambil dari pengulangan terbaru.
 */
export function mergeSummaries(prev: CleanupSummary, next: CleanupSummary): CleanupSummary {
  const nextByKey = new Map(next.sets.map((s) => [s.key, s]));
  const sets: CleanupSetResult[] = prev.sets.map((p) => {
    const n = nextByKey.get(p.key);
    if (n === undefined) return p;
    const merged: CleanupSetResult = {
      key: p.key,
      total: Math.max(p.total, n.total),
      deleted: p.deleted + n.deleted,
      notFound: p.notFound + n.notFound,
      failed: n.failed,
      setDeleted: n.setDeleted,
      failures: n.failures,
    };
    if (n.reason !== undefined) merged.reason = n.reason;
    if (n.stopped !== undefined) merged.stopped = n.stopped;
    return merged;
  });
  const sum = (pick: (s: CleanupSetResult) => number): number => sets.reduce((acc, s) => acc + pick(s), 0);
  const result: CleanupSummary = {
    mode: prev.mode,
    sets,
    total: sum((s) => s.total),
    deleted: sum((s) => s.deleted),
    notFound: sum((s) => s.notFound),
    failed: sum((s) => s.failed),
    setsDeleted: sets.filter((s) => s.setDeleted === true).length,
    startedAt: prev.startedAt,
    finishedAt: next.finishedAt,
  };
  if (next.stopped !== undefined) result.stopped = next.stopped;
  if (next.message !== undefined) result.message = next.message;
  return result;
}

/** Menjalankan `fn` untuk tiap item dengan paling banyak `limit` berjalan bersamaan. Urutan hasil sama dengan masukan. */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  const size = Math.max(1, Math.trunc(Number.isFinite(limit) ? limit : 1));
  let next = 0;
  const worker = async (): Promise<void> => {
    for (;;) {
      const index = next;
      next += 1;
      if (index >= items.length) return;
      out[index] = await fn(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, () => worker()));
  return out;
}
