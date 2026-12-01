// Phase 6: serialisasi dan penyimpanan snapshot progres overlay.
// Handle penyimpanan selalu berupa port (tidak mengimpor AsyncStorage), sehingga test memakai port palsu.

import type { ProgressState } from './progress';

export const PROGRESS_STORAGE_KEY = 'qavolution.overlayRun.v1';

export interface ProgressStoragePort {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export function serializeProgress(state: ProgressState): string {
  return JSON.stringify(state);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}

function isNonNegInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

// Mengembalikan null untuk input yang bukan snapshot valid. Tidak pernah melempar.
export function parseProgress(raw: string | null | undefined): ProgressState | null {
  if (typeof raw !== 'string') return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const r = v as Record<string, unknown>;
  if (
    typeof r.projectId !== 'string' ||
    !isNonNegInt(r.revision) ||
    !isNonNegInt(r.index) ||
    !isNonNegInt(r.total) ||
    r.total < 1 ||
    !isStringArray(r.testCaseIds) ||
    !isStringArray(r.done) ||
    !(r.runDevice === null || typeof r.runDevice === 'string') ||
    typeof r.sensitiveWarningShown !== 'boolean' ||
    typeof r.updatedAt !== 'string'
  ) {
    return null;
  }
  const { testCaseIds, done } = r as { testCaseIds: string[]; done: string[] };
  if (testCaseIds.length !== r.total || r.index > r.total - 1) return null;
  const ids = new Set(testCaseIds);
  if (new Set(done).size !== done.length || !done.every((id) => ids.has(id))) return null;
  return {
    projectId: r.projectId,
    revision: r.revision,
    index: r.index,
    total: r.total,
    testCaseIds,
    done,
    runDevice: r.runDevice as string | null,
    sensitiveWarningShown: r.sensitiveWarningShown,
    updatedAt: r.updatedAt,
  };
}

export function createProgressStorage(port: ProgressStoragePort) {
  return {
    // Null bila kosong, tidak valid, atau pembacaan gagal.
    async load(): Promise<ProgressState | null> {
      try {
        return parseProgress(await port.getItem(PROGRESS_STORAGE_KEY));
      } catch {
        return null;
      }
    },
    // Melempar bila penulisan gagal agar pemanggil bisa menangani.
    async save(state: ProgressState): Promise<void> {
      await port.setItem(PROGRESS_STORAGE_KEY, serializeProgress(state));
    },
    async clear(): Promise<void> {
      await port.removeItem(PROGRESS_STORAGE_KEY);
    },
  };
}
