// src/utils/detailRefresh.ts
// Phase 13 task 117.2 (Requirement 119.7): hasil gabungan tarik-untuk-segarkan layar Detail project. Murni, tanpa React.

export type PullOutcome = { ok: true } | { ok: false; reason?: string; message: string } | null;

export type PullRefreshResult = { ok: true } | { ok: false; message: string };

/**
 * Menggabungkan hasil beberapa pembacaan. null dan kegagalan `skipped` diabaikan; kegagalan lain pertama menentukan pesan.
 */
export function pullRefreshResult(outcomes: readonly PullOutcome[]): PullRefreshResult {
  for (const o of outcomes) {
    if (o !== null && !o.ok && o.reason !== 'skipped') return { ok: false, message: o.message };
  }
  return { ok: true };
}
