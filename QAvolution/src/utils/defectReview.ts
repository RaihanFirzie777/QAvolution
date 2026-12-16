// Phase 10 Part 3 (revisi) task 11.2: aturan murni langkah Review Defect_Wizard.
// Requirement 4.6, 5.1, 5.4, 5.7, 12.5. Tanpa React, tanpa jaringan, tidak mengubah masukan.

import { DEFECT_TITLE_MAX } from './defectWizard';
import { canDeleteGroup, defectReadiness, hasJiraKey, pendingDefects, type DefectGroup } from './defectGroup';

export type RenameDefectIdResult =
  | { ok: true; group: DefectGroup }
  | { ok: false; reason: 'empty' | 'duplicate' | 'locked' | 'notFound' };

/**
 * Mengganti Defect ID satu defect (di-trim). Ditolak bila kosong, sudah dipakai defect lain di kelompok
 * (tanpa peka huruf besar, sama seperti penandaan ganda saat impor), defect sudah ber-key, atau tidak ditemukan.
 * Nilai yang sama dengan Defect ID sekarang dikembalikan sebagai ok tanpa perubahan.
 */
export function renameDefectId(group: DefectGroup, fromId: string, toId: string): RenameDefectIdResult {
  const index = group.defects.findIndex((d) => d.defectId === fromId);
  if (index < 0) return { ok: false, reason: 'notFound' };
  const target = group.defects[index];
  if (hasJiraKey(target)) return { ok: false, reason: 'locked' };
  const next = toId.trim();
  if (next === '') return { ok: false, reason: 'empty' };
  if (next === target.defectId) return { ok: true, group };
  const norm = next.toUpperCase();
  const taken = group.defects.some((d, i) => i !== index && d.defectId.trim().toUpperCase() === norm);
  if (taken) return { ok: false, reason: 'duplicate' };
  const defects = group.defects.slice();
  defects[index] = { ...target, defectId: next };
  return { ok: true, group: { ...group, defects } };
}

/** Indeks yang valid untuk daftar sepanjang `length` (0 bila daftar kosong). */
export function clampIndex(index: number, length: number): number {
  if (length <= 0 || !Number.isFinite(index)) return 0;
  return Math.min(Math.max(0, Math.trunc(index)), length - 1);
}

/**
 * Indeks yang ditampilkan setelah defect di `removedIndex` dihapus dari daftar sepanjang `lengthBefore`.
 * Defect yang sedang dilihat tetap dilihat bila bukan yang dihapus; bila yang dihapus, tampil defect
 * berikutnya (atau sebelumnya bila yang dihapus yang terakhir).
 */
export function indexAfterRemove(currentIndex: number, removedIndex: number, lengthBefore: number): number {
  const lengthAfter = Math.max(0, lengthBefore - 1);
  const shifted = removedIndex < currentIndex ? currentIndex - 1 : currentIndex;
  return clampIndex(shifted, lengthAfter);
}

/** Jumlah defect tanpa key yang berstatus perlu dilengkapi (Req 5.7). */
export function incompleteCount(group: Pick<DefectGroup, 'defects'>, today?: string): number {
  return pendingDefects(group).filter((d) => defectReadiness(d, today).status === 'incomplete').length;
}

/** Judul dan Task SIT boleh diubah selama belum ada tiket dibuat (Req 12.5). */
export function canEditGroupHeader(group: Pick<DefectGroup, 'defects'>): boolean {
  return canDeleteGroup(group);
}

/** Judul kelompok valid: terisi setelah di-trim dan maksimal 120 karakter (sama dengan langkah Info). */
export function isValidGroupTitle(title: string): boolean {
  const t = title.trim();
  return t !== '' && t.length <= DEFECT_TITLE_MAX;
}

export type HeaderPatch = { title: string; sitTaskKey: string; sitTaskTitle: string };

/** Menerapkan judul dan Task SIT baru. Ditolak (kelompok apa adanya) bila sudah ada tiket atau judul tidak valid. */
export function applyGroupHeader(group: DefectGroup, patch: HeaderPatch): DefectGroup {
  if (!canEditGroupHeader(group) || !isValidGroupTitle(patch.title)) return group;
  return {
    ...group,
    title: patch.title.trim(),
    sitTaskKey: patch.sitTaskKey.trim().toUpperCase(),
    sitTaskTitle: patch.sitTaskTitle,
  };
}
