// Validasi PAT Jira sebelum disimpan (Phase 10, Requirement 50).
// Urutannya: tes koneksi dengan PAT yang diketik dulu, baru tulis ke SecureStore.
// PAT yang gagal tes tidak pernah ditulis, dan PAT lama tidak disentuh (tidak ada clear sebelum save).
// Hasil hanya memuat alasan konstan dan nama tampilan; tidak pernah memuat token.
import type { JiraConnectionResult } from './jira';

export type JiraPatFailureReason = 'blank' | 'unauthorized' | 'network' | 'unknown' | 'saveFailed';

export type JiraPatValidationResult =
  | { ok: true; displayName?: string }
  | { ok: false; reason: JiraPatFailureReason };

export interface JiraPatValidatorDeps {
  /** Tes koneksi dengan PAT (biasanya testJiraConnection dengan fetch global). */
  testConnection: (pat: string) => Promise<JiraConnectionResult>;
  /** Simpan PAT; false bila Personal Number tidak valid atau penyimpanan gagal. */
  save: (personalNumber: string, token: string) => Promise<boolean>;
}

/**
 * Menguji PAT Jira, lalu menyimpannya hanya bila tes berhasil.
 * - PAT kosong: ditolak tanpa panggilan jaringan.
 * - Tes gagal: save tidak dipanggil.
 * - Tes berhasil: save dipanggil tepat sekali; false atau exception dilaporkan sebagai saveFailed.
 */
export async function validateAndStoreJiraPat(
  deps: JiraPatValidatorDeps,
  personalNumber: string,
  token: string,
): Promise<JiraPatValidationResult> {
  const pat = typeof token === 'string' ? token.trim() : '';
  if (pat === '') return { ok: false, reason: 'blank' };

  let checked: JiraConnectionResult;
  try {
    checked = await deps.testConnection(pat);
  } catch {
    return { ok: false, reason: 'unknown' };
  }
  if (!checked.ok) return { ok: false, reason: checked.reason };

  let saved: boolean;
  try {
    saved = await deps.save(personalNumber, pat);
  } catch {
    saved = false;
  }
  if (!saved) return { ok: false, reason: 'saveFailed' };

  return checked.displayName !== undefined
    ? { ok: true, displayName: checked.displayName }
    : { ok: true };
}
