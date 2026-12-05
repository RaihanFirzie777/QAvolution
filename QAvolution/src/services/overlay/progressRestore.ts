// Phase 6: memilih progres awal saat overlay dimulai.
// Snapshot hanya dipakai bila untuk project dan daftar test case yang sama persis.
import type { ProgressState } from './progress';

export function isRestorable(saved: ProgressState, projectId: string, ids: string[]): boolean {
  return (
    saved.projectId === projectId &&
    saved.testCaseIds.length === ids.length &&
    saved.testCaseIds.every((id, i) => id === ids[i])
  );
}

/**
 * Urutan prioritas: snapshot tersimpan (proses sempat dimatikan), lalu progres di memori dari
 * overlay sebelumnya pada run yang sama (tester kembali dari konfirmasi lewat "Ubah hasil").
 * Mengembalikan null bila tidak ada yang cocok, sehingga run baru mulai dari 0.
 */
export function chooseInitialProgress(
  saved: ProgressState | null,
  carried: ProgressState | null,
  projectId: string,
  ids: string[],
): ProgressState | null {
  if (saved && isRestorable(saved, projectId, ids)) return saved;
  if (carried && isRestorable(carried, projectId, ids)) return carried;
  return null;
}
