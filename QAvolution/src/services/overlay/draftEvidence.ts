// Phase 6: operasi murni pada draft hasil run untuk evidence overlay.
// Dipakai ScenarioFlow agar penghapusan evidence di layar konfirmasi bertahan
// ketika tester kembali ke run lewat "Ubah hasil" (O-3, R10.3).
import type { OutboxDraft } from './outbox';

/**
 * Menghapus satu evidence dari draft. Hanya entri evidence yang berubah; `result` tidak disentuh.
 * Mengembalikan draft yang sama (referensi identik) bila test case atau evidence tidak ditemukan.
 * File di disk tidak dihapus.
 */
export function removeEvidenceFromDraft(
  draft: OutboxDraft,
  testCaseId: string,
  evidenceId: string,
): OutboxDraft {
  const entry = draft[testCaseId];
  if (!entry) return draft;
  if (!entry.evidence.some((e) => e.id === evidenceId)) return draft;
  return {
    ...draft,
    [testCaseId]: { ...entry, evidence: entry.evidence.filter((e) => e.id !== evidenceId) },
  };
}
